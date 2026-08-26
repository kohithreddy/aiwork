from __future__ import annotations

import json
from pathlib import Path

from .domain import AnalysisReport
from .redaction import Redactor


class ReportExporter:
    def __init__(self, redactor: Redactor | None = None) -> None:
        self.redactor = redactor or Redactor()

    def to_json(self, report: AnalysisReport) -> str:
        raw = json.dumps(report.as_safe_dict(), indent=2, ensure_ascii=False)
        return self.redactor.redact(raw).text

    def to_markdown(self, report: AnalysisReport) -> str:
        lines = [
            "# ADO Voice Copilot Investigation",
            "",
            f"- **Report ID:** `{report.report_id}`",
            f"- **Created:** {report.created_at.isoformat()}",
            f"- **Instruction:** {report.instruction}",
            f"- **Files scanned:** {report.scanned_files}",
            f"- **Files skipped:** {report.skipped_files}",
            f"- **Redactions:** {report.redaction_count}",
            "",
            "## Findings",
            "",
        ]
        if not report.findings:
            lines.append("No deterministic findings were identified.")
        for index, finding in enumerate(report.findings, start=1):
            lines.extend(
                [
                    f"### {index}. {finding.issue}",
                    "",
                    f"- **Severity:** {finding.severity.value}",
                    f"- **Confidence:** {finding.confidence:.0%}",
                    f"- **Evidence Quality:** {finding.evidence_quality.score}/100 "
                    f"({finding.evidence_quality.rating.value})",
                    f"- **Status:** {finding.status.value}",
                    f"- **Confirmed Root Cause:** "
                    f"{'Yes' if finding.confirmed_root_cause else 'No'}",
                    f"- **Evidence Count:** "
                    f"{finding.evidence_quality.evidence_count}",
                    f"- **Independent Sources:** "
                    f"{finding.evidence_quality.independent_source_count}",
                    f"- **Validated Evidence:** "
                    f"{finding.evidence_quality.validated_evidence_count}",
                    f"- **Timestamp Correlated:** "
                    f"{'Yes' if finding.evidence_quality.timestamp_correlated else 'No'}",
                    f"- **Contradictions:** "
                    f"{finding.evidence_quality.contradiction_count}",
                    f"- **Evidence:** `{finding.evidence}`",
                    f"- **File:** `{finding.file}`",
                    f"- **Line Number:** {finding.line_number}",
                    f"- **Reasoning:** {finding.reasoning}",
                    f"- **Recommended Action:** {finding.recommended_action}",
                    f"- **Agent:** {finding.agent}",
                    "",
                ]
            )
        if report.kusto_queries:
            lines.extend(["## Kusto Queries", ""])
            for query in report.kusto_queries:
                lines.extend(
                    [
                        f"### {query.level.value}",
                        "",
                        query.explanation,
                        "",
                        "```kusto",
                        query.query,
                        "```",
                        "",
                    ]
                )
        lines.extend(
            [
                "## Customer Update",
                "",
                report.customer_response or "Not generated.",
                "",
                "## LQR Draft",
                "",
                report.lqr_draft or "Not generated.",
                "",
                "## Engineering Notes",
                "",
                report.engineering_notes or "Not generated.",
            ]
        )
        if report.model_enrichment:
            lines.extend(
                ["", "## Optional Local Model Notes", "", report.model_enrichment]
            )
        if report.warnings:
            lines.extend(["", "## Warnings", ""])
            lines.extend(f"- {warning}" for warning in report.warnings)
        return self.redactor.redact("\n".join(lines)).text

    def write(
        self, report: AnalysisReport, path: str | Path, format_name: str
    ) -> Path:
        output_path = Path(path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        if format_name.lower() == "json":
            content = self.to_json(report)
        elif format_name.lower() in {"md", "markdown"}:
            content = self.to_markdown(report)
        else:
            raise ValueError("format_name must be 'json' or 'markdown'.")
        output_path.write_text(content, encoding="utf-8")
        return output_path
