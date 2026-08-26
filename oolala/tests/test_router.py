from ado_voice_copilot.domain import Intent
from ado_voice_copilot.router import IntentRouter


def test_routes_specific_kusto_intent():
    route = IntentRouter().route("Generate a Kusto query for telemetry")

    assert route.primary_intent is Intent.KUSTO_QUERY
    assert route.agent_names == ["Kusto Query"]


def test_broad_investigation_runs_complete_agent_chain():
    route = IntentRouter().route("Analyze this Azure DevOps support case")

    assert set(route.intents) == set(Intent)
    assert "Evidence Validation" in route.agent_names
    assert "Customer Response" in route.agent_names


def test_unknown_request_uses_safe_default():
    route = IntentRouter().route("Please help with this artifact")

    assert route.primary_intent is Intent.LOG_ANALYSIS
    assert "Log Analysis" in route.agent_names
