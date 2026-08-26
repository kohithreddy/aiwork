from __future__ import annotations

from app.core.intent_router import IntentRouter
from app.models.schemas import IntentName, IntentPreviewRequest


def test_wake_phrase_and_command_are_validated() -> None:
    router = IntentRouter("Hey ADO")

    preview = router.preview(
        IntentPreviewRequest(phrase="Hey ADO, analyze the local logs")
    )

    assert preview.accepted is True
    assert preview.wake_phrase_detected is True
    assert preview.intent == IntentName.ANALYZE


def test_missing_wake_phrase_does_not_run() -> None:
    preview = IntentRouter().preview(
        IntentPreviewRequest(phrase="analyze the logs", require_wake_phrase=True)
    )

    assert preview.accepted is False
    assert preview.intent == IntentName.UNKNOWN
    assert "Hey ADO" in (preview.reason or "")


def test_cancel_command_is_previewed() -> None:
    preview = IntentRouter().preview(
        IntentPreviewRequest(phrase="Hey ADO cancel that command")
    )

    assert preview.accepted is True
    assert preview.intent == IntentName.CANCEL

