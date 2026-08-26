from __future__ import annotations

import pytest
from pydantic import ValidationError

from ado_voice_copilot.agents import AgentContext, EvidenceValidationAgent
from ado_voice_copilot.domain import (
    EvidenceQualityRating,
    FileDocument,
    Finding,
    FindingStatus,
    Sensitivity,
    Severity,
)


def make_document() -> FileDocument:
    return FileDocument(
        path=r"C:\case\build.log",
        relative_path="build.log",
        extension=".log",
        size_bytes=25,
        content="INFO start\nERROR task failed",
        sensitivity=Sensitivity.SENSITIVE,
    )


def make_finding(line_number: int = 2) -> Finding:
    return Finding(
        issue="Pipeline failure",
        severity=Severity.HIGH,
        confidence=0.9,
        evidence="ERROR task failed",
        file="build.log",
        line_number=line_number,
        reasoning="The task emitted a failure marker.",
        recommended_action="Inspect the task inputs.",
        agent="Log Analysis",
    )


def test_evidence_validation_accepts_matching_file_and_line():
    context = AgentContext(
        instruction="analyze",
        documents=[make_document()],
        findings=[make_finding()],
    )

    EvidenceValidationAgent().run(context)

    assert context.findings[0].confidence == 0.9
    assert "matched" in context.findings[0].validation_notes[0].lower()
    assert context.findings[0].evidence_quality.score == 50
    assert (
        context.findings[0].evidence_quality.rating
        == EvidenceQualityRating.MODERATE
    )
    assert context.findings[0].status == FindingStatus.VALIDATED


def test_evidence_validation_caps_invalid_confidence():
    context = AgentContext(
        instruction="analyze",
        documents=[make_document()],
        findings=[make_finding(line_number=1)],
    )

    EvidenceValidationAgent().run(context)

    assert context.findings[0].confidence == 0.25
    assert any(
        "does not match" in note for note in context.findings[0].validation_notes
    )
    assert context.findings[0].evidence_quality.score == 20
    assert context.findings[0].status == FindingStatus.HYPOTHESIS


def test_finding_requires_valid_structured_fields():
    data = make_finding().model_dump()
    data["line_number"] = 0

    with pytest.raises(ValidationError):
        Finding.model_validate(data)
