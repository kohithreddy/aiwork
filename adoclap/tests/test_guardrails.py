from __future__ import annotations

import pytest

from app.adapters.mcp import McpRegistry
from app.config.settings import Settings
from app.core.compliance import TRIP_WARNING
from app.core.redaction import Redactor


def test_redactor_sanitizes_evidence_and_voice_paths() -> None:
    redactor = Redactor()
    raw = (
        "token=supersecret user@example.com 10.20.30.40 "
        r"C:\Users\customer\incident.log"
    )

    sanitized = redactor.redact(raw)
    spoken = redactor.voice_safe(raw)

    assert "supersecret" not in sanitized
    assert "user@example.com" not in sanitized
    assert "10.20.30.40" not in sanitized
    assert r"C:\Users" not in spoken
    assert redactor.contains_sensitive_data(raw) is True


def test_mcp_is_default_deny_and_displays_exact_warning(settings: Settings) -> None:
    registry = McpRegistry(settings)

    assert all(provider.enabled is False for provider in registry.list())
    assert all(provider.warning == TRIP_WARNING for provider in registry.list())
    with pytest.raises(PermissionError, match="disabled"):
        registry.set_enabled("kusto", enabled=True, approved=True)


def test_mcp_customer_data_requires_warning_acknowledgement(
    tmp_path,
) -> None:
    settings = Settings(
        workspace_root=tmp_path,
        mcp_enabled=True,
        mcp_approved_providers=("kusto",),
    )
    registry = McpRegistry(settings)

    with pytest.raises(PermissionError, match="TRiP"):
        registry.set_enabled(
            "kusto",
            enabled=True,
            approved=True,
            contains_customer_data=True,
            warning_acknowledged=False,
        )

