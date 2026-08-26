import subprocess
import sys
import types
import wave
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from ado_voice_copilot.config import (
    AppConfig,
    PortalLaunchConfig,
    TTSConfig,
    WhisperConfig,
)
from ado_voice_copilot.portal_launcher import (
    ClapDetector,
    PortalLauncher,
    SoundActivityDetector,
    _dashboard_command,
)
from ado_voice_copilot.voice import VoiceController
from ado_voice_copilot.voice.tts import (
    AzureSpeechTextToSpeech,
    OpenAITextToSpeech,
    PiperTextToSpeech,
    WindowsTextToSpeech,
    build_tts,
)


def test_voice_interpretation_strips_optional_wake_phrase():
    controller = VoiceController(
        WhisperConfig(wake_phrase="Hey ADO", require_wake_phrase=True)
    )

    command = controller.interpret("Hey ADO, analyze the pipeline logs.")

    assert command.accepted
    assert command.wake_phrase_detected
    assert command.command_text == "analyze the pipeline logs"


def test_voice_rejects_missing_required_wake_phrase():
    controller = VoiceController(
        WhisperConfig(wake_phrase="Hey ADO", require_wake_phrase=True)
    )

    command = controller.interpret("analyze the pipeline logs")

    assert not command.accepted


def test_windows_tts_prefers_a_female_voice(monkeypatch):
    captured = {}

    def fake_run(command, **kwargs):
        captured["command"] = command
        return SimpleNamespace(returncode=0, stderr="")

    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.subprocess.run",
        fake_run,
    )

    WindowsTextToSpeech(rate=-1, voice_gender="female").speak(
        "Logzi Agent online."
    )

    script = captured["command"][-1]
    assert "Gender.ToString() -eq 'Female'" in script
    assert "$s.Rate=-1" in script


def test_windows_tts_uses_an_explicit_voice_name(monkeypatch):
    captured = {}

    def fake_run(command, **kwargs):
        captured["command"] = command
        return SimpleNamespace(returncode=0, stderr="")

    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.subprocess.run",
        fake_run,
    )

    build_tts(
        TTSConfig(voice_name="Microsoft David Desktop", rate=1)
    ).speak("Voice preview")

    script = captured["command"][-1]
    assert "$s.SelectVoice('Microsoft David Desktop')" in script
    assert "Gender.ToString()" not in script
    assert "$s.Rate=1" in script


def test_azure_tts_uses_the_configured_neural_voice(monkeypatch):
    captured = {}

    class FakeSpeechConfig:
        def __init__(self, *, subscription, region):
            captured["subscription"] = subscription
            captured["region"] = region
            self.speech_synthesis_voice_name = None

    class FakeSynthesizer:
        def __init__(self, *, speech_config):
            captured["voice_name"] = (
                speech_config.speech_synthesis_voice_name
            )

        def speak_text_async(self, text):
            captured["text"] = text
            return SimpleNamespace(
                get=lambda: SimpleNamespace(reason="completed")
            )

    speech_module = types.ModuleType("azure.cognitiveservices.speech")
    speech_module.SpeechConfig = FakeSpeechConfig
    speech_module.SpeechSynthesizer = FakeSynthesizer
    speech_module.ResultReason = SimpleNamespace(
        SynthesizingAudioCompleted="completed"
    )
    cognitiveservices_module = types.ModuleType("azure.cognitiveservices")
    cognitiveservices_module.speech = speech_module
    azure_module = types.ModuleType("azure")
    azure_module.cognitiveservices = cognitiveservices_module
    monkeypatch.setitem(sys.modules, "azure", azure_module)
    monkeypatch.setitem(
        sys.modules,
        "azure.cognitiveservices",
        cognitiveservices_module,
    )
    monkeypatch.setitem(
        sys.modules,
        "azure.cognitiveservices.speech",
        speech_module,
    )
    monkeypatch.setenv("AZURE_SPEECH_KEY", "test-key")
    monkeypatch.setenv("AZURE_SPEECH_REGION", "test-region")

    AzureSpeechTextToSpeech(
        TTSConfig(
            provider="azure",
            voice_name="en-US-LunaNeural",
            azure_speech_enabled=True,
        )
    ).speak("Investigation complete.")

    assert captured["voice_name"] == "en-US-LunaNeural"
    assert captured["text"] == "Investigation complete."


def test_openai_tts_uses_verse_with_patient_instructions(
    monkeypatch,
    tmp_path,
):
    captured = {}

    class FakeResponse:
        def write_to_file(self, path):
            captured["audio_path"] = path
            path.write_bytes(b"RIFF")

    class FakeSpeech:
        def create(self, **request):
            captured["request"] = request
            return FakeResponse()

    class FakeOpenAI:
        def __init__(self):
            self.audio = SimpleNamespace(speech=FakeSpeech())

    openai_module = types.ModuleType("openai")
    openai_module.OpenAI = FakeOpenAI
    monkeypatch.setitem(sys.modules, "openai", openai_module)
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.tempfile.NamedTemporaryFile",
        lambda **kwargs: open(tmp_path / "speech.wav", "wb"),
    )
    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.subprocess.run",
        lambda *args, **kwargs: SimpleNamespace(returncode=0, stderr=""),
    )

    OpenAITextToSpeech(
        TTSConfig(
            provider="openai",
            voice_name="verse",
            openai_instructions="Speak calmly and patiently.",
        )
    ).speak("Investigation complete.")

    assert captured["request"] == {
        "model": "gpt-4o-mini-tts",
        "voice": "verse",
        "input": "Investigation complete.",
        "response_format": "wav",
        "instructions": "Speak calmly and patiently.",
    }
    assert not captured["audio_path"].exists()


