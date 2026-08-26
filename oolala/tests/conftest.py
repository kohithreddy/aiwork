from __future__ import annotations

import shutil
import uuid
from pathlib import Path

import pytest


@pytest.fixture
def workspace():
    root = Path("tests") / ".runtime" / uuid.uuid4().hex
    root.mkdir(parents=True)
    try:
        yield root
    finally:
        shutil.rmtree(root, ignore_errors=True)
        parent = root.parent
        if parent.is_dir() and not any(parent.iterdir()):
            parent.rmdir()
