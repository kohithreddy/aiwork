from __future__ import annotations

from .domain import Intent, RouteDecision


_AGENT_BY_INTENT = {
    Intent.LOG_ANALYSIS: "Log Analysis",
    Intent.AZURE_DEVOPS: "Azure DevOps",
    Intent.ROOT_CAUSE: "Root Cause Analysis",
    Intent.KUSTO_QUERY: "Kusto Query",
    Intent.EVIDENCE_VALIDATION: "Evidence Validation",
    Intent.CUSTOMER_RESPONSE: "Customer Response",
}


class IntentRouter:
    _keywords = {
        Intent.KUSTO_QUERY: ("kusto", "kql", "query", "telemetry"),
        Intent.CUSTOMER_RESPONSE: (
            "customer response", "reply", "email", "customer update",
        ),
        Intent.EVIDENCE_VALIDATION: (
            "validate evidence", "verify evidence", "fact check",
        ),
        Intent.ROOT_CAUSE: ("root cause", "rca", "why did", "cause"),
        Intent.AZURE_DEVOPS: (
            "azure devops", "ado", "pipeline", "repository", "boards",
            "agent pool",
        ),
        Intent.LOG_ANALYSIS: (
            "log", "error", "exception", "failure", "analyze", "investigate",
        ),
    }

    def route(self, instruction: str) -> RouteDecision:
        normalized = " ".join(instruction.lower().split())
        matches = [
            intent
            for intent, keywords in self._keywords.items()
            if any(keyword in normalized for keyword in keywords)
        ]
        broad_analysis = any(
            phrase in normalized
            for phrase in ("analyze", "investigate", "support case", "all agents")
        )
        if broad_analysis:
            intents = list(Intent)
            rationale = "Broad investigation requested; running the full local agent chain."
        elif matches:
            primary = matches[0]
            intents = [primary]
            if primary in {
                Intent.LOG_ANALYSIS, Intent.AZURE_DEVOPS, Intent.ROOT_CAUSE,
            }:
                intents.extend(
                    [Intent.EVIDENCE_VALIDATION, Intent.CUSTOMER_RESPONSE]
                )
            rationale = f"Matched deterministic keywords for {primary.value}."
        else:
            intents = [
                Intent.LOG_ANALYSIS,
                Intent.AZURE_DEVOPS,
                Intent.ROOT_CAUSE,
                Intent.EVIDENCE_VALIDATION,
                Intent.CUSTOMER_RESPONSE,
            ]
            rationale = "No specific intent matched; using the safe support-analysis default."
        deduplicated = list(dict.fromkeys(intents))
        return RouteDecision(
            primary_intent=matches[0] if matches else Intent.LOG_ANALYSIS,
            intents=deduplicated,
            agent_names=[_AGENT_BY_INTENT[intent] for intent in deduplicated],
            rationale=rationale,
        )
