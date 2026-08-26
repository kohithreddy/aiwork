from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response

from app.adapters.speech import SpeechAdapterError
from app.core.compliance import TRIP_WARNING
from app.core.security import SecurityError
from app.models.schemas import (
    AgencyInvocationRequest,
    AgencyInvocationResult,
    AgencyStatus,
    AnalysisRequest,
    AnalysisResponse,
    IntentPreviewRequest,
    IntentPreviewResponse,
    McpProviderState,
    ScanRequest,
    ScanResult,
    VoiceSynthesisRequest,
    VoiceTranscriptionResponse,
)

router = APIRouter(prefix="/api")


@router.get("/health")
def health(request: Request) -> dict[str, object]:
    settings = request.app.state.settings
    return {
        "status": "ok",
        "name": settings.app_name,
        "local_first": True,
        "mcp_enabled": settings.mcp_enabled,
        "speech_configured": request.app.state.speech.configured,
    }


@router.get("/config/public")
def public_config(request: Request) -> dict[str, object]:
    settings = request.app.state.settings
    return {
        "wake_phrase": settings.wake_phrase,
        "speech_language": settings.azure_speech_language,
        "initial_silence_timeout_ms": settings.speech_initial_silence_timeout_ms,
        "end_silence_timeout_ms": settings.speech_end_silence_timeout_ms,
        "noise_suppression": settings.speech_noise_suppression,
        "mcp_enabled": settings.mcp_enabled,
        "trip_warning": TRIP_WARNING,
        "supported_extensions": settings.scan_extensions,
    }


@router.post("/scan", response_model=ScanResult)
def scan(request: Request, payload: ScanRequest) -> ScanResult:
    try:
        return request.app.state.orchestrator.scan(payload)
    except SecurityError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/analyze", response_model=AnalysisResponse)
def analyze(request: Request, payload: AnalysisRequest) -> AnalysisResponse:
    try:
        return request.app.state.orchestrator.analyze(payload)
    except SecurityError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/intent/preview", response_model=IntentPreviewResponse)
def preview_intent(
    request: Request,
    payload: IntentPreviewRequest,
) -> IntentPreviewResponse:
    return request.app.state.intent_router.preview(payload)


@router.get("/agency/status", response_model=AgencyStatus)
def agency_status(request: Request, refresh: bool = False) -> AgencyStatus:
    return request.app.state.agency.detect(refresh=refresh)


@router.post("/agency/invoke", response_model=AgencyInvocationResult)
def agency_invoke(
    request: Request,
    payload: AgencyInvocationRequest,
) -> AgencyInvocationResult:
    try:
        return request.app.state.agency.invoke(payload)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/mcp/providers", response_model=list[McpProviderState])
def mcp_providers(request: Request) -> list[McpProviderState]:
    return request.app.state.mcp.list()


@router.post("/mcp/providers/{name}/enable", response_model=McpProviderState)
def enable_mcp_provider(
    request: Request,
    name: str,
    enabled: bool = Query(...),
    approved: bool = Query(False),
    contains_customer_data: bool = Query(False),
    warning_acknowledged: bool = Query(False),
) -> McpProviderState:
    try:
        return request.app.state.mcp.set_enabled(
            name,
            enabled=enabled,
            approved=approved,
            contains_customer_data=contains_customer_data,
            warning_acknowledged=warning_acknowledged,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.post("/voice/transcribe", response_model=VoiceTranscriptionResponse)
async def transcribe_voice(
    request: Request,
    audio: UploadFile = File(...),
    require_wake_phrase: bool = Query(True),
) -> VoiceTranscriptionResponse:
    if audio.content_type not in {
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "application/octet-stream",
    }:
        raise HTTPException(status_code=415, detail="Only WAV audio is accepted")
    payload = await audio.read(request.app.state.settings.speech_max_upload_bytes + 1)
    try:
        session_id, text, reason = request.app.state.speech.transcribe_wav(payload)
    except SpeechAdapterError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    preview = None
    if text:
        preview = request.app.state.intent_router.preview(
            IntentPreviewRequest(
                phrase=text,
                require_wake_phrase=require_wake_phrase,
            )
        )
    return VoiceTranscriptionResponse(
        session_id=session_id,
        text=text,
        reason=reason,
        intent_preview=preview,
    )


@router.post("/voice/synthesize")
def synthesize_voice(
    request: Request,
    payload: VoiceSynthesisRequest,
) -> Response:
    try:
        audio = request.app.state.speech.synthesize_voice_safe(payload.text)
    except SpeechAdapterError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return Response(content=audio, media_type="audio/wav")

