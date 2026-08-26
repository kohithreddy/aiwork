from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from app.config.settings import Settings
from app.core.redaction import Redactor


class SpeechAdapterError(RuntimeError):
    pass


class AzureSpeechAdapter:
    """One-shot Azure Speech adapter used by explicit push-to-talk requests."""

    def __init__(self, settings: Settings, redactor: Redactor) -> None:
        self.settings = settings
        self.redactor = redactor

    @property
    def configured(self) -> bool:
        return bool(
            (self.settings.azure_speech_key and self.settings.azure_speech_region)
            or self.settings.azure_speech_endpoint
        )

    def transcribe_wav(self, audio: bytes) -> tuple[str, str, str]:
        if not self.configured:
            raise SpeechAdapterError("Azure Speech is not configured")
        if len(audio) > self.settings.speech_max_upload_bytes:
            raise SpeechAdapterError("Audio upload exceeds the configured size limit")
        if not audio.startswith(b"RIFF") or b"WAVE" not in audio[:16]:
            raise SpeechAdapterError("Push-to-talk audio must be a WAV file")
        speechsdk = self._load_sdk()
        runtime = self.settings.resolved_runtime_directory()
        runtime.mkdir(parents=True, exist_ok=True)
        session_id = uuid4().hex
        audio_path = runtime / f"speech-{session_id}.wav"
        audio_path.write_bytes(audio)
        try:
            speech_config = self._speech_config(speechsdk)
            speech_config.speech_recognition_language = self.settings.azure_speech_language
            speech_config.set_property(
                speechsdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,
                str(self.settings.speech_initial_silence_timeout_ms),
            )
            speech_config.set_property(
                speechsdk.PropertyId.Speech_SegmentationSilenceTimeoutMs,
                str(self.settings.speech_end_silence_timeout_ms),
            )
            audio_config = speechsdk.audio.AudioConfig(filename=str(audio_path))
            recognizer = speechsdk.SpeechRecognizer(
                speech_config=speech_config,
                audio_config=audio_config,
            )
            result = recognizer.recognize_once_async().get()
            reason = str(result.reason)
            if result.reason == speechsdk.ResultReason.RecognizedSpeech:
                return session_id, result.text.strip(), reason
            if result.reason == speechsdk.ResultReason.Canceled:
                details = speechsdk.CancellationDetails.from_result(result)
                raise SpeechAdapterError(
                    f"Azure Speech recognition canceled: {details.reason}"
                )
            return session_id, "", reason
        finally:
            audio_path.unlink(missing_ok=True)

    def synthesize_voice_safe(self, text: str) -> bytes:
        if not self.configured:
            raise SpeechAdapterError("Azure Speech is not configured")
        if self.redactor.contains_sensitive_data(text):
            raise SpeechAdapterError(
                "Speech was blocked because the text contains sensitive data"
            )
        safe_text = self.redactor.voice_safe(text)
        speechsdk = self._load_sdk()
        speech_config = self._speech_config(speechsdk)
        speech_config.speech_synthesis_voice_name = self.settings.azure_speech_voice
        synthesizer = speechsdk.SpeechSynthesizer(
            speech_config=speech_config,
            audio_config=None,
        )
        result = synthesizer.speak_text_async(safe_text).get()
        if result.reason != speechsdk.ResultReason.SynthesizingAudioCompleted:
            raise SpeechAdapterError("Azure Speech synthesis did not complete")
        return bytes(result.audio_data)

    def _speech_config(self, speechsdk: object) -> object:
        if self.settings.azure_speech_endpoint:
            return speechsdk.SpeechConfig(
                endpoint=self.settings.azure_speech_endpoint,
                subscription=self.settings.azure_speech_key,
            )
        return speechsdk.SpeechConfig(
            subscription=self.settings.azure_speech_key,
            region=self.settings.azure_speech_region,
        )

    @staticmethod
    def _load_sdk() -> object:
        try:
            import azure.cognitiveservices.speech as speechsdk
        except ImportError as exc:
            raise SpeechAdapterError(
                "Azure Speech SDK is not installed. Run setup.ps1."
            ) from exc
        return speechsdk

