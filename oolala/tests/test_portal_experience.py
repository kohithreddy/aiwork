from ado_voice_copilot.portal_experience import (
    AGENT_ASSEMBLY,
    ASSEMBLY_PROMPT,
    INTRODUCTION,
    PATH_SELECTION_PROMPT,
    READY_PROMPT,
    assembly_announcement,
    is_activation_phrase,
    requests_path_selection,
)


def test_portal_copy_uses_logzi_and_advances_to_the_user_request():
    assert INTRODUCTION.startswith("I am Logzi,")
    assert "Oolala" not in INTRODUCTION
    assert ASSEMBLY_PROMPT == "Assembling all agents."
    assert READY_PROMPT == (
        "All agents are assembled. What would you like to investigate?"
    )
    assert "click Open or OK" in PATH_SELECTION_PROMPT
    assert all(name == label for name, label in AGENT_ASSEMBLY)


def test_agent_assembly_uses_descriptive_speech_without_changing_gui_labels():
    for gui_label, callout in AGENT_ASSEMBLY:
        assert callout == gui_label
        assert assembly_announcement(callout) == (
            f"{gui_label} agent assembled."
        )

    assert assembly_announcement(READY_PROMPT) == READY_PROMPT


def test_activation_phrase_accepts_spoken_variants():
    assert is_activation_phrase("Let's activate")
    assert is_activation_phrase("activate")
    assert is_activation_phrase("assemble the agents")
    assert not is_activation_phrase("analyze these logs")


def test_path_selection_request_accepts_conversational_variants():
    assert requests_path_selection("Yes, let me choose a path")
    assert requests_path_selection("Browse for the log folder")
    assert requests_path_selection("Let's open file path")
    assert requests_path_selection("I want to review logs")
    assert not requests_path_selection("What caused this failure?")
