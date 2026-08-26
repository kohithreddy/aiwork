from __future__ import annotations

import re
from collections import defaultdict

from ..domain import Finding
from ..evidence_quality import EvidenceQualityScorer
from .base import AgentContext


class EvidenceValidationAgent:
    name = "Evidence Validation"
    _contradiction_pattern = re.compile(
        r"\b(resolved|recovered|healthy|available|accessible|succeeded|"
        r"successful|completed successfully|"
        r"no\s+(?:\w+\s+){0,2}(?:occurred|observed|detected|present)|"
        r"not\s+(?:failing|failed|unavailable|inaccessible|timed out))\b",
        re.I,
    )
    _ignored_issue_words = {
        "a", "an", "and", "or", "the", "to", "of", "in", "is", "for",
        "failure", "failed", "error", "issue", "probable", "root", "cause",
        "operation", "service", "support", "artifact", "reported", "behavior",
        "process", "request", "task", "azure", "devops",
    }

    def run(self, context: AgentContext) -> None:
        documents = {
            document.relative_path.casefold(): document
            for document in context.documents
        }
        validated: list[tuple[Finding, bool]] = []
        for finding in context.findings:
            notes = list(finding.validation_notes)
            document = documents.get(finding.file.casefold())
            valid = True
            if document is None:
                notes.append("Referenced file is not present in the scan set.")
                valid = False
            elif finding.line_number > len(document.lines):
                notes.append("Referenced line number is outside the file.")
                valid = False
            else:
                source = document.lines[finding.line_number - 1].strip()
                if not (
                    source == finding.evidence
                    or source.startswith(finding.evidence)
                ):
                    notes.append("Evidence text does not match the referenced line.")
                    valid = False
            if valid:
                notes.append("Evidence matched the scanned file and line.")
                updated = finding.model_copy(
                    update={"validation_notes": notes}
                )
            else:
                updated = finding.model_copy(
                    update={
                        "confidence": min(finding.confidence, 0.25),
                        "validation_notes": notes,
                    }
                )
            validated.append((updated, valid))

        support_groups: dict[str, list[tuple[Finding, bool]]] = defaultdict(list)
        for finding, valid in validated:
            if finding.agent != "Root Cause Analysis":
                support_groups[self._canonical_issue(finding.issue)].append(
                    (finding, valid)
                )

        quality_by_issue = {}
        for finding, valid in validated:
            key = self._canonical_issue(finding.issue)
            if key not in quality_by_issue:
                supports = support_groups.get(key) or [(finding, valid)]
                distinct = {
                    (
                        support.file.casefold(),
                        support.line_number,
                        support.evidence,
                    ): (support, support_valid)
                    for support, support_valid in supports
                }
                evidence = list(distinct.values())
                evidence_count = len(evidence)
                source_count = len(
                    {support.file.casefold() for support, _ in evidence}
                )
                validated_count = sum(
                    1 for _, support_valid in evidence if support_valid
                )
                timestamp_correlated = (
                    EvidenceQualityScorer.timestamps_correlate(
                        [support.evidence for support, _ in evidence]
                    )
                )
                contradiction_count = self._count_contradictions(
                    finding.issue, context
                )
                quality_by_issue[key] = EvidenceQualityScorer.calculate(
                    evidence_count=evidence_count,
                    independent_source_count=source_count,
                    validated_evidence_count=validated_count,
                    timestamp_correlated=timestamp_correlated,
                    contradiction_count=contradiction_count,
                )

        output = []
        for finding, _ in validated:
            key = self._canonical_issue(finding.issue)
            quality, status = quality_by_issue[key]
            notes = list(finding.validation_notes)
            notes.append(
                "Evidence quality "
                f"{quality.score}/100 ({quality.rating.value}); "
                f"{quality.evidence_count} evidence item(s), "
                f"{quality.independent_source_count} independent source(s), "
                f"{quality.contradiction_count} contradiction(s)."
            )
            confirmed_root_cause = (
                finding.agent == "Root Cause Analysis"
                and quality.score >= 80
                and status.value == "VERIFIED"
            )
            issue = finding.issue
            reasoning = finding.reasoning
            recommended_action = finding.recommended_action
            if confirmed_root_cause:
                issue = re.sub(
                    r"^Probable root cause:",
                    "Confirmed root cause:",
                    issue,
                    flags=re.I,
                )
                reasoning = reasoning.replace(
                    "This is a hypothesis, not proof.",
                    "Deterministic evidence quality and status satisfy the "
                    "root-cause confirmation policy.",
                )
                recommended_action = re.sub(
                    r"^Validate this hypothesis first\.\s*",
                    "",
                    recommended_action,
                    flags=re.I,
                )
            output.append(
                Finding.model_validate(
                    {
                        **finding.model_dump(),
                        "issue": issue,
                        "reasoning": reasoning,
                        "recommended_action": recommended_action,
                        "validation_notes": notes,
                        "evidence_quality": quality,
                        "status": status,
                        "confirmed_root_cause": confirmed_root_cause,
                    }
                )
            )
        context.findings = output

    @classmethod
    def _canonical_issue(cls, issue: str) -> str:
        normalized = issue
        for prefix in ("Probable root cause:", "Confirmed root cause:"):
            if normalized.casefold().startswith(prefix.casefold()):
                normalized = normalized[len(prefix):]
                break
        return " ".join(normalized.casefold().split())

    @classmethod
    def _count_contradictions(
        cls, issue: str, context: AgentContext
    ) -> int:
        keywords = {
            word
            for word in re.findall(r"[a-z0-9]+", cls._canonical_issue(issue))
            if len(word) >= 4 and word not in cls._ignored_issue_words
        }
        if not keywords:
            return 0
        contradictions = set()
        for document in context.documents:
            for line_number, line in enumerate(document.lines, start=1):
                normalized = line.casefold()
                if (
                    cls._contradiction_pattern.search(normalized)
                    and any(keyword in normalized for keyword in keywords)
                ):
                    contradictions.add(
                        (document.relative_path.casefold(), line_number)
                    )
        return len(contradictions)
