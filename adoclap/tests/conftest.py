from __future__ import annotations

from pathlib import Path

import pytest

from app.config.settings import Settings


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        workspace_root=tmp_path,
        runtime_directory=tmp_path / ".runtime",
        scan_max_files=20,
        scan_max_file_bytes=100_000,
        scan_max_total_bytes=500_000,
    )

