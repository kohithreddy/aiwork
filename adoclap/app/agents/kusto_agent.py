from __future__ import annotations

from app.models.schemas import Finding, KustoCategory, KustoQuery


class KustoAgent:
    """Generates templates only. It never connects to or executes against Kusto."""

    name = "kusto-query-generation"

    def generate(self, findings: list[Finding]) -> list[KustoQuery]:
        categories = sorted({finding.category for finding in findings})
        signal_terms = ",".join(categories) if categories else "unknown"
        common_parameters = {
            "startTime": "datetime",
            "endTime": "datetime",
            "operationId": "string",
        }
        return [
            KustoQuery(
                name="Validate reported failure signal",
                category=KustoCategory.VALIDATION,
                explanation=(
                    "Validates whether the reported operation has matching error telemetry "
                    "within an explicitly supplied UTC time window."
                ),
                parameters=common_parameters,
                template=(
                    "declare query_parameters("
                    "startTime:datetime, endTime:datetime, operationId:string);\n"
                    "AppTraces\n"
                    "| where TimeGenerated between (startTime .. endTime)\n"
                    "| where OperationId == operationId\n"
                    "| where SeverityLevel >= 3\n"
                    "| project TimeGenerated, OperationId, SeverityLevel, Message\n"
                    "| take 200"
                ),
            ),
            KustoQuery(
                name="Investigate correlated dependency failures",
                category=KustoCategory.INVESTIGATION,
                explanation=(
                    f"Investigates dependency failures correlated to the operation. "
                    f"Local evidence signal categories: {signal_terms}."
                ),
                parameters=common_parameters,
                template=(
                    "declare query_parameters("
                    "startTime:datetime, endTime:datetime, operationId:string);\n"
                    "AppDependencies\n"
                    "| where TimeGenerated between (startTime .. endTime)\n"
                    "| where OperationId == operationId\n"
                    "| where Success == false\n"
                    "| summarize Failures=count(), P95Duration=percentile(DurationMs, 95) "
                    "by Target, DependencyType, ResultCode\n"
                    "| order by Failures desc"
                ),
            ),
            KustoQuery(
                name="Follow up on recurrence after mitigation",
                category=KustoCategory.FOLLOW_UP,
                explanation=(
                    "Tracks recurrence after a supplied mitigation time without embedding "
                    "customer values in the query text."
                ),
                parameters={
                    "mitigationTime": "datetime",
                    "endTime": "datetime",
                    "operationName": "string",
                },
                template=(
                    "declare query_parameters("
                    "mitigationTime:datetime, endTime:datetime, operationName:string);\n"
                    "AppRequests\n"
                    "| where TimeGenerated between (mitigationTime .. endTime)\n"
                    "| where Name == operationName\n"
                    "| summarize Total=count(), Failures=countif(Success == false) "
                    "by bin(TimeGenerated, 5m)\n"
                    "| extend FailureRate=iff(Total == 0, 0.0, todouble(Failures) / Total)\n"
                    "| order by TimeGenerated asc"
                ),
            ),
        ]