def test_piper_tts_uses_the_local_lessac_model(monkeypatch, tmp_path):
    executable = tmp_path / "piper.exe"
    model = tmp_path / "en_US-lessac-medium.onnx"
    executable.write_bytes(b"")
    model.write_bytes(b"")
    calls = []

    def fake_run(command, **kwargs):
        calls.append((command, kwargs))
        if command[0] == str(executable):
            Path(command[-1]).write_bytes(b"RIFF")
        return SimpleNamespace(returncode=0, stderr="")

    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.subprocess.run",
        fake_run,
    )

    PiperTextToSpeech(
        TTSConfig(
            provider="piper",
            piper_executable=str(executable),
            piper_model=str(model),
        )
    ).speak("Investigation complete.")

    synthesis_command, synthesis_options = calls[0]
    assert synthesis_command == [
        str(executable),
        "--model",
        str(model),
        "--output_file",
        synthesis_command[-1],
    ]
    assert synthesis_options["input"] == "Investigation complete."
    assert synthesis_options["timeout"] == 60.0
    assert calls[1][1]["timeout"] == 120.0
    assert not Path(synthesis_command[-1]).exists()


def test_piper_tts_reports_a_synthesis_timeout(monkeypatch, tmp_path):
    executable = tmp_path / "piper.exe"
    model = tmp_path / "en_US-lessac-medium.onnx"
    executable.write_bytes(b"")
    model.write_bytes(b"")

    def fake_run(command, **kwargs):
        raise subprocess.TimeoutExpired(command, kwargs["timeout"])

    monkeypatch.setattr(
        "ado_voice_copilot.voice.tts.subprocess.run",
        fake_run,
    )

    with pytest.raises(RuntimeError, match="timed out after 2 seconds"):
        PiperTextToSpeech(
            TTSConfig(
                provider="piper",
                piper_executable=str(executable),
                piper_model=str(model),
                synthesis_timeout_seconds=2,
            )
        ).speak("Investigation complete.")


def test_portal_launcher_matches_ado_as_a_complete_wake_phrase():
    launcher = PortalLauncher(AppConfig())

    assert launcher._contains_wake_phrase("Wake up ADO")
    assert launcher._contains_wake_phrase("Please wake up ADO")
    assert launcher._contains_wake_phrase("Way up ADO")
    assert launcher._contains_wake_phrase("Wake app ADO")
    assert launcher._contains_wake_phrase("Hey ADO")
    assert not launcher._contains_wake_phrase("ado, open the portal")
    assert not launcher._contains_wake_phrase("shadow analysis")


def test_portal_launcher_overrides_headless_config_to_open_browser():
    dashboard = Path("dashboard.py")

    assert _dashboard_command(dashboard) == [
        sys.executable,
        "-m",
        "streamlit",
        "run",
        str(dashboard),
        "--server.headless=false",
    ]


def test_clap_detector_accepts_a_short_loud_transient(tmp_path):
    sample_rate = 16_000
    samples = np.zeros(sample_rate, dtype=np.int16)
    samples[4_000:4_080] = 30_000
    audio_path = tmp_path / "clap.wav"
    with wave.open(str(audio_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(samples.tobytes())

    detector = ClapDetector(PortalLaunchConfig())

    assert detector.is_clap(audio_path)


def test_clap_detector_rejects_sustained_loud_audio(tmp_path):
    sample_rate = 16_000
    samples = np.zeros(sample_rate, dtype=np.int16)
    samples[2_000:10_000] = 30_000
    audio_path = tmp_path / "speech.wav"
    with wave.open(str(audio_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(samples.tobytes())

    detector = ClapDetector(PortalLaunchConfig())

    assert not detector.is_clap(audio_path)


def test_sound_activity_detector_accepts_sustained_audio(tmp_path):
    sample_rate = 16_000
    samples = np.zeros(sample_rate, dtype=np.int16)
    samples[2_000:10_000] = 3_000
    audio_path = tmp_path / "speech.wav"
    with wave.open(str(audio_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(samples.tobytes())

    detector = SoundActivityDetector(PortalLaunchConfig())

    assert detector.has_activity(audio_path)


def test_sound_activity_detector_rejects_silence(tmp_path):
    sample_rate = 16_000
    samples = np.zeros(sample_rate, dtype=np.int16)
    audio_path = tmp_path / "silence.wav"
    with wave.open(str(audio_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(samples.tobytes())

    detector = SoundActivityDetector(PortalLaunchConfig())

    assert not detector.has_activity(audio_path)


def test_portal_launcher_activates_on_sound_without_transcription(tmp_path):
    sample_rate = 16_000
    samples = np.zeros(sample_rate, dtype=np.int16)
    samples[2_000:10_000] = 3_000
    source = tmp_path / "speech.wav"
    with wave.open(str(source), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(samples.tobytes())

    class FakeRecorder:
        def record_until_silence(self, output_path):
            Path(output_path).parent.mkdir(parents=True, exist_ok=True)
            Path(output_path).write_bytes(source.read_bytes())

    class UnexpectedTranscriber:
        def transcribe(self, audio_path):
            raise AssertionError(f"Unexpected transcription: {audio_path}")

    launcher = PortalLauncher(
        AppConfig(),
        workspace=tmp_path / "launch",
        recorder=FakeRecorder(),
        transcriber=UnexpectedTranscriber(),
    )

    assert launcher.wait_for_trigger().kind == "sound"
