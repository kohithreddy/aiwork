from __future__ import annotations

from pathlib import Path

import pytest

from app.agents.evidence_agent import EvidenceValidationAgent
from app.agents.kusto_agent import KustoAgent
from app.agents.rca_agent import INSUFFICIENT_EVIDENCE
from app.config.settings import Settings
from app.core.orchestrator import AnalysisOrchestrator
from app.core.redaction import Redactor
from app.models.schemas import (
    AnalysisRequest,
    Confidence,
    Evidence,
    Finding,
    KustoCategory,
    ScannedFile,
    Severity,
)


def test_orchestrator_produces_line_addressed_sanitized_findings(
    settings: Settings,
    tmp_path: Path,
) -> None:
    (tmp_path / "pipeline.log").write_text(
        "job started\n"
        "Authorization failed token=do-not-leak\n"
        "##[error]Task Build failed\n"
        "HTTP 503 from dependency\n",
        encoding="utf-8",
    )

    result = AnalysisOrchestrator(settings).analyze(AnalysisRequest(path="."))

    assert len(result.findings) >= 3
    assert {finding.evidence.line for finding in result.findings} >= {2, 3, 4}
    assert all("do-not-leak" not in finding.evidence.sanitized_text for finding in result.findings)
    assert "Potential root cause:" in result.root_cause
    assert "not a confirmed cause" in result.root_cause
    assert result.reports.voice_safe_summary


def test_no_signal_emits_insufficient_evidence(
    settings: Settings,
    tmp_path: Path,
) -> None:
    (tmp_path / "healthy.log").write_text("service started\nrequest succeeded\n", encoding="utf-8")

    result = AnalysisOrchestrator(settings).analyze(AnalysisRequest(path="."))

    assert result.findings == []
    assert result.root_cause == INSUFFICIENT_EVIDENCE
    assert "Insufficient evidence" in result.reports.rca_summary
    assert "Insufficient evidence" in result.reports.internal_notes


def test_evidence_validator_rejects_invented_quote() -> None:
    scanned = ScannedFile(
        path="service.log",
        size_bytes=12,
        line_count=1,
        lines=["actual timeout"],
    )
    fabricated = Finding(
        category="timeout",
        title="Timeout",
        severity=Severity.MEDIUM,
        confidence=Confidence.HIGH,
        evidence=Evidence(
            file="service.log",
            line=1,
            sanitized_text="invented timeout",
        ),
        reasoning="Claimed",
        potential_root_cause="Claimed",
        recommended_actions=[],
    )

    validated = EvidenceValidationAgent(Redactor()).validate([fabricated], [scanned])

    assert validated == []


def test_kusto_templates_are_parameterized_and_categorized() -> None:
    queries = KustoAgent().generate([])

    assert {query.category for query in queries} == {
        KustoCategory.VALIDATION,
        KustoCategory.INVESTIGATION,
        KustoCategory.FOLLOW_UP,
    }
    assert all("declare query_parameters" in query.template for query in queries)
    assert all(query.explanation for query in queries)


@pytest.mark.parametrize(
    ("line", "category"),
    [
        ("System.InvalidOperationException: invalid state", "exception"),
        ("   at Contoso.Service.Run()", "stack-trace"),
        ("Authentication failed with AADSTS700082", "authentication"),
        ("connection refused while calling dependency", "network"),
        ("deadline exceeded after 30 seconds", "timeout"),
        ("HTTP/1.1 502 Bad Gateway", "http"),
        ("TF400813: resource not available", "ado"),
        ("##[error]Task Deploy failed", "pipeline"),
    ],
)
def test_required_signal_categories_are_detected(
    settings: Settings,
    tmp_path: Path,
    line: str,
    category: str,
) -> None:
    (tmp_path / "signal.log").write_text(line, encoding="utf-8")

    result = AnalysisOrchestrator(settings).analyze(AnalysisRequest(path="."))

    assert category in {finding.category for finding in result.findings}
