from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Severity(str, Enum):
    INFORMATIONAL = "Informational"
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    CRITICAL = "Critical"


class Sensitivity(str, Enum):
    SENSITIVE = "Sensitive"
    POTENTIALLY_SENSITIVE = "Potentially Sensitive"


class Intent(str, Enum):
    LOG_ANALYSIS = "log_analysis"
    AZURE_DEVOPS = "azure_devops"
    ROOT_CAUSE = "root_cause"
    KUSTO_QUERY = "kusto_query"
    EVIDENCE_VALIDATION = "evidence_validation"
    CUSTOMER_RESPONSE = "customer_response"


class KustoQueryLevel(str, Enum):
    VALIDATION = "Validation"
    INVESTIGATION = "Investigation"
    DEEP_DIVE = "Deep-Dive"


class EvidenceQualityRating(str, Enum):
    WEAK = "Weak"
    MODERATE = "Moderate"
    STRONG = "Strong"
    VERIFIED = "Verified"

    @classmethod
    def for_score(cls, score: int) -> "EvidenceQualityRating":
        if score >= 80:
            return cls.VERIFIED
        if score >= 60:
            return cls.STRONG
        if score >= 40:
            return cls.MODERATE
        return cls.WEAK


class FindingStatus(str, Enum):
    HYPOTHESIS = "HYPOTHESIS"
    CORRELATED = "CORRELATED"
    VALIDATED = "VALIDATED"
    VERIFIED = "VERIFIED"


class EvidenceQuality(BaseModel):
    """Deterministic evidence strength, independent from finding confidence."""

    model_config = ConfigDict(extra="forbid")

    score: int = Field(default=0, ge=0, le=100)
    rating: EvidenceQualityRating = EvidenceQualityRating.WEAK
    evidence_count: int = Field(default=0, ge=0)
    independent_source_count: int = Field(default=0, ge=0)
    validated_evidence_count: int = Field(default=0, ge=0)
    timestamp_correlated: bool = False
    contradiction_count: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_quality(self) -> "EvidenceQuality":
        expected = EvidenceQualityRating.for_score(self.score)
        if self.rating != expected:
            raise ValueError(
                f"rating must be {expected.value} for score {self.score}"
            )
        if self.validated_evidence_count > self.evidence_count:
            raise ValueError(
                "validated_evidence_count cannot exceed evidence_count"
            )
        if self.independent_source_count > self.evidence_count:
            raise ValueError(
                "independent_source_count cannot exceed evidence_count"
            )
        return self


class Finding(BaseModel):
    """A support finding with a verifiable source location."""

    model_config = ConfigDict(extra="forbid")

    issue: str = Field(min_length=1)
    severity: Severity
    confidence: float = Field(ge=0.0, le=1.0)
    evidence: str = Field(min_length=1)
    file: str = Field(min_length=1)
    line_number: int = Field(ge=1)
    reasoning: str = Field(min_length=1)
    recommended_action: str = Field(min_length=1)
    agent: str = Field(min_length=1)
    validation_notes: list[str] = Field(default_factory=list)
    evidence_quality: EvidenceQuality = Field(default_factory=EvidenceQuality)
    status: FindingStatus = FindingStatus.HYPOTHESIS
    confirmed_root_cause: bool = False

    @model_validator(mode="after")
    def enforce_root_cause_confirmation(self) -> "Finding":
        if self.confirmed_root_cause and not (
            self.evidence_quality.score >= 80
            and self.status == FindingStatus.VERIFIED
        ):
            raise ValueError(
                "confirmed root cause requires evidence quality >= 80 "
                "and VERIFIED status"
            )
        return self


class KustoQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: KustoQueryLevel
    query: str = Field(min_length=1)
    explanation: str = Field(min_length=1)


class FileDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str
    relative_path: str
    extension: str
    size_bytes: int = Field(ge=0)
    content: str
    sensitivity: Sensitivity

    @property
    def lines(self) -> list[str]:
        return self.content.splitlines()


class SkippedFile(BaseModel):
    path: str
    reason: str


class ScanResult(BaseModel):
    root: str
    documents: list[FileDocument] = Field(default_factory=list)
    skipped: list[SkippedFile] = Field(default_factory=list)
    total_bytes: int = 0


class RouteDecision(BaseModel):
    primary_intent: Intent
    intents: list[Intent]
    agent_names: list[str]
    rationale: str


class AnalysisRequest(BaseModel):
    root: Path
    instruction: str = "Analyze these support logs"
    selected_agents: list[str] | None = None


class AnalysisReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: str
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    instruction: str
    root: str
    route: RouteDecision
    findings: list[Finding] = Field(default_factory=list)
    kusto_queries: list[KustoQuery] = Field(default_factory=list)
    customer_response: str = ""
    lqr_draft: str = ""
    engineering_notes: str = ""
    model_enrichment: str | None = None
    scanned_files: int = 0
    skipped_files: int = 0
    scanned_bytes: int = 0
    redaction_count: int = 0
    warnings: list[str] = Field(default_factory=list)

    def as_safe_dict(self) -> dict[str, Any]:
        return self.model_dump(mode="json")

    def concise_summary(self) -> str:
        if not self.findings:
            return (
                f"Analysis completed across {self.scanned_files} files. "
                "No evidence-backed issue was identified."
            )
        highest = max(
            self.findings,
            key=lambda item: (
                {
                    Severity.INFORMATIONAL: 1,
                    Severity.LOW: 2,
                    Severity.MEDIUM: 3,
                    Severity.HIGH: 4,
                    Severity.CRITICAL: 5,
                }[item.severity],
                item.confidence,
            ),
        )
        return (
            f"Analysis completed with {len(self.findings)} findings. "
            f"Highest priority: {highest.issue}, {highest.severity.value}, "
            f"{highest.confidence:.0%} confidence."
        )
