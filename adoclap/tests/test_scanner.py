from __future__ import annotations

from pathlib import Path

import pytest

from app.config.settings import Settings
from app.core.scanner import WorkspaceScanner
from app.core.security import SecurityError
from app.models.schemas import ScanRequest


def test_scanner_recurses_filters_and_numbers_lines(
    settings: Settings,
    tmp_path: Path,
) -> None:
    (tmp_path / "nested").mkdir()
    (tmp_path / "nested" / "service.log").write_text(
        "started\nTimeoutException: request timed out\n",
        encoding="utf-8",
    )
    (tmp_path / "nested" / "ignored.bin").write_bytes(b"\x00\x01")
    (tmp_path / "excluded").mkdir()
    (tmp_path / "excluded" / "secret.log").write_text("should not scan", encoding="utf-8")

    result = WorkspaceScanner(settings).scan(
        ScanRequest(path=".", exclusions=["excluded"])
    )

    assert [item.path for item in result.files] == ["nested/service.log"]
    assert result.files[0].line_count == 2
    assert result.files[0].lines[1].startswith("TimeoutException")
    assert result.total_bytes > 0


def test_scanner_enforces_file_limit(settings: Settings, tmp_path: Path) -> None:
    for index in range(3):
        (tmp_path / f"{index}.txt").write_text("evidence", encoding="utf-8")

    result = WorkspaceScanner(settings).scan(ScanRequest(max_files=1))

    assert len(result.files) == 1
    assert result.truncated is True
    assert any("file-count limit" in item for item in result.skipped)


def test_scanner_rejects_path_outside_workspace(
    settings: Settings,
    tmp_path: Path,
) -> None:
    with pytest.raises(SecurityError, match="outside"):
        WorkspaceScanner(settings).scan(ScanRequest(path=str(tmp_path.parent)))

