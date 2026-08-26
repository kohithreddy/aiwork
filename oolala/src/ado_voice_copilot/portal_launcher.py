from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import uuid
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np

from .config import AppConfig, PortalLaunchConfig, load_config
from .voice import (
    MicrophoneRecorder,
    MicrophoneUnavailable,
    WhisperCppAdapter,
    WhisperCppError,
)


@dataclass(frozen=True)
class PortalTrigger:
    kind: str
    transcript: str | None = None


class AudioDetectionError(RuntimeError):
    pass


class ClapDetectionError(AudioDetectionError):
    pass


def _read_amplitude(audio_path: str | Path) -> tuple[np.ndarray, int]:
    try:
        with wave.open(str(audio_path), "rb") as wav:
            sample_rate = wav.getframerate()
            channels = wav.getnchannels()
            sample_width = wav.getsampwidth()
            frames = wav.readframes(wav.getnframes())
    except (OSError, wave.Error) as error:
        raise AudioDetectionError(
            f"Unable to inspect microphone audio: {error}"
        ) from error

    if sample_width != 2 or sample_rate <= 0 or not frames:
        return np.array([], dtype=np.float32), sample_rate
    samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32)
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    return np.abs(samples / 32768.0), sample_rate


class SoundActivityDetector:
    def __init__(self, config: PortalLaunchConfig) -> None:
        self.config = config

    def has_activity(self, audio_path: str | Path) -> bool:
        amplitude, _ = _read_amplitude(audio_path)
        return bool(
            amplitude.size
            and np.any(amplitude >= self.config.sound_active_threshold)
        )


class ClapDetector:
    def __init__(self, config: PortalLaunchConfig) -> None:
        self.config = config

    def is_clap(self, audio_path: str | Path) -> bool:
        try:
            amplitude, sample_rate = _read_amplitude(audio_path)
        except AudioDetectionError as error:
            raise ClapDetectionError(
                str(error)
            ) from error

        if not amplitude.size:
            return False
        peak = float(np.max(amplitude))
        active_samples = int(
            np.count_nonzero(amplitude >= self.config.clap_active_threshold)
        )
        active_seconds = active_samples / sample_rate
        return (
            peak >= self.config.clap_peak_threshold
            and 0 < active_seconds <= self.config.clap_max_active_seconds
        )


class PortalLauncher:
    def __init__(
        self,
        config: AppConfig,
        *,
        workspace: str | Path = r".ado_voice_copilot\portal-launch",
        recorder: MicrophoneRecorder | None = None,
        transcriber: WhisperCppAdapter | None = None,
        clap_detector: ClapDetector | None = None,
        activity_detector: SoundActivityDetector | None = None,
    ) -> None:
        self.config = config
        listener_config = config.whisper.model_copy(
            update={
                "silence_timeout_seconds": (
                    config.portal_launch.silence_timeout_seconds
                ),
                "max_recording_seconds": (
                    config.portal_launch.max_recording_seconds
                ),
            }
        )
        self.workspace = Path(workspace)
        self.recorder = recorder or MicrophoneRecorder(listener_config)
        self.transcriber = transcriber or WhisperCppAdapter(listener_config)
        self.clap_detector = clap_detector or ClapDetector(config.portal_launch)
        self.activity_detector = activity_detector or SoundActivityDetector(
            config.portal_launch
        )

    def wait_for_trigger(
        self,
        error_callback: Callable[[Exception], None] | None = None,
        transcript_callback: Callable[[str], None] | None = None,
    ) -> PortalTrigger:
        while True:
            audio_path = self.workspace / f"portal-{uuid.uuid4().hex}.wav"
            try:
                self.recorder.record_until_silence(audio_path)
                if (
                    self.config.portal_launch.clap_enabled
                    and self.clap_detector.is_clap(audio_path)
                ):
                    return PortalTrigger(kind="clap")
                if (
                    self.config.portal_launch.activate_on_sound
                    and self.activity_detector.has_activity(audio_path)
                ):
                    return PortalTrigger(kind="sound")
                transcript = self.transcriber.transcribe(audio_path)
                if transcript_callback is not None:
                    transcript_callback(transcript)
                if self._contains_wake_phrase(transcript):
                    return PortalTrigger(kind="wake_phrase", transcript=transcript)
            except (
                AudioDetectionError,
                MicrophoneUnavailable,
                WhisperCppError,
            ) as error:
                if error_callback is None:
                    raise
                error_callback(error)
            finally:
                audio_path.unlink(missing_ok=True)

    def _contains_wake_phrase(self, transcript: str) -> bool:
        phrase = self.config.portal_launch.wake_phrase.strip()
        if not phrase:
            return False
        def normalize(value: str) -> str:
            return re.sub(
                r"[^a-z0-9]+",
                " ",
                value.casefold(),
            ).strip()

        normalized_phrase = normalize(phrase)
        aliases = {normalized_phrase}
        if normalized_phrase == "wake up ado":
            aliases.update(
                {
                    "way up ado",
                    "wake app ado",
                    "wakeup ado",
                    "hey ado",
                }
            )
        normalized_transcript = f" {normalize(transcript)} "
        return any(
            f" {alias} " in normalized_transcript
            for alias in aliases
            if alias
        )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Open the dashboard after a clap or local wake phrase."
    )
    parser.add_argument("--config", default="config.yaml")
    return parser


def _dashboard_command(dashboard: Path) -> list[str]:
    return [
        sys.executable,
        "-m",
        "streamlit",
        "run",
        str(dashboard),
        "--server.headless=false",
    ]


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    config = load_config(args.config)
    launcher = PortalLauncher(config)
    print(
        "Portal listener active. Make any sound or say "
        f'"{config.portal_launch.wake_phrase}" to activate the site.',
        flush=True,
    )
    trigger = launcher.wait_for_trigger(
        error_callback=lambda error: print(
            f"Listener error: {error}",
            flush=True,
        ),
        transcript_callback=lambda transcript: print(
            f'Heard: "{transcript}"',
            flush=True,
        ),
    )
    print(
        f"Portal trigger detected: {trigger.kind}. Opening dashboard.",
        flush=True,
    )
    dashboard = Path(__file__).with_name("dashboard.py")
    environment = os.environ.copy()
    environment["OOLALA_PORTAL_TRIGGER"] = trigger.kind
    if trigger.transcript:
        environment["OOLALA_WAKE_TRANSCRIPT"] = trigger.transcript
    result = subprocess.run(
        _dashboard_command(dashboard),
        check=False,
        env=environment,
    )
    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
