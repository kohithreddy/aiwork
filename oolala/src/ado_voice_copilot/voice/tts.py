from __future__ import annotations

import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Protocol

from ..config import TTSConfig


class TextToSpeech(Protocol):
    def speak(self, text: str) -> None:
        ...


def _play_wav(
    audio_path: Path,
    provider: str,
    timeout_seconds: float,
) -> None:
    escaped_path = str(audio_path).replace("'", "''")
    script = (
        "Add-Type -AssemblyName System;"
        f"$p=New-Object System.Media.SoundPlayer('{escaped_path}');"
        "$p.PlaySync();$p.Dispose()"
    )
    try:
        result = subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                script,
            ],
            check=False,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_seconds,
        )
    except subprocess.TimeoutExpired as error:
        raise RuntimeError(
            f"{provider} speech playback timed out after "
            f"{timeout_seconds:g} seconds."
        ) from error
    if result.returncode != 0:
        raise RuntimeError(
            f"{provider} speech playback failed: "
            f"{result.stderr.strip()[:300]}"
        )


class WindowsTextToSpeech:
    def __init__(
        self,
        rate: int = 0,
        voice_gender: str = "female",
        voice_name: str | None = None,
    ) -> None:
        self.rate = rate
        self.voice_gender = voice_gender
        self.voice_name = voice_name

    def speak(self, text: str) -> None:
        encoded = base64.b64encode(text.encode("utf-16-le")).decode("ascii")
        gender = self.voice_gender.capitalize()
        voice_selection = ""
        if self.voice_name:
            voice_name = self.voice_name.replace("'", "''")
            voice_selection = f"$s.SelectVoice('{voice_name}');"
        elif gender in {"Female", "Male"}:
            voice_selection = (
                "$v=$s.GetInstalledVoices()|Where-Object{"
                "$_.Enabled -and $_.VoiceInfo.Gender.ToString() -eq "
                f"'{gender}'"
                "}|Select-Object -First 1;"
                "if($v){$s.SelectVoice($v.VoiceInfo.Name)};"
            )
        script = (
            "Add-Type -AssemblyName System.Speech;"
            f"$b=[Convert]::FromBase64String('{encoded}');"
            "$t=[Text.Encoding]::Unicode.GetString($b);"
            "$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
            f"{voice_selection}"
            f"$s.Rate={self.rate};$s.Speak($t);$s.Dispose()"
        )
        try:
            result = subprocess.run(
                [
                    "powershell.exe",
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    script,
                ],
                check=False,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
            )
        except subprocess.TimeoutExpired as error:
            raise RuntimeError(
                "Windows text-to-speech timed out after 120 seconds."
            ) from error
        if result.returncode != 0:
            raise RuntimeError(
                f"Windows text-to-speech failed: {result.stderr.strip()[:300]}"
            )


def list_installed_windows_voices() -> list[str]:
    script = (
        "Add-Type -AssemblyName System.Speech;"
        "$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;"
        "$voices=@($s.GetInstalledVoices()|Where-Object{$_.Enabled}|"
        "ForEach-Object{$_.VoiceInfo.Name});"
        "$s.Dispose();"
        "$voices|ConvertTo-Json -Compress"
    )
    result = subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            script,
        ],
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Unable to list Windows voices: {result.stderr.strip()[:300]}"
        )
    if not result.stdout.strip():
        return []
    parsed = json.loads(result.stdout)
    if isinstance(parsed, str):
        return [parsed]
    return [str(name) for name in parsed]


class AzureSpeechTextToSpeech:
    def __init__(self, config: TTSConfig) -> None:
        if not config.azure_speech_enabled:
            raise PermissionError("Azure Speech is disabled.")
        self.config = config

    def speak(self, text: str) -> None:
        key = os.getenv(self.config.azure_key_env)
        region = os.getenv(self.config.azure_region_env)
        if not key or not region:
            raise RuntimeError(
                "Azure Speech environment variables are not configured."
            )
        try:
            import azure.cognitiveservices.speech as speechsdk
        except ImportError as error:
            raise RuntimeError(
                "Install the optional 'azure-speech' dependency."
            ) from error
        speech_config = speechsdk.SpeechConfig(subscription=key, region=region)
        if self.config.voice_name:
            speech_config.speech_synthesis_voice_name = self.config.voice_name
        synthesizer = speechsdk.SpeechSynthesizer(
            speech_config=speech_config
        )
        result = synthesizer.speak_text_async(text).get()
        if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
            raise RuntimeError("Azure Speech synthesis did not complete.")


class OpenAITextToSpeech:
    def __init__(self, config: TTSConfig) -> None:
        self.config = config

    def speak(self, text: str) -> None:
        if not os.getenv(self.config.openai_key_env):
            raise RuntimeError(
                f"{self.config.openai_key_env} is not configured."
            )
        try:
            from openai import OpenAI
        except ImportError as error:
            raise RuntimeError("Install the OpenAI dependency.") from error

        audio_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                suffix=".wav",
                delete=False,
            ) as audio_file:
                audio_path = Path(audio_file.name)

            request = {
                "model": self.config.openai_model,
                "voice": self.config.voice_name or "verse",
                "input": text,
                "response_format": "wav",
            }
            if self.config.openai_instructions:
                request["instructions"] = self.config.openai_instructions

            response = OpenAI().audio.speech.create(**request)
            response.write_to_file(audio_path)
            _play_wav(
                audio_path,
                "OpenAI",
                self.config.playback_timeout_seconds,
            )
        finally:
            if audio_path:
                audio_path.unlink(missing_ok=True)


class PiperTextToSpeech:
    def __init__(self, config: TTSConfig) -> None:
        self.config = config

    def speak(self, text: str) -> None:
        executable = Path(self.config.piper_executable)
        model = Path(self.config.piper_model)
        if not executable.is_file():
            raise RuntimeError(
                f"Piper executable was not found: {executable}"
            )
        if not model.is_file():
            raise RuntimeError(f"Piper voice model was not found: {model}")

        audio_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                suffix=".wav",
                delete=False,
            ) as audio_file:
                audio_path = Path(audio_file.name)
            try:
                result = subprocess.run(
                    [
                        str(executable),
                        "--model",
                        str(model),
                        "--output_file",
                        str(audio_path),
                    ],
                    input=text,
                    check=False,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=self.config.synthesis_timeout_seconds,
                )
            except subprocess.TimeoutExpired as error:
                raise RuntimeError(
                    "Piper synthesis timed out after "
                    f"{self.config.synthesis_timeout_seconds:g} seconds."
                ) from error
            if result.returncode != 0:
                raise RuntimeError(
                    "Piper synthesis failed: "
                    f"{result.stderr.strip()[:300]}"
                )
            _play_wav(
                audio_path,
                "Piper",
                self.config.playback_timeout_seconds,
            )
        finally:
            if audio_path:
                audio_path.unlink(missing_ok=True)


def build_tts(config: TTSConfig) -> TextToSpeech:
    provider = config.provider.casefold()
    if provider == "piper":
        return PiperTextToSpeech(config)
    if provider == "openai":
        return OpenAITextToSpeech(config)
    if provider == "azure":
        return AzureSpeechTextToSpeech(config)
    return WindowsTextToSpeech(
        config.rate,
        config.voice_gender,
        config.voice_name,
    )
