"""ADO Voice Copilot: local-first support investigation assistance."""

from .config import AppConfig, load_config
from .domain import AnalysisReport, Finding, Severity
from .orchestrator import CopilotOrchestrator

__all__ = [
    "AnalysisReport",
    "AppConfig",
    "CopilotOrchestrator",
    "Finding",
    "Severity",
    "load_config",
]

__version__ = "0.1.0"
