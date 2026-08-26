from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config.settings import Settings
from app.main import create_app


def test_dashboard_contains_required_sections_and_warning() -> None:
    html = Path("app/static/index.html").read_text(encoding="utf-8")

    for heading in (
        "Session Status",
        "Voice Status",
        "Recognized Command",
        "Files Analyzed",
        "Agent Activity",
        "Voice Copilot",
        "Local Evidence",
        "Structured Findings",
        "Root Cause",
        "Recommended Actions",
        "Kusto Queries",
        "Incident Reports",
        "Customer Summary",
        "Export Report",
        "Agency CLI",
        "MCP &amp; Compliance",
        "RCA Summary",
        "LQR",
        "Customer Update",
        "Internal Notes",
    ):
        assert heading in html
    assert "Verify current TRiP approval requirements before use." in html
    assert 'src="/static/app.js" type="module"' in html
    assert 'id="command-palette"' in html
    assert 'id="command-search"' in html
    assert 'id="toast-region"' in html


def test_cinematic_v2_contains_voice_agent_and_folder_flow(settings: Settings) -> None:
    html = Path("v2/static/index.html").read_text(encoding="utf-8")

    for required in (
        'id="listen-button"',
        'id="assembly"',
        'data-agent="Log Analysis"',
        'data-agent="Evidence Validation"',
        'data-agent="Kusto Query"',
        'id="mission-command"',
        'id="folder-dialog"',
        'id="choose-folder"',
        'id="particle-canvas"',
        'id="analysis-overlay"',
        'data-analysis-agent="log"',
        'data-analysis-agent="summary"',
        'id="analysis-phase"',
        'id="outcome-dialog"',
        'id="outcome-summary-text"',
        'src="/v2/assets/ado.svg"',
        'src="/v2/assets/boards.svg"',
        'src="/v2/assets/repos.svg"',
        'src="/v2/assets/test-plans.svg"',
        'src="/v2/assets/artifacts.svg"',
        'class="service-orbit service-orbit-one"',
    ):
        assert required in html

    assert 'class="core-pod pod-evidence"' not in html
    assert 'class="core-pod pod-agents"' not in html
    assert 'class="core-pod pod-output"' not in html

    with TestClient(create_app(settings)) as client:
        page = client.get("/v2")
        trailing_slash_page = client.get("/v2/")
        stylesheet = client.get("/v2/styles.css")

    assert page.status_code == 200
    assert "ADO Voice" in page.text
    assert trailing_slash_page.status_code == 200
    assert "ADO Voice" in trailing_slash_page.text
    assert stylesheet.status_code == 200
