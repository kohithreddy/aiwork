from __future__ import annotations

from app.agents.rca_agent import INSUFFICIENT_EVIDENCE
from app.core.redaction import Redactor
from app.models.schemas import Finding, ReportBundle


class SummaryAgent:
    name = "summary-generation"

    def __init__(self, redactor: Redactor) -> None:
        self.redactor = redactor

    def generate(
        self,
        findings: list[Finding],
        root_cause: str,
        actions: list[str],
    ) -> ReportBundle:
        if not findings:
            insufficient = (
                "Insufficient evidence. No supported failure signal was found in the "
                "scanned local files."
            )
            return ReportBundle(
                rca_summary=insufficient,
                lqr=(
                    "LQR\nStatus: Insufficient evidence\n"
                    "Next step: collect logs covering the failure window."
                ),
                customer_update=(
                    "We are reviewing the available diagnostics. There is currently "
                    "insufficient evidence to confirm a cause or impact."
                ),
                internal_notes=(
                    "Insufficient evidence. Do not assign a root cause. Collect timestamped "
                    "service, dependency, and pipeline logs."
                ),
                voice_safe_summary="Insufficient evidence. Collect logs for the failure window.",
            )

        category_counts: dict[str, int] = {}
        references: list[str] = []
        for finding in findings:
            category_counts[finding.category] = category_counts.get(finding.category, 0) + 1
            references.append(f"{finding.evidence.file}:{finding.evidence.line}")
        signals = ", ".join(f"{name} ({count})" for name, count in sorted(category_counts.items()))
        action_text = "; ".join(actions[:4]) if actions else "Validate the observed signal."
        references_text = ", ".join(references[:8])
        rca_summary = (
            f"Observed signals: {signals}. {root_cause} Evidence: {references_text}. "
            f"Recommended actions: {action_text}"
        )
        lqr = (
            "LQR\n"
            f"Observed: {signals}\n"
            f"Assessment: {root_cause}\n"
            f"Evidence: {references_text}\n"
            f"Next actions: {action_text}"
        )
        customer_update = (
            "We identified failure signals in the available diagnostics and are validating "
            "the affected dependency and time window. The cause is not yet confirmed. "
            "We will provide another update after correlation checks complete."
        )
        internal_notes = (
            f"Evidence-backed signals: {signals}. Working hypothesis: {root_cause} "
            f"Source references: {references_text}. Avoid declaring cause until correlation "
            "and deployment checks complete."
        )
        voice_safe = self.redactor.voice_safe(
            f"Found {len(findings)} evidence-backed failure signals. "
            "The cause is not yet confirmed. Review the dashboard for recommended checks."
        )
        return ReportBundle(
            rca_summary=rca_summary,
            lqr=lqr,
            customer_update=customer_update,
            internal_notes=internal_notes,
            voice_safe_summary=voice_safe,
        )

