from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

from ..domain import FileDocument, Finding, KustoQuery


@dataclass
class AgentContext:
    instruction: str
    documents: list[FileDocument]
    findings: list[Finding] = field(default_factory=list)
    kusto_queries: list[KustoQuery] = field(default_factory=list)
    customer_response: str = ""
    lqr_draft: str = ""
    engineering_notes: str = ""


class AnalysisAgent(Protocol):
    name: str

    def run(self, context: AgentContext) -> None:
        ...
