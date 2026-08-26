from __future__ import annotations

from app.core.redaction import Redactor
from app.models.schemas import Finding, ScannedFile


class EvidenceValidationAgent:
    """Rejects findings whose quoted evidence cannot be traced to scanned input."""

    name = "evidence-validation"

    def __init__(self, redactor: Redactor) -> None:
        self.redactor = redactor

    def validate(
        self,
        findings: list[Finding],
        files: list[ScannedFile],
    ) -> list[Finding]:
        by_path = {scanned.path: scanned for scanned in files}
        validated: list[Finding] = []
        for finding in findings:
            source = by_path.get(finding.evidence.file)
            if source is None or finding.evidence.line > len(source.lines):
                continue
            original = source.lines[finding.evidence.line - 1].strip()
            expected = self.redactor.redact(original)
            if expected != finding.evidence.sanitized_text:
                continue
            validated.append(finding)
        return validated

