from __future__ import annotations

import argparse
import threading
from pathlib import Path

from .config import AppConfig, load_config
from .exporter import ReportExporter
from .orchestrator import CopilotOrchestrator
from .redaction import Redactor
from .voice import VoiceController, build_tts


def _load_runtime_config(path: str | None, enable_ollama: bool) -> AppConfig:
    selected = path
    if selected is None and Path("config.yaml").is_file():
        selected = "config.yaml"
    config = load_config(selected)
    if enable_ollama:
        config = config.model_copy(
            update={
                "ollama": config.ollama.model_copy(update={"enabled": True})
            }
        )
    return config


def _write_report(
    orchestrator: CopilotOrchestrator,
    exporter: ReportExporter,
    root: str,
    instruction: str,
    output: str,
    format_name: str,
    selected_agents: list[str] | None,
):
    report = orchestrator.analyze(root, instruction, selected_agents)
    target = exporter.write(report, output, format_name)
    print(f"Report written to {target.resolve()}")
    print(
        f"Scanned {report.scanned_files} file(s); "
        f"found {len(report.findings)} finding(s); "
        f"applied {report.redaction_count} redaction(s)."
    )
    return report


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="ado-voice-copilot",
        description="Local-first Azure DevOps support artifact analysis.",
    )
    parser.add_argument("path", nargs="?", default=".")
    parser.add_argument(
        "--request", default="Analyze these Azure DevOps support logs"
    )
    parser.add_argument("--config")
    parser.add_argument("--output", default=r"output\investigation.md")
    parser.add_argument(
        "--format", choices=("markdown", "json"), default="markdown"
    )
    parser.add_argument(
        "--agent",
        action="append",
        choices=(
            "Log Analysis",
            "Azure DevOps",
            "Root Cause Analysis",
            "Kusto Query",
        ),
        dest="agents",
    )
    parser.add_argument("--enable-ollama", action="store_true")
    parser.add_argument(
        "--voice", action="store_true", help="Capture one push-to-talk command."
    )
    parser.add_argument(
        "--continuous", action="store_true", help="Continuously listen for commands."
    )
    parser.add_argument(
        "--approve-transcript",
        action="store_true",
        help="Execute after printing the transcript without an interactive prompt.",
    )
    parser.add_argument("--speak", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    config = _load_runtime_config(args.config, args.enable_ollama)
    orchestrator = CopilotOrchestrator(config)
    exporter = ReportExporter()
    redactor = Redactor()

    def execute(instruction: str):
        report = _write_report(
            orchestrator,
            exporter,
            args.path,
            instruction,
            args.output,
            args.format,
            args.agents,
        )
        if config.tts.enabled and (args.speak or args.voice or args.continuous):
            try:
                build_tts(config.tts).speak(report.concise_summary())
            except (RuntimeError, PermissionError) as error:
                print(
                    "Speech output failed: "
                    f"{redactor.redact(str(error)).text}"
                )

    if not args.voice and not args.continuous:
        execute(args.request)
        return 0

    voice = VoiceController(config.whisper)

    def preview(command) -> None:
        print(f"\nTranscript preview: {command.raw_transcript}")
        if not command.accepted:
            print("Transcript was not accepted by the wake phrase policy.")

    def approve(command) -> bool:
        if args.approve_transcript:
            return True
        answer = input("Execute this command? [y/N] ").strip().lower()
        return answer in {"y", "yes"}

    if args.voice:
        command = voice.capture_once()
        preview(command)
        if command.accepted and approve(command):
            execute(command.command_text)
        return 0

    if not config.whisper.continuous_listening:
        print("Continuous listening is disabled in configuration.")
        return 2
    stop_event = threading.Event()
    print("Continuous listening active. Press Ctrl+C to stop.")
    try:
        voice.listen_continuously(
            preview_callback=preview,
            approval_callback=approve,
            execute_callback=execute,
            stop_event=stop_event,
            error_callback=lambda error: print(
                f"Voice error: {redactor.redact(str(error)).text}"
            ),
        )
    except KeyboardInterrupt:
        stop_event.set()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
