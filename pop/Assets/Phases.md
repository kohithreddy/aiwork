# Delivery Phases

> **Document purpose:** Break delivery into reviewable increments with explicit outputs and exit criteria.

| Property | Value |
| --- | --- |
| Status | Draft roadmap |
| Total phases | 7 |
| Current phase | Phase 3 |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Roadmap at a Glance

| Phase | Outcome | External access |
| --- | --- | --- |
| 1 | Approved requirements and security boundaries | None |
| 2 | Working orchestrator with synthetic agents | None |
| 3 | Evidence-backed documentation research | Read only |
| 4 | Safe Kusto design and authorized execution | Read only |
| 5 | Correlated final verdict | Read only |
| 6 | Web investigation workbench | Read only; approval UX prepared |
| 7 | Security validation and controlled pilot | As approved |

Completed work, approvals, and recovery checkpoints are recorded in the [Project Changelog](CHANGELOG.md).

## Phase 1: Requirements and Security Boundaries

Define:

- Product scope and non-goals
- Identity and tenant isolation
- Authentication lifecycle
- Tool and source boundaries
- Data classification and retention
- Agent and evidence contracts
- Approval and audit requirements

**Exit criteria:** `PRD.md`, `Rules.md`, `Architecture.md`, and `Phases.md` are reviewed and approved. Open security decisions are explicitly recorded.

**Review checklist:**

- [x] Product purpose and target users documented
- [x] MVP and deferred scope documented
- [x] Identity and authentication model documented
- [x] Agent and evidence contracts documented
- [x] Delivery phases documented
- [ ] Product-owner approval
- [ ] Security-owner approval

## Phase 2: Orchestrator and Agent Contracts

**Status:** Technically complete on 2026-08-16.

Build:

- Session bootstrap and identity pinning
- Capability manifest
- Policy engine
- Investigation planner
- Agent task and result schemas
- Evidence ledger
- Mock specialist agents

**Exit criteria:** a test investigation can be planned, delegated, correlated, and completed using synthetic evidence without accessing production services.

**Completion checklist:**

- [x] Session bootstrap and identity pinning implemented
- [x] Configured and authorized capabilities represented separately
- [x] Read-only policy engine and agent allowlists implemented
- [x] Bounded investigation planner implemented
- [x] Agent task, result, finding, plan, and verdict schemas validated at runtime
- [x] Append-only evidence ledger implemented
- [x] Synthetic research, Kusto, and validation agents implemented
- [x] Dependency-aware orchestration and verdict composition implemented
- [x] Independent Phase 3 research and Phase 4 Kusto tasks execute concurrently
- [x] Phase 5 validation waits for Phase 3 and Phase 4 evidence
- [x] Final verdict is published directly through a Phase 6 Web UI delivery port
- [x] Identity drift, access blocks, write rejection, and evidence attribution tested
- [x] End-to-end synthetic investigation passes without production access

## Phase 3: Documentation and Wiki Research

**Status:** In progress.

Build:

- Microsoft Learn integration
- Approved Azure DevOps wiki and documentation search
- DTS reference workflow where authorized
- Source freshness and citation handling
- Content-exclusion and access-block reporting

**Exit criteria:** the research agent produces traceable findings and cannot access or invent prohibited content.

**Progress checklist:**

- [x] Approved documentation-source port and normalized result contracts
- [x] Microsoft Learn adapter with approved-domain validation
- [x] Azure DevOps wiki and DTS adapters for injected authorized clients
- [x] Source freshness, retrieval timestamps, citations, and confidence handling
- [x] Explicit access-blocked, content-excluded, empty, and failed source states
- [x] Agent and policy allowlists prevent fallback to unrequested sources
- [x] End-to-end orchestrator and research contract tests
- [ ] Bind Microsoft Learn adapter to the configured host integration
- [ ] Bind Azure DevOps wiki adapter to an authorized MCP client
- [ ] Bind DTS workflow where the pinned identity is authorized
- [ ] Complete read-only live smoke tests in an approved environment

## Phase 4: Kusto Query Design

Build:

- Cluster capability discovery
- Safe KQL generation
- Time and result bounding
- Schema-assisted query validation
- Designed, validated, and executed query states
- Redacted result summaries
- Generate-only workflow for inaccessible clusters

**Exit criteria:** the agent never equates configured access with authorized access and never claims an unexecuted query result.

## Phase 5: Evidence Correlation and Verdict

Build:

- Evidence normalization
- Contradiction detection
- Confidence scoring rules
- Missing-evidence handling
- Peer validation
- Final verdict and customer-safe response generation

**Exit criteria:** conclusions are traceable, confidence reflects evidence quality, and access gaps remain visible.

## Phase 6: Web Investigation Workbench

**Status:** Interactive synthetic workbench implemented; production backend integration and review remain.

Build:

- Investigation question and planning view
- Active identity and permissions indicator
- Agent activity and evidence timeline
- KQL review surface
- Approval dialogs
- Final verdict and response editor
- Accessible keyboard and screen-reader workflows

**Exit criteria:** the Web UI exposes backend decisions without storing credentials or weakening policy enforcement.

**Progress checklist:**

- [x] Chat-based investigation input
- [x] Live Phase 2-6 dependency visualization
- [x] Agent activity and evidence timeline
- [x] Evidence source, confidence, and limitation display
- [x] Final verdict and customer-safe response
- [x] Responsive and reduced-motion behavior
- [x] Empty, processing, completed, and failure states
- [ ] Production authentication and MCP backend integration
- [ ] Formal usability and WCAG 2.2 AA review

## Phase 7: Security Validation and Production Pilot

Complete:

- Threat modeling
- Privacy and compliance review
- Authentication and authorization testing
- Prompt-injection and data-exfiltration testing
- Secret scanning and log review
- Failure and recovery testing
- Limited internal pilot
- Operational monitoring and rollback plan

**Exit criteria:** required Microsoft reviews are complete, high-severity findings are resolved, and production rollout is approved.

## Post-Launch Candidates

- ICM integration
- ADO cloud specialist
- ADO Server/on-prem specialist
- Approved write operations
- Saved investigation templates
- Team knowledge curation
- Additional specialist agents and plugins

Each candidate requires a separate security and authorization review before implementation.

## Related Pages

- [Product Requirements](PRD.md)
- [Architecture](Architecture.md)
- [System Rules](Rules.md)
- [Design](Design.md)
- [Project Memory](Memory.md)
- [Project Changelog](CHANGELOG.md)