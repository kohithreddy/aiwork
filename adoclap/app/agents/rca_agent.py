from __future__ import annotations

from app.models.schemas import Confidence, Finding, Severity

INSUFFICIENT_EVIDENCE = "Insufficient evidence"


class RcaAgent:
    name = "root-cause-analysis"
    _severity_rank = {
        Severity.CRITICAL: 5,
        Severity.HIGH: 4,
        Severity.MEDIUM: 3,
        Severity.LOW: 2,
        Severity.INFO: 1,
    }
    _confidence_rank = {
        Confidence.HIGH: 3,
        Confidence.MEDIUM: 2,
        Confidence.LOW: 1,
    }

    def analyze(self, findings: list[Finding]) -> tuple[str, list[str]]:
        if not findings:
            return INSUFFICIENT_EVIDENCE, [
                "Collect logs covering the failure window and retry the analysis."
            ]
        strongest = max(
            findings,
            key=lambda item: (
                self._confidence_rank[item.confidence],
                self._severity_rank[item.severity],
            ),
        )
        root_cause = (
            f"Potential root cause: {strongest.potential_root_cause} "
            f"Supported by {strongest.evidence.file}:{strongest.evidence.line}. "
            "This is a hypothesis, not a confirmed cause."
        )
        actions: list[str] = []
        for finding in findings:
            for action in finding.recommended_actions:
                if action not in actions:
                    actions.append(action)
                if len(actions) >= 8:
                    return root_cause, actions
        return root_cause, actions

