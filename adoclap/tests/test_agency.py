from __future__ import annotations

import json
import subprocess

import pytest

from app.adapters.agency import AgencyCliAdapter
from app.config.settings import Settings
from app.models.schemas import AgencyInvocationRequest


def test_agency_discovers_and_allowlists_commands(
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("app.adapters.agency.shutil.which", lambda _: r"C:\tools\agency.exe")

    def fake_run(argv, **kwargs):
        if "--version" in argv:
            return subprocess.CompletedProcess(argv, 0, "agency 2.0\n", "")
        if "--help" in argv:
            return subprocess.CompletedProcess(
                argv,
                0,
                "Usage: agency <command>\n\nCommands:\n  inspect  Inspect workspace\n"
                "  status   Show status\n\nOptions:\n  --help\n",
                "",
            )
        return subprocess.CompletedProcess(argv, 0, json.dumps({"ok": True}), "")

    monkeypatch.setattr("app.adapters.agency.subprocess.run", fake_run)
    adapter = AgencyCliAdapter(settings)

    status = adapter.detect()
    result = adapter.invoke(AgencyInvocationRequest(command="inspect", arguments=["."]))

    assert status.commands == ["inspect", "status"]
    assert result.command[1:] == ["inspect", "."]
    assert result.parsed_json == {"ok": True}


def test_agency_rejects_undiscovered_command(
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    adapter = AgencyCliAdapter(settings)
    adapter._status = adapter.detect()
    adapter._status.available = True
    adapter._status.executable = r"C:\tools\agency.exe"
    adapter._status.commands = ["status"]

    with pytest.raises(PermissionError, match="allowlist"):
        adapter.invoke(AgencyInvocationRequest(command="delete", arguments=[]))


def test_agency_arguments_reject_control_characters() -> None:
    with pytest.raises(ValueError, match="prohibited"):
        AgencyInvocationRequest(command="status", arguments=["bad\nargument"])

