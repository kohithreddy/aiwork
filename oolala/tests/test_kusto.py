from ado_voice_copilot.agents import AgentContext, KustoQueryAgent
from ado_voice_copilot.domain import KustoQueryLevel


def test_kusto_agent_returns_three_explained_query_depths():
    context = AgentContext(instruction="generate kusto", documents=[])

    KustoQueryAgent().run(context)

    assert [query.level for query in context.kusto_queries] == [
        KustoQueryLevel.VALIDATION,
        KustoQueryLevel.INVESTIGATION,
        KustoQueryLevel.DEEP_DIVE,
    ]
    assert all(query.explanation for query in context.kusto_queries)
    assert all("SupportTelemetry" in query.query for query in context.kusto_queries)
