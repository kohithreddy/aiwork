from __future__ import annotations

from ..domain import Severity
from .base import AgentContext


class CustomerResponseAgent:
    name = "Customer Response"

    _rank = {
        Severity.CRITICAL: 5,
        Severity.HIGH: 4,
        Severity.MEDIUM: 3,
        Severity.LOW: 2,
        Severity.INFORMATIONAL: 1,
    }

    def run(self, context: AgentContext) -> None:
        if not context.findings:
            context.customer_response = (
                "Hello,\n\nWe reviewed the provided support artifacts locally. "
                "No evidence-backed error pattern was identified. Please provide "
                "the timestamp, affected operation, and a fresh diagnostic excerpt "
                "if the issue continues.\n\nRegards,\nAzure DevOps Support"
            )
            context.lqr_draft = (
                "Status: Investigation completed\n"
                "Assessment: No evidence-backed failure signature was identified.\n"
                "Next step: Request a timestamp, affected operation, and fresh "
                "diagnostic excerpt."
            )
            context.engineering_notes = (
                "No deterministic findings. Confirm artifact coverage and obtain "
                "a timestamp-correlated reproduction before escalation."
            )
            return
        ranked = sorted(
            context.findings,
            key=lambda item: (self._rank[item.severity], item.confidence),
            reverse=True,
        )
        unique = []
        seen = set()
        for finding in ranked:
            if finding.issue not in seen:
                unique.append(finding)
                seen.add(finding.issue)
            if len(unique) == 3:
                break
        summary = "\n".join(
            f"- {finding.issue} ({finding.severity.value}, "
            f"{finding.confidence:.0%} confidence, "
            f"evidence quality {finding.evidence_quality.score}/100 "
            f"{finding.evidence_quality.rating.value}, "
            f"{finding.status.value})"
            for finding in unique
        )
        actions = "\n".join(
            f"- {finding.recommended_action}" for finding in unique[:2]
        )
        context.customer_response = (
            "Hello,\n\nWe reviewed the provided diagnostic artifacts locally and "
            "identified the following evidence-backed observations:\n"
            f"{summary}\n\nRecommended next steps:\n{actions}\n\n"
            "We have not sent the logs or findings to an external service. "
            "Please share only redacted follow-up evidence.\n\n"
            "Regards,\nAzure DevOps Support"
        )
        primary = unique[0]
        context.lqr_draft = (
            "Status: Evidence-backed issue identified\n"
            f"Primary issue: {primary.issue}\n"
            f"Severity: {primary.severity.value}\n"
            f"Confidence: {primary.confidence:.0%}\n"
            f"Evidence quality: {primary.evidence_quality.score}/100 "
            f"({primary.evidence_quality.rating.value})\n"
            f"Finding status: {primary.status.value}\n"
            f"Confirmed root cause: "
            f"{'Yes' if primary.confirmed_root_cause else 'No'}\n"
            f"Evidence: {primary.file}, line {primary.line_number}\n"
            f"Next action: {primary.recommended_action}"
        )
        context.engineering_notes = "\n".join(
            [
                f"- [{finding.agent}] {finding.issue} | "
                f"{finding.severity.value} | {finding.confidence:.0%} | "
                f"quality {finding.evidence_quality.score}/100 "
                f"{finding.evidence_quality.rating.value} | "
                f"{finding.status.value} | "
                f"{finding.file}:{finding.line_number}"
                for finding in unique
            ]
        )
