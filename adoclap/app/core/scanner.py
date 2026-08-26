from __future__ import annotations

import os
from pathlib import Path

from app.config.settings import Settings
from app.core.security import resolve_within_workspace, safe_relative_path
from app.models.schemas import ScanRequest, ScanResult, ScannedFile


class WorkspaceScanner:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def scan(self, request: ScanRequest) -> ScanResult:
        workspace = self.settings.resolved_workspace()
        root = resolve_within_workspace(workspace, request.path)
        max_files = request.max_files or self.settings.scan_max_files
        max_file_bytes = request.max_file_bytes or self.settings.scan_max_file_bytes
        exclusions = set(self.settings.scan_exclusions) | set(request.exclusions)
        extensions = set(self.settings.scan_extensions)

        files: list[ScannedFile] = []
        skipped: list[str] = []
        total_bytes = 0
        truncated = False

        for current_root, directory_names, file_names in os.walk(root):
            directory_names[:] = sorted(
                name
                for name in directory_names
                if name not in exclusions and not name.startswith(".")
            )
            for file_name in sorted(file_names):
                path = Path(current_root) / file_name
                relative = safe_relative_path(workspace, path)
                if path.suffix.lower() not in extensions:
                    continue
                if any(part in exclusions for part in path.relative_to(root).parts):
                    skipped.append(f"{relative}: excluded")
                    continue
                if len(files) >= max_files:
                    truncated = True
                    skipped.append(f"{relative}: file-count limit reached")
                    continue
                try:
                    if path.is_symlink():
                        resolved = path.resolve()
                        resolved.relative_to(root.resolve())
                    size = path.stat().st_size
                except (OSError, ValueError):
                    skipped.append(f"{relative}: inaccessible or unsafe link")
                    continue
                if size > max_file_bytes:
                    skipped.append(f"{relative}: exceeds per-file size limit")
                    continue
                if total_bytes + size > self.settings.scan_max_total_bytes:
                    truncated = True
                    skipped.append(f"{relative}: total-size limit reached")
                    continue
                try:
                    text = path.read_text(encoding="utf-8", errors="replace")
                except OSError:
                    skipped.append(f"{relative}: unreadable")
                    continue

                lines = text.splitlines()
                files.append(
                    ScannedFile(
                        path=relative,
                        size_bytes=size,
                        line_count=len(lines),
                        lines=lines,
                    )
                )
                total_bytes += size

        return ScanResult(
            root=safe_relative_path(workspace, root) if root != workspace else ".",
            files=files,
            skipped=skipped,
            truncated=truncated,
            total_bytes=total_bytes,
        )

