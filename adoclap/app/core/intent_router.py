from __future__ import annotations

import re

from app.models.schemas import (
    IntentName,
    IntentPreviewRequest,
    IntentPreviewResponse,
)


class IntentRouter:
    def __init__(self, wake_phrase: str = "Hey ADO") -> None:
        self.wake_phrase = wake_phrase
        self._routes: tuple[tuple[IntentName, re.Pattern[str], str], ...] = (
            (
                IntentName.CANCEL,
                re.compile(r"\b(cancel|stop|never mind|abort)\b", re.IGNORECASE),
                "Cancel the pending command.",
            ),
            (
                IntentName.ANALYZE,
                re.compile(r"\b(analy[sz]e|investigate|diagnose|triage)\b", re.IGNORECASE),
                "Scan local evidence and run evidence-based analysis.",
            ),
            (
                IntentName.SCAN,
                re.compile(r"\b(scan|read|inspect)\b", re.IGNORECASE),
                "Scan supported local evidence files.",
            ),
            (
                IntentName.KUSTO,
                re.compile(r"\b(kusto|kql|quer(?:y|ies))\b", re.IGNORECASE),
                "Generate safe parameterized Kusto query templates.",
            ),
            (
                IntentName.SUMMARIZE,
                re.compile(r"\b(summary|summari[sz]e|update|lqr|rca)\b", re.IGNORECASE),
                "Generate evidence-grounded incident reports.",
            ),
            (
                IntentName.HELP,
                re.compile(r"\b(help|commands|what can you do)\b", re.IGNORECASE),
                "Show supported voice commands.",
            ),
        )

    def preview(self, request: IntentPreviewRequest) -> IntentPreviewResponse:
        phrase = re.sub(r"\s+", " ", request.phrase).strip()
        wake_pattern = re.compile(
            rf"^\s*{re.escape(self.wake_phrase)}[\s,;:.-]*",
            re.IGNORECASE,
        )
        wake_match = wake_pattern.match(phrase)
        wake_detected = wake_match is not None
        command = phrase[wake_match.end() :].strip() if wake_match else phrase

        if request.require_wake_phrase and not wake_detected:
            return IntentPreviewResponse(
                accepted=False,
                wake_phrase_detected=False,
                normalized_command=command,
                intent=IntentName.UNKNOWN,
                preview="No command will run.",
                reason=f"Start the phrase with '{self.wake_phrase}'.",
            )
        if not command:
            return IntentPreviewResponse(
                accepted=False,
                wake_phrase_detected=wake_detected,
                normalized_command="",
                intent=IntentName.UNKNOWN,
                preview="No command will run.",
                reason="The phrase contains no command.",
            )
        for intent, pattern, preview in self._routes:
            if pattern.search(command):
                return IntentPreviewResponse(
                    accepted=True,
                    wake_phrase_detected=wake_detected,
                    normalized_command=command,
                    intent=intent,
                    preview=preview,
                )
        return IntentPreviewResponse(
            accepted=False,
            wake_phrase_detected=wake_detected,
            normalized_command=command,
            intent=IntentName.UNKNOWN,
            preview="No command will run.",
            reason="Command was not recognized. Preview and rephrase it.",
        )
