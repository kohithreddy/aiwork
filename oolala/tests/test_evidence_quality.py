from __future__ import annotations

import json

import pytest
from pydantic import ValidationError

from ado_voice_copilot.config import AppConfig
from ado_voice_copilot.agents import (
    AgentContext,
    EvidenceValidationAgent,
    RootCauseAnalysisAgent,
)
from ado_voice_copilot.domain import (
    EvidenceQuality,
    EvidenceQualityRating,
    FileDocument,
    Finding,
    FindingStatus,
    Sensitivity,
    Severity,
)
from ado_voice_copilot.evidence_quality import EvidenceQualityScorer
from ado_voice_copilot.exporter import ReportExporter
from ado_voice_copilot.orchestrator import CopilotOrchestrator


def test_score_calculation_reaches_verified_with_correlated_evidence():
    quality, status = EvidenceQualityScorer.calculate(
        evidence_count=2,
        independent_source_count=2,
        validated_evidence_count=2,
        timestamp_correlated=True,
        contradiction_count=0,
    )

    assert quality.score == 80
    assert quality.rating == EvidenceQualityRating.VERIFIED
    assert status == FindingStatus.VERIFIED


def test_contradictions_apply_twenty_point_penalty_each():
    without_contradiction, _ = EvidenceQualityScorer.calculate(
        evidence_count=2,
        independent_source_count=2,
        validated_evidence_count=2,
        timestamp_correlated=True,
        contradiction_count=0,
    )
    with_contradiction, status = EvidenceQualityScorer.calculate(
        evidence_count=2,
        independent_source_count=2,
        validated_evidence_count=2,
        timestamp_correlated=True,
        contradiction_count=1,
    )

    assert without_contradiction.score == 80
    assert with_contradiction.score == 60
    assert with_contradiction.rating == EvidenceQualityRating.STRONG
    assert status == FindingStatus.VALIDATED


@pytest.mark.parametrize(
    ("score", "rating"),
    [
        (0, EvidenceQualityRating.WEAK),
        (39, EvidenceQualityRating.WEAK),
        (40, EvidenceQualityRating.MODERATE),
        (59, EvidenceQualityRating.MODERATE),
        (60, EvidenceQualityRating.STRONG),
        (79, EvidenceQualityRating.STRONG),
        (80, EvidenceQualityRating.VERIFIED),
        (100, EvidenceQualityRating.VERIFIED),
    ],
)
def test_rating_boundaries(score, rating):
    assert EvidenceQualityRating.for_score(score) == rating


def test_status_transitions_are_deterministic():
    hypothesis, hypothesis_status = EvidenceQualityScorer.calculate(
        evidence_count=1,
        independent_source_count=1,
        validated_evidence_count=0,
        timestamp_correlated=False,
        contradiction_count=0,
    )
    correlated, correlated_status = EvidenceQualityScorer.calculate(
        evidence_count=2,
        independent_source_count=2,
        validated_evidence_count=1,
        timestamp_correlated=False,
        contradiction_count=0,
    )
    validated, validated_status = EvidenceQualityScorer.calculate(
        evidence_count=1,
        independent_source_count=1,
        validated_evidence_count=1,
        timestamp_correlated=False,
        contradiction_count=0,
    )
    verified, verified_status = EvidenceQualityScorer.calculate(
        evidence_count=2,
        independent_source_count=2,
        validated_evidence_count=2,
        timestamp_correlated=True,
        contradiction_count=0,
    )

    assert hypothesis.score == 20
    assert hypothesis_status == FindingStatus.HYPOTHESIS
    assert correlated_status == FindingStatus.CORRELATED
    assert validated_status == FindingStatus.VALIDATED
    assert verified_status == FindingStatus.VERIFIED


