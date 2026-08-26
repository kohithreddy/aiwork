"""Adapters for optional local and Azure-backed capabilities."""

from app.adapters.agency import AgencyCliAdapter
from app.adapters.mcp import McpRegistry
from app.adapters.speech import AzureSpeechAdapter, SpeechAdapterError

__all__ = [
    "AgencyCliAdapter",
    "AzureSpeechAdapter",
    "McpRegistry",
    "SpeechAdapterError",
]

