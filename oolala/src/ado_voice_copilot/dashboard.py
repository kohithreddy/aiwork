from __future__ import annotations

import marshal
import queue
import sys
import threading
import time
import types
from pathlib import Path
from typing import Any

import streamlit as st

from ado_voice_copilot import portal_experience as _portal_experience
from ado_voice_copilot.dashboard_theme import install_dashboard_theme
from ado_voice_copilot.portal_experience import PATH_SELECTION_PROMPT
from streamlit.delta_generator import DeltaGenerator


_BYTECODE_VERSION = (3, 14)
_BYTECODE_PATH = Path(__file__).with_name(
    "original_dashboard.cpython-314.pyc"
)

if sys.version_info[:2] != _BYTECODE_VERSION:
    raise RuntimeError(
        "The recovered original Streamlit dashboard requires Python 3.14."
    )
if not _BYTECODE_PATH.is_file():
    raise FileNotFoundError(
        f"Original Streamlit dashboard artifact not found: {_BYTECODE_PATH}"
    )

with _BYTECODE_PATH.open("rb") as bytecode_file:
    bytecode_file.read(16)
    dashboard_code = marshal.load(bytecode_file)


def _replace_code(
    code: types.CodeType,
    replacements: dict[str, types.CodeType],
) -> types.CodeType:
    constants = tuple(
        _replace_code(value, replacements)
        if isinstance(value, types.CodeType)
        else value
        for value in code.co_consts
    )
    replacement = replacements.get(code.co_name)
    if replacement is not None:
        return replacement
    if code.co_name == "render_awakened_core":
        constants = tuple(
            0.0 if value == 0.025 else value for value in constants
        )
    if code.co_name == "<module>":
        constants = tuple(
            PATH_SELECTION_PROMPT
            if value
            == (
                "Of course. Choose a folder containing the logs or select "
                "one supported evidence file below."
            )
            else 0.0
            if value == 0.35
            else value
            for value in constants
        )
    return code.replace(co_consts=constants)


def _patched_update_mission(phase: str, detail: str, percent: int) -> None:
    st.session_state.mission_events.append(
        {"phase": phase, "detail": detail, "percent": percent}
    )
    render_initialization(
        mission_display,
        phase.upper(),
        _PHASE_IDENTITIES.get(phase, "System online"),
        percent,
        agents=st.session_state.mission_agents,
        evidence_path=Path(st.session_state.mission_scan_path),
    )
    if phase in {"Agent dispatch", "Analysis pending", "Mission review"}:
        _announce_progress(detail)


def _patched_speak_portal_line(
    text: str,
    wait: bool = False,
    start_after: float = 0.0,
) -> None:
    spoken_text = _portal_experience.assembly_announcement(text)

    def speak() -> None:
        if start_after > 0:
            time.sleep(start_after)
        _speak_now(spoken_text)

    if wait:
        speak()
        return
    threading.Thread(target=speak, daemon=True).start()


dashboard_code = _replace_code(
    dashboard_code,
    {
        "speak_portal_line": _patched_speak_portal_line.__code__,
        "update_mission": _patched_update_mission.__code__,
    },
)

_set_page_config = st.set_page_config
_speech_queue: queue.Queue[str] = queue.Queue()


def _speak_now(text: str) -> None:
    from ado_voice_copilot.config import load_config
    from ado_voice_copilot.voice.tts import build_tts

    config_path = Path("config.yaml")
    config = load_config(config_path if config_path.is_file() else None)
    if not config.tts.enabled:
        return
    try:
        build_tts(config.tts).speak(text)
    except (RuntimeError, PermissionError):
        return


def _speech_worker() -> None:
    while True:
        text = _speech_queue.get()
        try:
            _speak_now(text)
        finally:
            _speech_queue.task_done()


threading.Thread(target=_speech_worker, daemon=True).start()


def _announce_progress(text: str) -> None:
    _speech_queue.put(text)


def _last_conversation_message(role: str) -> str:
    for message in reversed(st.session_state.get("conversation", [])):
        if message.get("role") == role:
            return str(message.get("content", ""))
    return ""


def _should_auto_listen() -> bool:
    if st.session_state.get("portal_stage") != "ready":
        return False
    last_message = _last_conversation_message("assistant")
    eligible = (
        last_message.startswith("All agents are assembled.")
        or last_message.startswith("Evidence context set to")
    )
    if not eligible:
        return False
    token = (len(st.session_state.get("conversation", [])), last_message)
    if st.session_state.get("portal_auto_listen_token") == token:
        return False
    st.session_state.portal_auto_listen_token = token
    return True


def _requested_picker_label() -> str:
    request = _last_conversation_message("user").casefold()
    if "file" in request and "folder" not in request:
        return "Choose evidence file"
    return "Choose evidence folder"


def _configure_page(*args: object, **kwargs: object) -> None:
    _set_page_config(*args, **kwargs)
    st.session_state.setdefault("mission_scan_path", "")
    st.session_state.setdefault("mission_instruction", "")
    st.set_page_config = _set_page_config


st.set_page_config = _configure_page
restore_dashboard_theme = install_dashboard_theme(st)

_original_path_request = _portal_experience.requests_path_selection
_original_button = DeltaGenerator.button


def _dashboard_path_request(command: str) -> bool:
    matched = _original_path_request(command)
    if matched:
        _speak_now(PATH_SELECTION_PROMPT)
    return matched


def _automatic_button(
    self: DeltaGenerator,
    label: str,
    *args: Any,
    **kwargs: Any,
) -> bool:
    clicked = _original_button(self, label, *args, **kwargs)
    if clicked:
        return True
    if label == "Speak" and _should_auto_listen():
        return True
    if (
        st.session_state.get("path_choice_requested")
        and label == _requested_picker_label()
    ):
        callback = kwargs.get("on_click")
        if callback is not None:
            callback()
        return False
    return False


_portal_experience.requests_path_selection = _dashboard_path_request
DeltaGenerator.button = _automatic_button
try:
    exec(dashboard_code, globals(), globals())
finally:
    DeltaGenerator.button = _original_button
    _portal_experience.requests_path_selection = _original_path_request
    restore_dashboard_theme()
