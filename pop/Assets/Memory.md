# Project Memory

> **Status:** Active for Phase 2 implementation.

| Property | Value |
| --- | --- |
| Status | Active |
| Activation | Start of implementation |
| Allowed content | Project progress and durable engineering decisions |
| Prohibited content | Customer data, case details, credentials, tokens, and secrets |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Purpose

Preserve concise project context across development sessions so contributors do not need to rediscover established decisions or reread the entire codebase.

This page is not an application memory store, customer knowledge base, evidence ledger, audit log, or authentication cache.

Completed project history belongs in [Project Changelog](CHANGELOG.md). This page retains only the concise context needed to continue implementation.

## Recording Rules

- Record only durable facts that affect future implementation.
- Link to the relevant requirement, architecture decision, work item, pull request, or source file.
- Keep entries concise and factual.
- Replace outdated guidance instead of accumulating contradictory instructions.
- Never include customer information, support-case content, raw telemetry, secrets, credentials, or authentication material.

## Current Project State

| Area | State |
| --- | --- |
| Requirements | Phase 1 draft prepared; approvals pending |
| Security rules | Phase 1 draft prepared; enforced by initial contract tests |
| Architecture | Phase 2 runtime decisions recorded |
| Implementation | Phase 2 complete; Phase 3 research core implemented and host bindings pending |
| Web UI | Interactive Phase 6 synthetic workbench implemented |
| ICM | Outside MVP |

## Decision Log

| Date | Decision | Rationale | Affected areas | Reference |
| --- | --- | --- | --- | --- |
| 2026-08-16 | Use Node.js and strict TypeScript for the Phase 2 local orchestrator core | The runtime supports schema validation, MCP clients, MSAL, CLI and future Web reuse while providing strong type safety | `package.json`, `tsconfig.json`, `src/` | ADR-001 |
| 2026-08-16 | Use a layered local CLI/library hosting model for Phase 2 | Domain, application, infrastructure, and CLI boundaries support new agents and future Web/API entry points without coupling core policy to adapters | `src/application/`, `src/domain/`, `src/infrastructure/`, `src/cli/` | ADR-002 |
| 2026-08-16 | Use an in-memory append-only evidence ledger for synthetic Phase 2 tests | It proves ledger semantics without selecting a production storage or retention policy prematurely | `src/domain/evidence-ledger.ts` | ADR-003 |
| 2026-08-16 | Use a reusable Phase 3 research skill for runtime documentation queries | It keeps arbitrary user questions query-driven, read-only, source-backed, and consistently separated into public and internal references | `skills/documentation-wiki-research/SKILL.md` | Phase 3 |
| 2026-08-16 | Execute Phase 3 research and Phase 4 Kusto concurrently, then run Phase 5 validation and publish directly to Phase 6 UI | Validation depends on collected evidence, while independent evidence collection benefits from parallel execution | `src/application/orchestration/orchestrator.ts`, `src/application/delivery/investigation-result-sink.ts` | Phase 2 |
| 2026-08-16 | Build the initial Web workbench with React and Vite | It reuses the TypeScript orchestration core in-browser for an interactive synthetic prototype while preserving a backend boundary for production credentials | `src/web/`, `vite.config.ts`, `index.html` | Phase 6 |

## Current Progress

```text
Date: 2026-08-16
Phase: 3 - Documentation and Wiki Research
Completed: Research source contracts, Microsoft Learn adapter, authorized Azure DevOps wiki/DTS adapter, research agent, source-aware capability policy, freshness citations, and blocked/excluded states
In progress: Host bindings and approved live read-only smoke tests
Blocked: Live Azure DevOps wiki and DTS validation requires configured authorization for the pinned identity
Validated by: Vitest, TypeScript, Vite production build, CLI demo, and HTTP 200 development-server smoke test
Next decision: Select host binding strategy for MCP-backed documentation clients
References: src/application/research/, src/infrastructure/research/, src/infrastructure/agents/documentation-research-agent.ts, tests/integration/phase3-documentation-research.test.ts
```

## Decision Log Template

Copy this table row when implementation begins:

| Date | Decision | Rationale | Affected areas | Reference |
| --- | --- | --- | --- | --- |
| YYYY-MM-DD | Short decision | Why it was selected | Files or components | Work item, PR, or document |

## Progress Entry Template

```text
Date:
Phase:
Completed:
In progress:
Blocked:
Validated by:
Next decision:
References:
```

## Related Pages

- [Product Requirements](PRD.md)
- [Architecture](Architecture.md)
- [System Rules](Rules.md)
- [Delivery Phases](Phases.md)
- [Design](Design.md)
- [Project Changelog](CHANGELOG.md)