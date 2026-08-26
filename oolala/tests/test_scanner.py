from __future__ import annotations

from ado_voice_copilot.config import ScannerConfig
from ado_voice_copilot.domain import Sensitivity
from ado_voice_copilot.scanner import FileScanner


def test_scanner_honors_exclusions_extensions_and_size(workspace):
    (workspace / "keep.log").write_text("ERROR sample", encoding="utf-8")
    (workspace / "keep.json").write_text('{"ok": true}', encoding="utf-8")
    (workspace / "ignore.bin").write_bytes(b"binary")
    (workspace / "large.txt").write_text("x" * 40, encoding="utf-8")
    excluded = workspace / "private-cache"
    excluded.mkdir()
    (excluded / "hidden.log").write_text("ERROR hidden", encoding="utf-8")

    scanner = FileScanner(
        ScannerConfig(
            max_files=10,
            max_file_size_bytes=20,
            excluded_folders={"private-cache"},
        )
    )
    result = scanner.scan(workspace)

    assert {item.relative_path for item in result.documents} == {
        "keep.log",
        "keep.json",
    }
    assert next(
        item for item in result.documents if item.extension == ".log"
    ).sensitivity is Sensitivity.SENSITIVE
    assert any("exceeds" in item.reason for item in result.skipped)
    assert all("hidden.log" not in item.path for item in result.documents)


def test_scanner_honors_maximum_file_count(workspace):
    for name in ("a.log", "b.log", "c.log"):
        (workspace / name).write_text("line", encoding="utf-8")

    result = FileScanner(ScannerConfig(max_files=2)).scan(workspace)

    assert len(result.documents) == 2
    assert any("Maximum file count 2" in item.reason for item in result.skipped)


def test_scanner_accepts_a_single_evidence_file(workspace):
    evidence_file = workspace / "selected.log"
    evidence_file.write_text("##[error] selected evidence", encoding="utf-8")
    (workspace / "not-selected.log").write_text(
        "##[error] unrelated evidence",
        encoding="utf-8",
    )

    result = FileScanner(ScannerConfig()).scan(evidence_file)

    assert result.root == str(evidence_file.resolve())
    assert [item.relative_path for item in result.documents] == ["selected.log"]
