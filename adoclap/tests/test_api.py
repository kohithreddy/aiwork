from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config.settings import Settings
from app.main import create_app


def test_health_preview_and_analysis_are_local(
    settings: Settings,
    tmp_path: Path,
) -> None:
    (tmp_path / "service.log").write_text(
        "TimeoutException: dependency timed out\n",
        encoding="utf-8",
    )
    app = create_app(settings)

    with TestClient(app) as client:
        health = client.get("/api/health")
        preview = client.post(
            "/api/intent/preview",
            json={"phrase": "Hey ADO, analyze logs", "require_wake_phrase": True},
        )
        analysis = client.post("/api/analyze", json={"path": "."})

    assert health.status_code == 200
    assert health.json()["local_first"] is True
    assert preview.json()["intent"] == "analyze"
    assert analysis.status_code == 200
    assert analysis.json()["findings"][0]["evidence"]["line"] == 1


def test_api_rejects_workspace_escape(settings: Settings, tmp_path: Path) -> None:
    app = create_app(settings)

    with TestClient(app) as client:
        response = client.post("/api/scan", json={"path": str(tmp_path.parent)})

    assert response.status_code == 400
    assert "outside" in response.json()["detail"]


def test_voice_requires_configuration_and_voice_safe_literal(
    settings: Settings,
) -> None:
    app = create_app(settings)

    with TestClient(app) as client:
        invalid = client.post(
            "/api/voice/synthesize",
            json={"text": "safe summary", "voice_safe": False},
        )
        unconfigured = client.post(
            "/api/voice/synthesize",
            json={"text": "safe summary", "voice_safe": True},
        )

    assert invalid.status_code == 422
    assert unconfigured.status_code == 422
    assert "not configured" in unconfigured.json()["detail"]

