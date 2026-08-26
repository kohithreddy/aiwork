from __future__ import annotations

from pathlib import Path


class SecurityError(ValueError):
    """Raised when a local operation violates a security boundary."""


def resolve_within_workspace(workspace: Path, requested: str | Path) -> Path:
    root = workspace.resolve()
    candidate = Path(requested)
    if not candidate.is_absolute():
        candidate = root / candidate
    candidate = candidate.resolve()
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise SecurityError("Requested path is outside the configured workspace") from exc
    if not candidate.exists():
        raise SecurityError("Requested path does not exist")
    if not candidate.is_dir():
        raise SecurityError("Requested scan path must be a directory")
    return candidate


def safe_relative_path(workspace: Path, path: Path) -> str:
    return path.resolve().relative_to(workspace.resolve()).as_posix()

