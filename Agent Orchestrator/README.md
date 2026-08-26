# Agent Orchestrator

Production-oriented agent meta-harness for capability-routed execution across Azure DevOps and future MCP adapters.

The runtime uses a Ruflo-inspired `gateway -> router -> adaptive swarm -> specialists -> adapters -> evidence memory -> learning loop` shape without giving up deterministic routing, least privilege, versioned contracts, or approval gates.

The first vertical slice implements a read-only `azuredevops.projects.get` capability with target discovery, idempotent execution, normalized evidence, specialist profiles, independently versioned skills, and a live architecture catalog exposed at `GET /v1/architecture`.

## Selectable Agency agents

Repository-scoped custom agents are available under `.github\agents`:

- `orchestrator-planner`
- `azure-devops-reader`
- `evidence-validator`
- `grounded-response-composer`

Their reusable skills are under `.github\skills`. Restart Copilot CLI, then use `/agent` to browse and select an agent or `/agent <name>` to select one directly.

## Run

```powershell
dotnet test AgentOrchestrator.slnx
dotnet run --project src\AgentOrchestrator.Api
```

Open the visual agent workspace at the URL printed by `dotnet run`.

Use the **Live agent activity** console to enter an Azure DevOps organization
and project. The workspace streams real validation, routing, specialist,
adapter, evidence, result, and error events from `POST /v1/tasks/stream`.
Selecting an event highlights its contract handoff on the topology and exposes
the structured payload; it does not fabricate conversational agent messages.

Authentication is injected at runtime:

- Azure DevOps Services: managed identity or workload identity through `DefaultAzureCredential`.
- Azure DevOps Server: Windows Integrated authentication on an approved domain host.
- Approved PAT fallback: inject `AZDO_PAT` from a secret store; never persist it in source, prompts, work items, or logs.

See `docs\architecture.md`, `docs\operations.md`, and `docs\branching-strategy.md`.
