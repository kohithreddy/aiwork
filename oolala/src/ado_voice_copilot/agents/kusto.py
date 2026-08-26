from __future__ import annotations

from ..domain import KustoQuery, KustoQueryLevel
from .base import AgentContext


class KustoQueryAgent:
    name = "Kusto Query"

    def run(self, context: AgentContext) -> None:
        context.kusto_queries = [
            KustoQuery(
                level=KustoQueryLevel.VALIDATION,
                explanation=(
                    "Confirms whether errors increased in the last 24 hours. "
                    "Replace SupportTelemetry and column names with the target schema."
                ),
                query=(
                    "let startTime = ago(24h);\n"
                    "SupportTelemetry\n"
                    "| where TimeGenerated >= startTime\n"
                    "| where SeverityLevel >= 3 or Message has_any "
                    "(\"error\", \"failed\", \"exception\")\n"
                    "| summarize ErrorCount=count() by bin(TimeGenerated, 15m)\n"
                    "| order by TimeGenerated asc"
                ),
            ),
            KustoQuery(
                level=KustoQueryLevel.INVESTIGATION,
                explanation=(
                    "Groups failure signatures and affected components to identify "
                    "the dominant pattern before drilling into individual events."
                ),
                query=(
                    "let startTime = ago(24h);\n"
                    "SupportTelemetry\n"
                    "| where TimeGenerated >= startTime\n"
                    "| where SeverityLevel >= 3 or Message has_any "
                    "(\"error\", \"failed\", \"timeout\", \"throttle\")\n"
                    "| extend Signature=substring(Message, 0, 180)\n"
                    "| summarize Events=count(), FirstSeen=min(TimeGenerated), "
                    "LastSeen=max(TimeGenerated) by Component, Signature\n"
                    "| top 25 by Events desc"
                ),
            ),
            KustoQuery(
                level=KustoQueryLevel.DEEP_DIVE,
                explanation=(
                    "Builds a time-ordered event chain for a selected operation. "
                    "Set operationId only after copying a redacted, approved identifier."
                ),
                query=(
                    "let startTime = ago(24h);\n"
                    "let operationId = \"<APPROVED_OPERATION_ID>\";\n"
                    "SupportTelemetry\n"
                    "| where TimeGenerated >= startTime\n"
                    "| where OperationId == operationId\n"
                    "| project TimeGenerated, Component, SeverityLevel, "
                    "OperationId, Message\n"
                    "| order by TimeGenerated asc"
                ),
            ),
        ]
