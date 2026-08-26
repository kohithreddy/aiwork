from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.adapters import AgencyCliAdapter, AzureSpeechAdapter, McpRegistry
from app.api.routes import router
from app.config.settings import Settings, get_settings
from app.core.intent_router import IntentRouter
from app.core.orchestrator import AnalysisOrchestrator

STATIC_DIRECTORY = Path(__file__).parent / "static"
V2_STATIC_DIRECTORY = Path(__file__).parent.parent / "v2" / "static"


def create_app(settings: Settings | None = None) -> FastAPI:
    app_settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        app_settings.resolved_runtime_directory().mkdir(parents=True, exist_ok=True)
        yield

    app = FastAPI(
        title=app_settings.app_name,
        version="1.0.0",
        description="Local-first, evidence-grounded engineering incident assistant.",
        lifespan=lifespan,
    )
    orchestrator = AnalysisOrchestrator(app_settings)
    app.state.settings = app_settings
    app.state.orchestrator = orchestrator
    app.state.intent_router = IntentRouter(app_settings.wake_phrase)
    app.state.agency = AgencyCliAdapter(app_settings)
    app.state.speech = AzureSpeechAdapter(app_settings, orchestrator.redactor)
    app.state.mcp = McpRegistry(app_settings)
    app.include_router(router)
    app.mount("/static", StaticFiles(directory=STATIC_DIRECTORY), name="static")

    @app.get("/", include_in_schema=False)
    def dashboard() -> FileResponse:
        return FileResponse(STATIC_DIRECTORY / "index.html")

    @app.get("/v2", include_in_schema=False)
    def cinematic_dashboard() -> FileResponse:
        return FileResponse(V2_STATIC_DIRECTORY / "index.html")

    app.mount(
        "/v2",
        StaticFiles(directory=V2_STATIC_DIRECTORY, html=True),
        name="v2-static",
    )

    return app


app = create_app()
