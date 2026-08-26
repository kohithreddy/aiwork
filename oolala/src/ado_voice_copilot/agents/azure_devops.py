from __future__ import annotations

import re

from ..domain import Finding, Severity
from .base import AgentContext


class AzureDevOpsAgent:
    name = "Azure DevOps"

    _rules = (
        (
            re.compile(r"\bTF401019\b", re.I),
            "Azure Repos repository access failure",
            Severity.HIGH,
            0.98,
            "TF401019 indicates that the repository is unavailable or inaccessible to the caller.",
            "Confirm the organization/project/repository path and grant the build or user identity repository permissions.",
        ),
        (
            re.compile(r"\bVS403463\b", re.I),
            "Azure DevOps request rate limit reached",
            Severity.MEDIUM,
            0.97,
            "VS403463 is associated with Azure DevOps request throttling.",
            "Honor Retry-After, reduce polling, batch requests, and use exponential backoff.",
        ),
        (
            re.compile(
                r"(##\[error\]|task result:\s*failed|pipeline.*failed)", re.I
            ),
            "Azure Pipelines task failure",
            Severity.HIGH,
            0.92,
            "The line uses Azure Pipelines failure markers.",
            "Identify the first failing task, inspect its inputs and dependency versions, and rerun with system diagnostics enabled.",
        ),
        (
            re.compile(
                r"(agent.*offline|no agent found|pool.*not found|parallelism)", re.I
            ),
            "Azure Pipelines agent capacity or pool issue",
            Severity.HIGH,
            0.86,
            "The evidence points to agent pool availability or capacity.",
            "Verify pool authorization, online agents, demands/capabilities, and parallel job entitlement.",
        ),
        (
            re.compile(r"(git.*authentication|could not read from remote)", re.I),
            "Azure Repos Git authentication failure",
            Severity.HIGH,
            0.9,
            "Git could not authenticate or read the configured Azure Repos remote.",
            "Validate the remote URL and credential scope; rotate compromised credentials rather than logging them.",
        ),
    )

    def run(self, context: AgentContext) -> None:
        existing = {
            (finding.file, finding.line_number, finding.issue)
            for finding in context.findings
        }
        for document in context.documents:
            for line_number, line in enumerate(document.lines, start=1):
                evidence = line.strip()
                for pattern, issue, severity, confidence, reasoning, action in self._rules:
                    key = (document.relative_path, line_number, issue)
                    if evidence and pattern.search(evidence) and key not in existing:
                        context.findings.append(
                            Finding(
                                issue=issue,
                                severity=severity,
                                confidence=confidence,
                                evidence=evidence[:500],
                                file=document.relative_path,
                                line_number=line_number,
                                reasoning=reasoning,
                                recommended_action=action,
                                agent=self.name,
                            )
                        )
                        existing.add(key)
