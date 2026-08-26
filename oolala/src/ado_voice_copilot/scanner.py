from __future__ import annotations

import os
from pathlib import Path

from .config import ScannerConfig
from .domain import (
    FileDocument,
    ScanResult,
    Sensitivity,
    SkippedFile,
)


class FileScanner:
    def __init__(self, config: ScannerConfig) -> None:
        self.config = config
        self._extensions = {
            extension.lower()
            if extension.startswith(".")
            else f".{extension.lower()}"
            for extension in config.allowed_extensions
        }
        self._excluded = {item.casefold() for item in config.excluded_folders}

    def scan(self, root: str | Path) -> ScanResult:
        root_path = Path(root).expanduser().resolve()
        if not root_path.exists():
            raise FileNotFoundError(f"Scan path not found: {root_path}")
        result = ScanResult(root=str(root_path))
        candidates = [root_path] if root_path.is_file() else self._walk(root_path)
        for path in candidates:
            if len(result.documents) >= self.config.max_files:
                result.skipped.append(
                    SkippedFile(
                        path=str(path),
                        reason=f"Maximum file count {self.config.max_files} reached",
                    )
                )
                break
            self._append_file(root_path, path, result)
        return result

    def _walk(self, root: Path):
        for current, directories, files in os.walk(
            root, followlinks=self.config.follow_symlinks
        ):
            directories[:] = sorted(
                directory
                for directory in directories
                if directory.casefold() not in self._excluded
                and (
                    self.config.follow_symlinks
                    or not (Path(current) / directory).is_symlink()
                )
            )
            for filename in sorted(files):
                path = Path(current) / filename
                if not self.config.follow_symlinks and path.is_symlink():
                    continue
                if path.suffix.lower() in self._extensions:
                    yield path

    def _append_file(
        self, root: Path, path: Path, result: ScanResult
    ) -> None:
        if path.suffix.lower() not in self._extensions:
            result.skipped.append(
                SkippedFile(path=str(path), reason="Unsupported file type")
            )
            return
        try:
            size = path.stat().st_size
        except OSError as error:
            result.skipped.append(
                SkippedFile(path=str(path), reason=f"Cannot stat file: {error}")
            )
            return
        if size > self.config.max_file_size_bytes:
            result.skipped.append(
                SkippedFile(
                    path=str(path),
                    reason=(
                        f"File exceeds {self.config.max_file_size_bytes} byte limit"
                    ),
                )
            )
            return
        try:
            content = path.read_text(encoding="utf-8-sig", errors="replace")
        except OSError as error:
            result.skipped.append(
                SkippedFile(path=str(path), reason=f"Cannot read file: {error}")
            )
            return
        relative = path.name if root.is_file() else str(path.relative_to(root))
        sensitivity = (
            Sensitivity.SENSITIVE
            if path.suffix.lower() == ".log"
            else Sensitivity.POTENTIALLY_SENSITIVE
        )
        result.documents.append(
            FileDocument(
                path=str(path),
                relative_path=relative,
                extension=path.suffix.lower(),
                size_bytes=size,
                content=content,
                sensitivity=sensitivity,
            )
        )
        result.total_bytes += size
