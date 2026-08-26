# Project Changelog

> **Document purpose:** Record completed project changes, decisions, approvals, and recoverable source-control checkpoints.

| Property | Value |
| --- | --- |
| Status | Active |
| Update cadence | After every approved phase or material project change |
| Ordering | Newest entry first |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## How to Use This Page

- Update this page when a phase, architecture decision, security rule, or major feature changes.
- Keep planned work in [Delivery Phases](Phases.md); record only completed work here.
- Reference the exact commit and phase tag after source control is initialized.
- Use source control for rollback. This page identifies the appropriate checkpoint but does not replace version history.
- Never include customer data, case details, credentials, tokens, secrets, or raw telemetry.

## Checkpoint Convention

Use these source-control references for every completed phase:

| Reference | Convention | Example |
| --- | --- | --- |
| Commit | Full commit ID | `0123456789abcdef...` |
| Phase tag | `phase/<number>-complete` | `phase/1-complete` |
| Release tag | Semantic version when releases begin | `v0.1.0` |

Before creating a phase tag:

- [ ] Phase exit criteria are satisfied
- [ ] Required product and security approvals are recorded
- [ ] Documentation reflects the implemented state
- [ ] Validation results are recorded
- [ ] No secrets or restricted customer data are present

## Unreleased

### Web Investigation Workbench

- Added a responsive React and Vite investigation workspace.
- Added chat input, identity and capability context, live Phase 2-6 processing visualization, agent activity, evidence ledger findings, and final verdict presentation.
- Added typed orchestration progress events so the UI reflects real task execution and dependency order.
- Added browser-safe identifier generation and a synthetic runtime adapter using the existing core contracts.
- Added accessible focus states, semantic structure, responsive layouts, and reduced-motion behavior.

### Parallel Investigation Pipeline

- Updated the orchestrator to execute all dependency-ready tasks concurrently.
- Phase 3 documentation research and Phase 4 Kusto evidence collection now run in parallel.
- Phase 5 validation starts only after required Phase 3 and Phase 4 evidence is committed.
- Added a result-sink port that publishes the final verdict directly to the future Phase 6 Web UI.
- Added concurrency and one-time UI delivery contract tests.

### Phase 3 Skill

- Added `skills/documentation-wiki-research/SKILL.md` for query-driven Microsoft Learn, Azure DevOps wiki, and DTS research.
- Standardized public and internal reference sections, citation handling, access-block reporting, and runtime-only search behavior.

### Phase 3 Research Core

- Added normalized documentation research contracts and an allowlist-only source port.
- Added Microsoft Learn citation normalization with approved-domain enforcement.
- Added injected authorized-client adapters for Azure DevOps wiki and DTS workflows.
- Added explicit freshness, access-blocked, content-excluded, empty, and failed states.
- Generalized capability manifests and policy checks from synthetic IDs to agent-scoped tools and sources.
- Added end-to-end research-agent and orchestrator coverage.

### Phase 2 Technical Completion

- Completed all Phase 2 implementation and exit-criteria checklist items.
- Hardened runtime boundaries so plans, agent routing, results, and evidence attribution are validated before ledger insertion.
- Protected append-only ledger state from mutation through returned objects.
- Advanced the active milestone to Phase 3.
- Reorganized the implementation into scalable domain, application, infrastructure, CLI, and integration-test boundaries.

### Added

- Node.js and strict TypeScript Phase 2 project scaffold
- Runtime-validated session, capability, task, finding, agent-result, plan, and verdict contracts
- Session bootstrap with identity pinning and configured-versus-authorized capability states
- Read-only policy engine with agent tool and source allowlists
- Bounded investigation planner and dependency-aware orchestrator
- Append-only in-memory evidence ledger
- Synthetic research, Kusto, and validation agents
- End-to-end synthetic investigation demo and contract tests

### Security Decisions

- Phase 2 agents use synthetic sources only and cannot access production services.
- The policy engine rejects write-like tools and fails closed on identity drift.
- An inaccessible configured capability produces explicit access-blocked evidence.
- Production evidence persistence and audit retention remain deferred pending ADR-004.

### Validation

- `npm test`
- `npm run build`
- `npm run demo`
- Development server smoke test returned HTTP 200

### Pending

- Product-owner approval for Phase 1
- Security-owner approval for Phase 1
- Source-control initialization and first recoverable checkpoint

## 2026-08-16 - Phase 1 Documentation Draft

### Added

- Product requirements, MVP scope, non-goals, and success criteria
- Mandatory identity, authentication, data-handling, Kusto, evidence, and approval rules
- Hub-and-spoke architecture with a policy-enforcing orchestrator
- Silent-first MSAL authentication decision for custom integrations
- MCP-owned credential boundary
- Seven-phase delivery roadmap
- Deferred Web UI design brief
- Project-memory template for implementation phases
- Azure DevOps Wiki TOCs, metadata, diagrams, tables, checklists, and navigation

### Security Decisions

- One account and tenant are pinned to each session.
- Permissions from different identities must never be combined.
- Configured tools and authorized capabilities are treated separately.
- Azure CLI token acquisition is a development fallback only.
- ICM is outside the MVP.
- Read-only access is the default; future writes require explicit approval.

### Affected Files

- `PRD.md`
- `Rules.md`
- `Architecture.md`
- `Phases.md`
- `Design.md`
- `Memory.md`
- `CHANGELOG.md`

### Validation

- All Markdown files are non-empty.
- Every page has one H1 and one Azure DevOps Wiki TOC.
- Relative Markdown links resolve to existing files.
- Fenced code blocks are balanced.
- Mermaid diagrams use Azure DevOps Wiki-supported syntax.

### Approval

| Role | Status | Date | Reference |
| --- | --- | --- | --- |
| Product owner | Pending | - | - |
| Security owner | Pending | - | - |

### Recovery Checkpoint

| Field | Value |
| --- | --- |
| Commit | Not available - source control not initialized |
| Phase tag | Pending: `phase/1-complete` |
| Recovery action | Restore the tagged source-control state after approvals and tagging |

## Entry Template

Copy this section for future entries:

```text
## YYYY-MM-DD - Change title

### Added

### Changed

### Fixed

### Security Decisions

### Affected Files

### Validation

### Approval

### Recovery Checkpoint
```

## Related Pages

- [Product Requirements](PRD.md)
- [Architecture](Architecture.md)
- [System Rules](Rules.md)
- [Delivery Phases](Phases.md)
- [Design](Design.md)
- [Project Memory](Memory.md)
