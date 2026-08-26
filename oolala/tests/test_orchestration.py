from __future__ import annotations

import threading

from ado_voice_copilot.config import AppConfig
from ado_voice_copilot.exporter import ReportExporter
from ado_voice_copilot.orchestrator import CopilotOrchestrator


def test_orchestration_runs_offline_with_redacted_evidence(workspace):
    pat = "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcdefghijkl"
    email = "engineer@example.com"
    (workspace / "agent.log").write_text(
        "\n".join(
            [
                f"contact={email}",
                f"pat={pat}",
                "##[error] TF401019 repository is unavailable",
                "Request timed out after 30 seconds",
            ]
        ),
        encoding="utf-8",
    )

    report = CopilotOrchestrator(AppConfig()).analyze(
        workspace, "Analyze the pipeline failure and generate Kusto queries"
    )
    exported = ReportExporter().to_json(report)

    assert report.scanned_files == 1
    assert report.redaction_count >= 2
    assert report.findings
    assert len(report.kusto_queries) == 3
    assert report.customer_response
    assert report.lqr_draft
    assert report.engineering_notes
    assert "Highest priority:" in report.concise_summary()
    assert all(finding.validation_notes for finding in report.findings)
    assert all(
        {
            "issue",
            "severity",
            "confidence",
            "evidence",
            "file",
            "line_number",
            "reasoning",
            "recommended_action",
            "evidence_quality",
            "status",
            "confirmed_root_cause",
        }.issubset(finding.model_dump())
        for finding in report.findings
    )
    assert pat not in exported
    assert email not in exported
    assert report.model_enrichment is None


def test_orchestration_reports_real_pipeline_progress(workspace):
    (workspace / "agent.log").write_text(
        "##[error] Pipeline failed while connecting to the repository",
        encoding="utf-8",
    )
    events = []

    CopilotOrchestrator(AppConfig()).analyze(
        workspace,
        "Analyze the pipeline failure",
        progress_callback=lambda phase, detail, percent: events.append(
            (phase, detail, percent)
        ),
    )

    assert events[0][0] == "Evidence intake"
    assert (
        "Agent dispatch",
        "Started background specialists simultaneously: Log Analysis, "
        "Azure DevOps, Kusto Query",
        32,
    ) in events
    assert (
        "Analysis pending",
        "Analysis is pending while the background specialists process their "
        "assigned evidence.",
        38,
    ) in events
    assert events[-1] == (
        "Mission review",
        "All agents completed their respective tasks. Details are ready in "
        "the dashboard.",
        100,
    )
    assert [percent for _, _, percent in events] == sorted(
        percent for _, _, percent in events
    )


def test_report_records_only_selected_analysis_agents(workspace):
    (workspace / "agent.log").write_text(
        "##[error] Pipeline failed while connecting to the repository",
        encoding="utf-8",
    )

    report = CopilotOrchestrator(AppConfig()).analyze(
        workspace,
        "Analyze the pipeline failure",
        selected_agents=["Log Analysis"],
    )

    assert report.route.agent_names == ["Log Analysis"]
    assert "Operator selection limited execution" in report.route.rationale
    assert report.customer_response
    assert report.engineering_notes


def test_primary_analysis_agents_start_concurrently(workspace):
    (workspace / "agent.log").write_text(
        "##[error] Pipeline failed while connecting to the repository",
        encoding="utf-8",
    )
    barrier = threading.Barrier(3)
    threads = []

    class ConcurrentAgent:
        def run(self, context):
            threads.append(threading.current_thread().name)
            barrier.wait(timeout=2)

    orchestrator = CopilotOrchestrator(AppConfig())
    for name in ("Log Analysis", "Azure DevOps", "Kusto Query"):
        orchestrator._analysis_agents[name] = ConcurrentAgent()

    orchestrator.analyze(
        workspace,
        "Analyze the pipeline failure and generate Kusto queries",
        selected_agents=["Log Analysis", "Azure DevOps", "Kusto Query"],
    )

    assert len(set(threads)) == 3
