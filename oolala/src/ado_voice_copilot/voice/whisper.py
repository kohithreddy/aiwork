from __future__ import annotations

import subprocess
import uuid
from pathlib import Path

from ..config import WhisperConfig


class WhisperCppError(RuntimeError):
    pass


class WhisperCppAdapter:
    def __init__(self, config: WhisperConfig) -> None:
        self.config = config

    def transcribe(self, audio_path: str | Path) -> str:
        executable = Path(self.config.executable).expanduser().resolve()
        model = Path(self.config.model_path).expanduser().resolve()
        audio = Path(audio_path).expanduser().resolve()
        if not executable.is_file():
            raise WhisperCppError(
                f"whisper.cpp executable not found: {executable}"
            )
        if not model.is_file():
            raise WhisperCppError(f"Whisper model not found: {model}")
        if not audio.is_file():
            raise WhisperCppError(f"Audio file not found: {audio}")
        output_stem = audio.parent / f"transcript-{uuid.uuid4().hex}"
        command = [
            str(executable),
            "-m",
            str(model),
            "-f",
            str(audio),
            "-l",
            self.config.language,
            "-nt",
            "-otxt",
            "-of",
            str(output_stem),
        ]
        try:
            result = subprocess.run(
                command,
                check=False,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=self.config.max_recording_seconds * 4,
            )
        except (OSError, subprocess.TimeoutExpired) as error:
            raise WhisperCppError(f"whisper.cpp failed: {error}") from error
        transcript_path = output_stem.with_suffix(".txt")
        try:
            text = (
                transcript_path.read_text(encoding="utf-8", errors="replace")
                if transcript_path.is_file()
                else result.stdout
            )
        finally:
            transcript_path.unlink(missing_ok=True)
        if result.returncode != 0:
            raise WhisperCppError(
                f"whisper.cpp exited with code {result.returncode}: "
                f"{result.stderr.strip()[:500]}"
            )
        transcript = " ".join(text.split())
        if not transcript:
            raise WhisperCppError("whisper.cpp returned an empty transcript.")
        return transcript
