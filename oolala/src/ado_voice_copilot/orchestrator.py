from __future__ import annotations

import json
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable

from .agents import (
    AgentContext,
    AzureDevOpsAgent,
    CustomerResponseAgent,
    EvidenceValidationAgent,
    KustoQueryAgent,
    LogAnalysisAgent,
    RootCauseAnalysisAgent,
)
from .config import AppConfig
from .domain import AnalysisReport, FileDocument, Sensitivity
from .ollama import OllamaClient, OllamaError
from .redaction import Redactor
from .router import IntentRouter
from .scanner import FileScanner


ProgressCallback = Callable[[str, str, int], None]


class CopilotOrchestrator:
    """Runs a deterministic local analysis and optional redacted Ollama pass."""

    def __init__(
        self,
        config: AppConfig | None = None,
        *,
        ollama_client: OllamaClient | None = None,
    ) -> None:
        self.config = config or AppConfig()
        self.redactor = Redactor()
        self.scanner = FileScanner(self.config.scanner)
        self.router = IntentRouter()
        self.ollama_client = ollama_client
        self._analysis_agents = {
            "Log Analysis": LogAnalysisAgent(),
            "Azure DevOps": AzureDevOpsAgent(),
            "Root Cause Analysis": RootCauseAnalysisAgent(),
            "Kusto Query": KustoQueryAgent(),
        }
        self._evidence_agent = EvidenceValidationAgent()
        self._customer_agent = CustomerResponseAgent()

    def analyze(
        self,
        root: str | Path,
        instruction: str = "Analyze these support logs",
        selected_agents: list[str] | None = None,
        *,
        progress_callback: ProgressCallback | None = None,
    ) -> AnalysisReport:
        self._emit_progress(
            progress_callback,
            "Evidence intake",
            "Mapping local diagnostic artifacts",
            8,
        )
        scan = self.scanner.scan(root)
        self._emit_progress(
            progress_callback,
            "Privacy shield",
            "Redacting sensitive values before analysis",
            18,
        )
        redacted_documents, redaction_count = self._redact_documents(
            scan.documents
        )
        safe_instruction = self.redactor.redact(instruction).text
        self._emit_progress(
            progress_callback,
            "Command routing",
            "Selecting deterministic specialists",
            27,
        )
        route = self.router.route(safe_instruction)
        requested = self._resolve_agents(route.agent_names, selected_agents)
        execution_order = (
            "Log Analysis",
            "Azure DevOps",
            "Root Cause Analysis",
            "Kusto Query",
        )
        executed_agents = [
            name for name in execution_order if name in requested
        ]
        if selected_agents is not None:
            route = route.model_copy(
                update={
                    "agent_names": executed_agents,
                    "rationale": (
                        f"{route.rationale} Operator selection limited execution "
                        f"to: {', '.join(executed_agents)}."
                    ),
                }
            )
        context = AgentContext(
            instruction=safe_instruction,
            documents=redacted_documents,
        )
        parallel_agents = [
            name
            for name in ("Log Analysis", "Azure DevOps", "Kusto Query")
            if name in requested
        ]
        if parallel_agents:
            agent_list = ", ".join(parallel_agents)
            self._emit_progress(
                progress_callback,
                "Agent dispatch",
                f"Started background specialists simultaneously: {agent_list}",
                32,
            )
            self._emit_progress(
                progress_callback,
                "Analysis pending",
                "Analysis is pending while the background specialists process "
                "their assigned evidence.",
                38,
            )
            agent_contexts = {
                name: AgentContext(
                    instruction=safe_instruction,
                    documents=redacted_documents,
                )
                for name in parallel_agents
            }
            with ThreadPoolExecutor(
                max_workers=len(parallel_agents),
                thread_name_prefix="logzi-agent",
            ) as executor:
                futures = {
                    name: executor.submit(
                        self._analysis_agents[name].run,
                        agent_contexts[name],
                    )
                    for name in parallel_agents
                }
                for name in parallel_agents:
                    futures[name].result()
                    agent_context = agent_contexts[name]
                    context.findings.extend(agent_context.findings)
                    if agent_context.kusto_queries:
                        context.kusto_queries = agent_context.kusto_queries

        if "Root Cause Analysis" in requested:
            self._emit_progress(
                progress_callback,
                "Root Cause Analysis",
                "Root Cause Analysis is correlating the completed specialist "
                "evidence.",
                62,
            )
            self._analysis_agents["Root Cause Analysis"].run(context)
        self._emit_progress(
            progress_callback,
            "Evidence validation",
            "Cross-checking findings against source lines",
            82,
        )
        self._evidence_agent.run(context)
        self._emit_progress(
            progress_callback,
            "Response synthesis",
            "Building customer and engineering briefings",
            90,
        )
        self._customer_agent.run(context)
        warnings = [
            f"{item.path}: {item.reason}" for item in scan.skipped[:25]
        ]
        enrichment = None
        if self.config.ollama.enabled:
            self._emit_progress(
                progress_callback,
                "Local model review",
                "Sending redacted evidence to the loopback model",
                95,
            )
            try:
                client = self.ollama_client or OllamaClient(self.config.ollama)
                enrichment = self._enrich(client, context)
            except (OllamaError, ValueError) as error:
                warnings.append(
                    self.redactor.redact(f"Ollama enrichment unavailable: {error}").text
                )
        self._emit_progress(
            progress_callback,
            "Mission review",
            "All agents completed their respective tasks. Details are ready "
            "in the dashboard.",
            100,
        )
        return AnalysisReport(
            report_id=str(uuid.uuid4()),
            instruction=safe_instruction,
            root=self.redactor.redact(str(Path(root).resolve())).text,
            route=route,
            findings=context.findings,
            kusto_queries=context.kusto_queries,
            customer_response=self.redactor.redact(
                context.customer_response
            ).text,
            lqr_draft=self.redactor.redact(context.lqr_draft).text,
            engineering_notes=self.redactor.redact(
                context.engineering_notes
            ).text,
            model_enrichment=enrichment,
            scanned_files=len(scan.documents),
            skipped_files=len(scan.skipped),
            scanned_bytes=scan.total_bytes,
            redaction_count=redaction_count,
            warnings=warnings,
        )

    @staticmethod
    def _emit_progress(
        callback: ProgressCallback | None,
        phase: str,
        detail: str,
        percent: int,
    ) -> None:
        if callback is not None:
            callback(phase, detail, percent)

    def _resolve_agents(
        self,
        routed_agents: list[str],
        selected_agents: list[str] | None,
    ) -> set[str]:
        available = set(self._analysis_agents)
        if selected_agents is None:
            return available.intersection(routed_agents)
        normalized = {name.casefold(): name for name in available}
        resolved = {
            normalized[name.casefold()]
            for name in selected_agents
            if name.casefold() in normalized
        }
        unknown = [
            name for name in selected_agents if name.casefold() not in normalized
        ]
        if unknown:
            raise ValueError(f"Unknown agent(s): {', '.join(unknown)}")
        return resolved

    def _redact_documents(
        self, documents: list[FileDocument]
    ) -> tuple[list[FileDocument], int]:
        output = []
        count = 0
        for document in documents:
            result = self.redactor.redact(document.content)
            count += result.count
            output.append(
                document.model_copy(
                    update={
                        "content": result.text,
                        "sensitivity": (
                            Sensitivity.SENSITIVE
                            if self.config.privacy.mark_all_scanned_files_sensitive
                            else document.sensitivity
                        ),
                    }
                )
            )
        return output, count

    def _enrich(self, client: OllamaClient, context: AgentContext) -> str:
        excerpts = []
        budget = 24_000
        for document in context.documents:
            block = (
                f"\nFILE: {document.relative_path}\n"
                f"{document.content[:4_000]}"
            )
            if sum(len(item) for item in excerpts) + len(block) > budget:
                break
            excerpts.append(block)
        safe_findings = json.dumps(
            [item.model_dump(mode="json") for item in context.findings],
            ensure_ascii=False,
        )
        prompt = self.redactor.redact(
            "Review the deterministic findings below. Provide concise supporting "
            "observations and explicitly label uncertainty. Do not invent evidence, "
            "credentials, identifiers, or line numbers.\n\n"
            f"FINDINGS:\n{safe_findings}\n\nEXCERPTS:{''.join(excerpts)}"
        ).text
        response = client.generate(
            prompt,
            system=(
                "You are a local Azure DevOps support assistant. Use only supplied "
                "redacted evidence. Never request or reconstruct secrets."
            ),
        )
        return self.redactor.redact(response).text
