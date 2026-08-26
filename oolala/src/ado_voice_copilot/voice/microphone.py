from __future__ import annotations

import queue
import time
import wave
from pathlib import Path

from ..config import WhisperConfig


class MicrophoneUnavailable(RuntimeError):
    pass


class MicrophoneRecorder:
    """Records mono PCM and applies an optional adaptive noise gate."""

    def __init__(self, config: WhisperConfig) -> None:
        self.config = config

    def record_until_silence(self, output_path: str | Path) -> Path:
        try:
            import numpy as np
            import sounddevice as sd
        except ImportError as error:
            raise MicrophoneUnavailable(
                "Microphone support requires numpy and sounddevice."
            ) from error

        chunks: queue.Queue[object] = queue.Queue()

        def callback(indata, frames, time_info, status) -> None:
            del frames, time_info
            if status:
                # PortAudio status is intentionally not printed because logs may be sensitive.
                pass
            chunks.put(indata.copy())

        block_size = 1024
        started = time.monotonic()
        last_speech = started
        heard_speech = False
        ambient: list[float] = []
        captured = []
        threshold = self.config.noise_gate_threshold
        try:
            with sd.InputStream(
                samplerate=self.config.sample_rate,
                channels=1,
                dtype="float32",
                blocksize=block_size,
                callback=callback,
            ):
                while (
                    time.monotonic() - started
                    < self.config.max_recording_seconds
                ):
                    try:
                        chunk = chunks.get(timeout=1.0)
                    except queue.Empty:
                        continue
                    rms = float(np.sqrt(np.mean(np.square(chunk))))
                    elapsed = time.monotonic() - started
                    if (
                        self.config.noise_suppression
                        and elapsed <= 0.5
                        and rms > 0
                    ):
                        ambient.append(rms)
                        threshold = max(
                            self.config.noise_gate_threshold,
                            float(np.median(ambient)) * 2.5,
                        )
                    if rms >= threshold:
                        heard_speech = True
                        last_speech = time.monotonic()
                    if self.config.noise_suppression:
                        chunk = np.where(
                            np.abs(chunk) < threshold * 0.45, 0.0, chunk
                        )
                    captured.append(chunk)
                    if (
                        heard_speech
                        and time.monotonic() - last_speech
                        >= self.config.silence_timeout_seconds
                    ):
                        break
        except Exception as error:
            raise MicrophoneUnavailable(
                f"Unable to record from the default microphone: {error}"
            ) from error

        if not captured:
            raise MicrophoneUnavailable("No microphone audio was captured.")
        audio = np.concatenate(captured, axis=0)
        pcm = np.clip(audio * 32767, -32768, 32767).astype(np.int16)
        target = Path(output_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(target), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(self.config.sample_rate)
            wav.writeframes(pcm.tobytes())
        return target
