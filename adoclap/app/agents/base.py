from __future__ import annotations

from dataclasses import dataclass
import re

from app.core.redaction import Redactor
from app.models.schemas import Confidence, Evidence, Finding, ScannedFile, Severity


@dataclass(frozen=True, slots=True)
class DetectionRule:
    category: str
    title: str
    pattern: re.Pattern[str]
    severity: Severity
    confidence: Confidence
    reasoning: str
    root_cause: str
    actions: tuple[str, ...]


class PatternAgent:
    name = "pattern-agent"
    rules: tuple[DetectionRule, ...] = ()

    def __init__(self, redactor: Redactor) -> None:
        self.redactor = redactor

    def analyze(self, files: list[ScannedFile]) -> list[Finding]:
        findings: list[Finding] = []
        seen: set[tuple[str, str, int]] = set()
        for scanned_file in files:
            for line_number, line in enumerate(scanned_file.lines, start=1):
                if not line.strip():
                    continue
                for rule in self.rules:
                    key = (rule.category, scanned_file.path, line_number)
                    if key in seen or not rule.pattern.search(line):
                        continue
                    seen.add(key)
                    evidence_text = self.redactor.redact(line.strip())
                    if not evidence_text:
                        continue
                    findings.append(
                        Finding(
                            category=rule.category,
                            title=rule.title,
                            severity=rule.severity,
                            confidence=rule.confidence,
                            evidence=Evidence(
                                file=scanned_file.path,
                                line=line_number,
                                sanitized_text=evidence_text,
                            ),
                            reasoning=rule.reasoning,
                            potential_root_cause=rule.root_cause,
                            recommended_actions=list(rule.actions),
                        )
                    )
        return findings

