from __future__ import annotations

from collections import Counter

from ..domain import Finding, Severity
from .base import AgentContext


class RootCauseAnalysisAgent:
    name = "Root Cause Analysis"

    _rank = {
        Severity.CRITICAL: 5,
        Severity.HIGH: 4,
        Severity.MEDIUM: 3,
        Severity.LOW: 2,
        Severity.INFORMATIONAL: 1,
    }

    def run(self, context: AgentContext) -> None:
        source_findings = [
            finding
            for finding in context.findings
            if finding.agent != self.name
        ]
        if not source_findings:
            return
        issue_counts = Counter(finding.issue for finding in source_findings)
        representative = max(
            source_findings,
            key=lambda item: (
                issue_counts[item.issue],
                self._rank[item.severity],
                item.confidence,
            ),
        )
        occurrences = issue_counts[representative.issue]
        context.findings.append(
            Finding(
                issue=f"Probable root cause: {representative.issue}",
                severity=representative.severity,
                confidence=max(0.5, min(0.95, representative.confidence - 0.08)),
                evidence=representative.evidence,
                file=representative.file,
                line_number=representative.line_number,
                reasoning=(
                    f"The issue appears {occurrences} time(s); severity and "
                    "specificity make it the strongest evidence-backed cause. "
                    "This is a hypothesis, not proof."
                ),
                recommended_action=(
                    f"Validate this hypothesis first. {representative.recommended_action}"
                ),
                agent=self.name,
            )
        )