def test_confirmed_root_cause_requires_verified_quality():
    finding_data = {
        "issue": "Confirmed root cause: Operation timeout",
        "severity": Severity.HIGH,
        "confidence": 0.9,
        "evidence": "Operation timed out",
        "file": "service.log",
        "line_number": 1,
        "reasoning": "Two sources contain correlated validated evidence.",
        "recommended_action": "Correct the dependency timeout.",
        "agent": "Root Cause Analysis",
        "confirmed_root_cause": True,
    }

    with pytest.raises(ValidationError):
        Finding.model_validate(
            {
                **finding_data,
                "evidence_quality": EvidenceQuality(
                    score=79,
                    rating=EvidenceQualityRating.STRONG,
                    evidence_count=2,
                    independent_source_count=2,
                    validated_evidence_count=2,
                ),
                "status": FindingStatus.VALIDATED,
            }
        )

    finding = Finding.model_validate(
        {
            **finding_data,
            "evidence_quality": EvidenceQuality(
                score=80,
                rating=EvidenceQualityRating.VERIFIED,
                evidence_count=2,
                independent_source_count=2,
                validated_evidence_count=2,
                timestamp_correlated=True,
            ),
            "status": FindingStatus.VERIFIED,
        }
    )

    assert finding.confirmed_root_cause is True


def test_validation_detects_contradictions_and_reduces_quality():
    documents = [
        FileDocument(
            path=rf"C:\case\source-{index}.log",
            relative_path=f"source-{index}.log",
            extension=".log",
            size_bytes=len(content),
            content=content,
            sensitivity=Sensitivity.SENSITIVE,
        )
        for index, content in enumerate(
            [
                "10:00:00 Operation timed out",
                "10:02:00 Operation timed out",
                "10:03:00 No timeout was observed",
            ],
            start=1,
        )
    ]
    findings = [
        Finding(
            issue="Operation timeout",
            severity=Severity.HIGH,
            confidence=0.88,
            evidence=document.content,
            file=document.relative_path,
            line_number=1,
            reasoning="The operation exceeded its time limit.",
            recommended_action="Inspect dependency latency.",
            agent="Log Analysis",
        )
        for document in documents[:2]
    ]
    context = AgentContext(
        instruction="analyze",
        documents=documents,
        findings=findings,
    )

    EvidenceValidationAgent().run(context)

    assert context.findings[0].evidence_quality.contradiction_count == 1
    assert context.findings[0].evidence_quality.score == 60
    assert context.findings[0].status == FindingStatus.VALIDATED


def test_root_cause_is_confirmed_only_after_verified_evidence():
    documents = [
        FileDocument(
            path=rf"C:\case\source-{index}.log",
            relative_path=f"source-{index}.log",
            extension=".log",
            size_bytes=len(content),
            content=content,
            sensitivity=Sensitivity.SENSITIVE,
        )
        for index, content in enumerate(
            [
                "10:00:00 Operation timed out",
                "10:02:00 Operation timed out",
            ],
            start=1,
        )
    ]
    findings = [
        Finding(
            issue="Operation timeout",
            severity=Severity.HIGH,
            confidence=0.88,
            evidence=document.content,
            file=document.relative_path,
            line_number=1,
            reasoning="The operation exceeded its time limit.",
            recommended_action="Inspect dependency latency.",
            agent="Log Analysis",
        )
        for document in documents
    ]
    context = AgentContext(
        instruction="analyze",
        documents=documents,
        findings=findings,
    )

    RootCauseAnalysisAgent().run(context)
    EvidenceValidationAgent().run(context)

    root_cause = next(
        finding
        for finding in context.findings
        if finding.agent == "Root Cause Analysis"
    )
    assert root_cause.evidence_quality.score == 80
    assert root_cause.status == FindingStatus.VERIFIED
    assert root_cause.confirmed_root_cause is True
    assert root_cause.issue.startswith("Confirmed root cause:")


def test_quality_serializes_to_json_and_markdown(workspace):
    (workspace / "agent-a.log").write_text(
        "2026-08-01T10:00:00 ERROR task failed",
        encoding="utf-8",
    )
    (workspace / "agent-b.log").write_text(
        "2026-08-01T10:02:00 ERROR task failed",
        encoding="utf-8",
    )

    report = CopilotOrchestrator(AppConfig()).analyze(
        workspace,
        "Analyze logs",
        ["Log Analysis"],
    )
    exporter = ReportExporter()
    json_report = json.loads(exporter.to_json(report))
    markdown_report = exporter.to_markdown(report)
    finding = report.findings[0]

    assert finding.evidence_quality.score == 80
    assert finding.status == FindingStatus.VERIFIED
    assert json_report["findings"][0]["evidence_quality"]["score"] == 80
    assert json_report["findings"][0]["status"] == "VERIFIED"
    assert "**Evidence Quality:** 80/100 (Verified)" in markdown_report
    assert "**Status:** VERIFIED" in markdown_report
