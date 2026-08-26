from __future__ import annotations

import re
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from ..config import WhisperConfig
from ..redaction import Redactor
from .microphone import MicrophoneRecorder
from .whisper import WhisperCppAdapter


@dataclass(frozen=True)
class VoiceCommand:
    raw_transcript: str
    command_text: str
    wake_phrase_detected: bool
    accepted: bool


PreviewCallback = Callable[[VoiceCommand], None]
ApprovalCallback = Callable[[VoiceCommand], bool]
ExecuteCallback = Callable[[str], None]
ErrorCallback = Callable[[Exception], None]


class VoiceController:
    def __init__(
        self,
        config: WhisperConfig,
        *,
        workspace: str | Path = r".ado_voice_copilot\voice",
        recorder: MicrophoneRecorder | None = None,
        transcriber: WhisperCppAdapter | None = None,
        redactor: Redactor | None = None,
    ) -> None:
        self.config = config
        self.workspace = Path(workspace)
        self.recorder = recorder or MicrophoneRecorder(config)
        self.transcriber = transcriber or WhisperCppAdapter(config)
        self.redactor = redactor or Redactor()

    def capture_once(self) -> VoiceCommand:
        audio_path = self.workspace / f"capture-{uuid.uuid4().hex}.wav"
        try:
            self.recorder.record_until_silence(audio_path)
            transcript = self.transcriber.transcribe(audio_path)
            return self.interpret(transcript)
        finally:
            audio_path.unlink(missing_ok=True)

    def interpret(self, transcript: str) -> VoiceCommand:
        transcript = self.redactor.redact(transcript).text
        phrase = (self.config.wake_phrase or "").strip()
        detected = False
        command = transcript.strip()
        if phrase:
            match = re.search(re.escape(phrase), command, flags=re.IGNORECASE)
            if match:
                detected = True
                command = (
                    command[: match.start()] + command[match.end() :]
                ).strip(" ,.!:-")
        accepted = bool(command) and (
            not self.config.require_wake_phrase or detected
        )
        return VoiceCommand(
            raw_transcript=transcript,
            command_text=command,
            wake_phrase_detected=detected,
            accepted=accepted,
        )

    def listen_continuously(
        self,
        *,
        preview_callback: PreviewCallback,
        approval_callback: ApprovalCallback,
        execute_callback: ExecuteCallback,
        stop_event: threading.Event,
        error_callback: ErrorCallback | None = None,
    ) -> None:
        while not stop_event.is_set():
            try:
                command = self.capture_once()
                preview_callback(command)
                if (
                    command.accepted
                    and approval_callback(command)
                    and not stop_event.is_set()
                ):
                    execute_callback(command.command_text)
            except Exception as error:
                if error_callback:
                    error_callback(error)
                    stop_event.wait(1.0)
                else:
                    raise
