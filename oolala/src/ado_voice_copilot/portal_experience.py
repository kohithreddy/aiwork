from __future__ import annotations

import re


INTRODUCTION = (
    "I am Logzi, your private Azure DevOps investigation copilot. "
    "I can analyze local logs, correlate Azure DevOps failures, develop "
    "evidence-backed root cause hypotheses, generate Kusto queries, validate "
    "evidence, and prepare customer-ready updates."
)

ASSEMBLY_PROMPT = "Assembling all agents."

READY_PROMPT = "All agents are assembled. What would you like to investigate?"

PATH_SELECTION_PROMPT = (
    "Of course. Select the local evidence file or folder in the Windows "
    "dialog, then click Open or OK."
)

AGENT_ASSEMBLY = (
    ("Log Analysis", "Log Analysis"),
    ("Azure DevOps", "Azure DevOps"),
    ("Root Cause Analysis", "Root Cause Analysis"),
    ("Kusto Query", "Kusto Query"),
    ("Evidence Validation", "Evidence Validation"),
    ("Customer Response", "Customer Response"),
)


def assembly_announcement(label: str) -> str:
    agent_labels = {name for name, _ in AGENT_ASSEMBLY}
    if label in agent_labels:
        return f"{label} agent assembled."
    return label


def is_activation_phrase(command: str) -> bool:
    return re.search(
        r"\b(let(?:'|’)s\s+activate|activate|assemble(?:\s+the)?\s+agents?)\b",
        command,
        flags=re.IGNORECASE,
    ) is not None


def requests_path_selection(command: str) -> bool:
    normalized = command.casefold()
    path_terms = ("path", "folder", "file", "logs", "evidence")
    action_terms = (
        "choose",
        "select",
        "browse",
        "pick",
        "review",
        "open",
        "yes",
    )
    return any(term in normalized for term in path_terms) and any(
        term in normalized for term in action_terms
    )
