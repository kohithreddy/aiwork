from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ScannerConfig(StrictModel):
    allowed_extensions: set[str] = {
        ".log", ".txt", ".json", ".xml", ".yaml", ".yml", ".csv"
    }
    max_files: int = Field(default=500, ge=1, le=10_000)
    max_file_size_bytes: int = Field(
        default=5 * 1024 * 1024, ge=1, le=100 * 1024 * 1024
    )
    excluded_folders: set[str] = {
        ".git", ".venv", "venv", "node_modules", "__pycache__",
        "bin", "obj", "artifacts",
    }
    follow_symlinks: bool = False


class PrivacyConfig(StrictModel):
    never_upload: Literal[True] = True
    redact_model_prompts: Literal[True] = True
    redact_outputs: Literal[True] = True
    mark_all_scanned_files_sensitive: bool = True


class OllamaConfig(StrictModel):
    enabled: bool = False
    base_url: str = "http://127.0.0.1:11434"
    preferred_models: list[str] = [
        "qwen3:8b", "llama3.1:8b", "gemma3", "mistral-small"
    ]
    request_timeout_seconds: float = Field(default=90.0, gt=0, le=600)
    allow_remote_endpoint: bool = False


class WhisperConfig(StrictModel):
    executable: str = r"tools\whisper.cpp\build\bin\Release\whisper-cli.exe"
    model_path: str = r"tools\whisper.cpp\models\ggml-base.en.bin"
    language: str = "en"
    sample_rate: int = 16_000
    silence_timeout_seconds: float = Field(default=2.0, ge=0.5, le=30)
    max_recording_seconds: float = Field(default=45.0, ge=2, le=600)
    noise_suppression: bool = True
    noise_gate_threshold: float = Field(default=0.015, gt=0, lt=1)
    continuous_listening: bool = True
    wake_phrase: str | None = "Hey ADO"
    require_wake_phrase: bool = False


class PortalLaunchConfig(StrictModel):
    wake_phrase: str = "Wake up ADO"
    activate_on_sound: bool = True
    sound_active_threshold: float = Field(default=0.03, gt=0, le=1)
    clap_enabled: bool = True
    clap_peak_threshold: float = Field(default=0.65, gt=0, le=1)
    clap_active_threshold: float = Field(default=0.25, gt=0, le=1)
    clap_max_active_seconds: float = Field(default=0.25, gt=0, le=2)
    silence_timeout_seconds: float = Field(default=0.8, ge=0.5, le=5)
    max_recording_seconds: float = Field(default=8.0, ge=2, le=60)


class TTSConfig(StrictModel):
    enabled: bool = True
    provider: str = "windows"
    rate: int = Field(default=0, ge=-10, le=10)
    synthesis_timeout_seconds: float = Field(default=60.0, gt=0, le=300)
    playback_timeout_seconds: float = Field(default=120.0, gt=0, le=600)
    voice_gender: Literal["female", "male", "default"] = "female"
    voice_name: str | None = None
    openai_model: str = "gpt-4o-mini-tts"
    openai_instructions: str | None = None
    openai_key_env: str = "OPENAI_API_KEY"
    piper_executable: str = r".venv\Scripts\piper.exe"
    piper_model: str = r"models\piper\en_US-lessac-medium.onnx"
    azure_speech_enabled: bool = False
    azure_region_env: str = "AZURE_SPEECH_REGION"
    azure_key_env: str = "AZURE_SPEECH_KEY"


class MCPServiceConfig(StrictModel):
    enabled: bool = False


class MCPConfig(StrictModel):
    enabled: bool = False
    require_approval: Literal[True] = True
    services: dict[str, MCPServiceConfig] = Field(
        default_factory=lambda: {
            name: MCPServiceConfig()
            for name in (
                "azure_devops", "bluebird", "kusto", "icm",
                "microsoft_learn",
            )
        }
    )


class AppConfig(StrictModel):
    scanner: ScannerConfig = Field(default_factory=ScannerConfig)
    privacy: PrivacyConfig = Field(default_factory=PrivacyConfig)
    ollama: OllamaConfig = Field(default_factory=OllamaConfig)
    whisper: WhisperConfig = Field(default_factory=WhisperConfig)
    portal_launch: PortalLaunchConfig = Field(default_factory=PortalLaunchConfig)
    tts: TTSConfig = Field(default_factory=TTSConfig)
    mcp: MCPConfig = Field(default_factory=MCPConfig)


def _deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    merged = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def _environment_overrides() -> dict[str, Any]:
    values: dict[str, Any] = {}
    boolean_vars = {
        "ADO_VOICE_OLLAMA_ENABLED": ("ollama", "enabled"),
        "ADO_VOICE_MCP_ENABLED": ("mcp", "enabled"),
        "ADO_VOICE_AZURE_SPEECH_ENABLED": ("tts", "azure_speech_enabled"),
        "ADO_VOICE_REQUIRE_WAKE_PHRASE": ("whisper", "require_wake_phrase"),
    }
    for name, path in boolean_vars.items():
        if name in os.environ:
            values.setdefault(path[0], {})[path[1]] = (
                os.environ[name].strip().lower() in {"1", "true", "yes", "on"}
            )
    if value := os.getenv("ADO_VOICE_OLLAMA_URL"):
        values.setdefault("ollama", {})["base_url"] = value
    if value := os.getenv("ADO_VOICE_WAKE_PHRASE"):
        values.setdefault("whisper", {})["wake_phrase"] = value
    return values


def load_config(path: str | Path | None = None) -> AppConfig:
    data: dict[str, Any] = {}
    if path:
        config_path = Path(path)
        if not config_path.is_file():
            raise FileNotFoundError(f"Configuration file not found: {config_path}")
        text = config_path.read_text(encoding="utf-8")
        loaded = (
            json.loads(text)
            if config_path.suffix.lower() == ".json"
            else (yaml.safe_load(text) or {})
        )
        if not isinstance(loaded, dict):
            raise ValueError("Configuration root must be a mapping.")
        data = loaded
    return AppConfig.model_validate(
        _deep_merge(data, _environment_overrides())
    )
