from __future__ import annotations

from ado_voice_copilot.dashboard_theme import (
    ANALYSIS_DECK_HTML,
    THEME_CSS,
    install_dashboard_theme,
)


class MarkdownRecorder:
    def __init__(self) -> None:
        self.calls: list[tuple[str, bool]] = []

    def markdown(self, body: str, *, unsafe_allow_html: bool = False) -> None:
        self.calls.append((body, unsafe_allow_html))


def test_dashboard_theme_keeps_logo_and_repositions_reactor() -> None:
    assert ".hero h1" in THEME_CSS
    assert ".core-stage" in THEME_CSS
    assert ".core-orbit" in THEME_CSS
    assert ".assembly-card b" in THEME_CSS
    assert "right-middle" in THEME_CSS


def test_analysis_deck_contains_expected_specialists() -> None:
    assert "Sort + analysis array" in ANALYSIS_DECK_HTML
    assert "Log Analysis" in ANALYSIS_DECK_HTML
    assert "Azure DevOps" in ANALYSIS_DECK_HTML
    assert "Root Cause" in ANALYSIS_DECK_HTML
    assert "Kusto Query" in ANALYSIS_DECK_HTML


def test_install_dashboard_theme_injects_css_and_deck() -> None:
    recorder = MarkdownRecorder()
    original_markdown = recorder.markdown
    restore = install_dashboard_theme(recorder)

    recorder.markdown(
        "<style>.stApp {} .hero { color:red; }</style>",
        unsafe_allow_html=True,
    )
    recorder.markdown(
        '<div class="hero"><h1>ASK LOGZI</h1></div>',
        unsafe_allow_html=True,
    )
    restore()

    assert THEME_CSS in recorder.calls[0][0]
    assert ANALYSIS_DECK_HTML in recorder.calls[1][0]
    assert recorder.markdown == original_markdown
