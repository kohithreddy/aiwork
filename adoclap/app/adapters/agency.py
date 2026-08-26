from __future__ import annotations

import json
from pathlib import Path
import re
import shutil
import subprocess
from typing import Any

from app.config.settings import Settings
from app.models.schemas import (
    AgencyInvocationRequest,
    AgencyInvocationResult,
    AgencyStatus,
)


class AgencyCliAdapter:
    """Discovers and invokes an installed Agency CLI without assuming its commands."""

    _command_pattern = re.compile(
        r"^\s{0,8}([a-z][a-z0-9_-]{1,63})(?:\s{2,}|\s+-\s+).+$",
        re.IGNORECASE,
    )

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._status: AgencyStatus | None = None

    def detect(self, *, refresh: bool = False) -> AgencyStatus:
        if self._status is not None and not refresh:
            return self._status
        executable = self._find_executable()
        if executable is None:
            self._status = AgencyStatus(
                available=False,
                diagnostic="Agency CLI executable was not found on PATH.",
            )
            return self._status

        version = self._probe(executable, ["--version"])
        help_result = self._probe(executable, ["--help"])
        commands = self._discover_commands(help_result or "")
        diagnostic = None
        if help_result is None:
            diagnostic = "Executable found, but safe help probing failed."
        elif not commands:
            diagnostic = "Executable found; no subcommands were discovered from help output."
        self._status = AgencyStatus(
            available=True,
            executable=executable,
            version=self._first_line(version),
            commands=commands,
            diagnostic=diagnostic,
        )
        return self._status

    def invoke(self, request: AgencyInvocationRequest) -> AgencyInvocationResult:
        status = self.detect()
        if not status.available or not status.executable:
            raise RuntimeError(status.diagnostic or "Agency CLI is unavailable")
        command = request.command.lower()
        discovered = {item.lower() for item in status.commands}
        if command not in discovered:
            raise PermissionError(
                "Command is not in the allowlist discovered from Agency CLI help output"
            )
        argv = [status.executable, command, *request.arguments]
        timeout = request.timeout_seconds or self.settings.agency_timeout_seconds
        try:
            completed = subprocess.run(
                argv,
                shell=False,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout,
                check=False,
                cwd=self.settings.resolved_workspace(),
            )
        except subprocess.TimeoutExpired as exc:
            return AgencyInvocationResult(
                command=argv,
                return_code=-1,
                stdout=self._limit(exc.stdout or ""),
                stderr=self._limit(exc.stderr or ""),
                timed_out=True,
            )
        stdout = self._limit(completed.stdout)
        stderr = self._limit(completed.stderr)
        return AgencyInvocationResult(
            command=argv,
            return_code=completed.returncode,
            stdout=stdout,
            stderr=stderr,
            parsed_json=self._parse_json(stdout),
        )

    def _find_executable(self) -> str | None:
        candidates = (
            (self.settings.agency_executable,)
            if self.settings.agency_executable
            else self.settings.agency_candidates
        )
        for candidate in candidates:
            if not candidate:
                continue
            direct = Path(candidate)
            if direct.is_file():
                return str(direct.resolve())
            resolved = shutil.which(candidate)
            if resolved:
                return str(Path(resolved).resolve())
        return None

    def _probe(self, executable: str, arguments: list[str]) -> str | None:
        try:
            completed = subprocess.run(
                [executable, *arguments],
                shell=False,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=min(self.settings.agency_timeout_seconds, 10),
                check=False,
                cwd=self.settings.resolved_workspace(),
            )
        except (OSError, subprocess.TimeoutExpired):
            return None
        output = completed.stdout or completed.stderr
        return self._limit(output) if output else None

    def _discover_commands(self, help_output: str) -> list[str]:
        commands: set[str] = set()
        in_command_section = False
        for line in help_output.splitlines():
            normalized = line.strip().lower().rstrip(":")
            if normalized in {"commands", "available commands", "subcommands"}:
                in_command_section = True
                continue
            if in_command_section and normalized in {"options", "flags", "global options"}:
                in_command_section = False
            if not in_command_section:
                continue
            match = self._command_pattern.match(line)
            if match and match.group(1).lower() not in {"help", "version"}:
                commands.add(match.group(1).lower())
        return sorted(commands)

    def _limit(self, value: str) -> str:
        encoded = value.encode("utf-8", errors="replace")
        limit = self.settings.agency_output_limit_bytes
        if len(encoded) <= limit:
            return value
        return encoded[:limit].decode("utf-8", errors="ignore") + "\n[output truncated]"

    @staticmethod
    def _first_line(value: str | None) -> str | None:
        return value.splitlines()[0].strip() if value else None

    @staticmethod
    def _parse_json(value: str) -> Any | None:
        if not value.strip():
            return None
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            for line in reversed(value.splitlines()):
                try:
                    return json.loads(line)
                except json.JSONDecodeError:
                    continue
        return None

