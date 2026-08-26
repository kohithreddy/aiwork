from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Severity(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class Confidence(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class Evidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    file: str
    line: int = Field(ge=1)
    sanitized_text: str = Field(min_length=1, max_length=2_000)


class Finding(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str
    title: str
    severity: Severity
    confidence: Confidence
    evidence: Evidence
    reasoning: str
    potential_root_cause: str
    recommended_actions: list[str] = Field(default_factory=list)


class ScanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = "."
    max_files: int | None = Field(default=None, ge=1, le=10_000)
    max_file_bytes: int | None = Field(default=None, ge=1)
    exclusions: list[str] = Field(default_factory=list, max_length=100)


class ScannedFile(BaseModel):
    path: str
    size_bytes: int = Field(ge=0)
    line_count: int = Field(ge=0)
    lines: list[str] = Field(default_factory=list, exclude=True)


class ScanResult(BaseModel):
    root: str
    files: list[ScannedFile]
    skipped: list[str]
    truncated: bool
    total_bytes: int = Field(ge=0)


class AnalysisRequest(ScanRequest):
    incident_context: str | None = Field(default=None, max_length=4_000)


class KustoCategory(StrEnum):
    VALIDATION = "validation"
    INVESTIGATION = "investigation"
    FOLLOW_UP = "follow-up"


class KustoQuery(BaseModel):
    name: str
    category: KustoCategory
    explanation: str
    parameters: dict[str, str]
    template: str


class ReportBundle(BaseModel):
    rca_summary: str
    lqr: str
    customer_update: str
    internal_notes: str
    voice_safe_summary: str


class AnalysisResponse(BaseModel):
    scan: ScanResult
    findings: list[Finding]
    root_cause: str
    recommended_actions: list[str]
    kusto_queries: list[KustoQuery]
    reports: ReportBundle


class IntentName(StrEnum):
    ANALYZE = "analyze"
    SCAN = "scan"
    KUSTO = "kusto"
    SUMMARIZE = "summarize"
    CANCEL = "cancel"
    HELP = "help"
    UNKNOWN = "unknown"


class IntentPreviewRequest(BaseModel):
    phrase: str = Field(min_length=1, max_length=500)
    require_wake_phrase: bool = True


class IntentPreviewResponse(BaseModel):
    accepted: bool
    wake_phrase_detected: bool
    normalized_command: str
    intent: IntentName
    preview: str
    reason: str | None = None


class AgencyInvocationRequest(BaseModel):
    command: str = Field(min_length=1, max_length=100)
    arguments: list[str] = Field(default_factory=list, max_length=50)
    timeout_seconds: int | None = Field(default=None, ge=1, le=300)

    @field_validator("arguments")
    @classmethod
    def validate_arguments(cls, value: list[str]) -> list[str]:
        for argument in value:
            if len(argument) > 1_000 or any(char in argument for char in ("\x00", "\r", "\n")):
                raise ValueError("Agency arguments contain prohibited characters or are too long")
        return value


class AgencyStatus(BaseModel):
    available: bool
    executable: str | None = None
    version: str | None = None
    commands: list[str] = Field(default_factory=list)
    diagnostic: str | None = None


class AgencyInvocationResult(BaseModel):
    command: list[str]
    return_code: int
    stdout: str
    stderr: str
    parsed_json: Any | None = None
    timed_out: bool = False


class VoiceSynthesisRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1_000)
    voice_safe: Literal[True]


class VoiceTranscriptionResponse(BaseModel):
    session_id: str
    text: str
    reason: str
    intent_preview: IntentPreviewResponse | None = None


class McpProviderState(BaseModel):
    name: str
    enabled: bool
    approved: bool
    available: bool
    warning: str | None = None

