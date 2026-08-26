from __future__ import annotations

from app.agents import (
    AdoAgent,
    EvidenceValidationAgent,
    KustoAgent,
    LogAgent,
    RcaAgent,
    SummaryAgent,
)
from app.config.settings import Settings
from app.core.redaction import Redactor
from app.core.scanner import WorkspaceScanner
from app.models.schemas import AnalysisRequest, AnalysisResponse, ScanRequest, ScanResult


class AnalysisOrchestrator:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.redactor = Redactor()
        self.scanner = WorkspaceScanner(settings)
        self.log_agent = LogAgent(self.redactor)
        self.ado_agent = AdoAgent(self.redactor)
        self.evidence_agent = EvidenceValidationAgent(self.redactor)
        self.rca_agent = RcaAgent()
        self.kusto_agent = KustoAgent()
        self.summary_agent = SummaryAgent(self.redactor)

    def scan(self, request: ScanRequest) -> ScanResult:
        return self.scanner.scan(request)

    def analyze(self, request: AnalysisRequest) -> AnalysisResponse:
        scan = self.scanner.scan(
            ScanRequest(
                path=request.path,
                max_files=request.max_files,
                max_file_bytes=request.max_file_bytes,
                exclusions=request.exclusions,
            )
        )
        candidate_findings = self.log_agent.analyze(scan.files)
        candidate_findings.extend(self.ado_agent.analyze(scan.files))
        findings = self.evidence_agent.validate(candidate_findings, scan.files)
        findings.sort(
            key=lambda item: (
                item.evidence.file,
                item.evidence.line,
                item.category,
            )
        )
        root_cause, actions = self.rca_agent.analyze(findings)
        queries = self.kusto_agent.generate(findings)
        reports = self.summary_agent.generate(findings, root_cause, actions)
        return AnalysisResponse(
            scan=scan,
            findings=findings,
            root_cause=root_cause,
            recommended_actions=actions,
            kusto_queries=queries,
            reports=reports,
        )
