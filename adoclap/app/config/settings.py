from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables prefixed with ``ADO_``."""

    model_config = SettingsConfigDict(
        env_prefix="ADO_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ADO Voice Copilot"
    host: str = "127.0.0.1"
    port: int = Field(default=8765, ge=1, le=65535)
    workspace_root: Path = Field(default_factory=Path.cwd)
    runtime_directory: Path = Path(".runtime")

    scan_max_files: int = Field(default=500, ge=1, le=10_000)
    scan_max_file_bytes: int = Field(default=5 * 1024 * 1024, ge=1)
    scan_max_total_bytes: int = Field(default=50 * 1024 * 1024, ge=1)
    scan_exclusions: Annotated[tuple[str, ...], NoDecode] = (
        ".git",
        ".venv",
        "venv",
        "node_modules",
        "__pycache__",
        ".runtime",
    )
    scan_extensions: Annotated[tuple[str, ...], NoDecode] = (
        ".log",
        ".txt",
        ".json",
        ".xml",
        ".yaml",
        ".yml",
        ".csv",
    )

    agency_executable: str | None = None
    agency_candidates: Annotated[tuple[str, ...], NoDecode] = ("agency", "agency-cli")
    agency_timeout_seconds: int = Field(default=30, ge=1, le=300)
    agency_output_limit_bytes: int = Field(default=1024 * 1024, ge=1024)

    azure_speech_key: str | None = None
    azure_speech_region: str | None = None
    azure_speech_endpoint: str | None = None
    azure_speech_language: str = "en-US"
    azure_speech_voice: str = "en-US-AvaMultilingualNeural"
    speech_initial_silence_timeout_ms: int = Field(default=5000, ge=500, le=30_000)
    speech_end_silence_timeout_ms: int = Field(default=1200, ge=200, le=10_000)
    speech_noise_suppression: bool = True
    speech_max_upload_bytes: int = Field(default=10 * 1024 * 1024, ge=1024)
    wake_phrase: str = "Hey ADO"

    mcp_enabled: bool = False
    mcp_approved_providers: Annotated[tuple[str, ...], NoDecode] = ()

    @field_validator("workspace_root", "runtime_directory", mode="before")
    @classmethod
    def expand_paths(cls, value: str | Path) -> Path:
        return Path(value).expanduser()

    @field_validator("scan_extensions", mode="before")
    @classmethod
    def normalize_extensions(cls, value: object) -> object:
        if isinstance(value, str):
            value = tuple(part.strip() for part in value.split(",") if part.strip())
        if isinstance(value, (tuple, list)):
            return tuple(
                item.lower() if str(item).startswith(".") else f".{str(item).lower()}"
                for item in value
            )
        return value

    @field_validator(
        "scan_exclusions",
        "agency_candidates",
        "mcp_approved_providers",
        mode="before",
    )
    @classmethod
    def parse_comma_separated_tuple(cls, value: object) -> object:
        if isinstance(value, str):
            return tuple(part.strip() for part in value.split(",") if part.strip())
        return value

    def resolved_workspace(self) -> Path:
        return self.workspace_root.resolve()

    def resolved_runtime_directory(self) -> Path:
        path = self.runtime_directory
        if not path.is_absolute():
            path = self.resolved_workspace() / path
        return path.resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
