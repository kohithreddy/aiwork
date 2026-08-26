# Azure DevOps Support Investigation Workbench

> **Document purpose:** Define what the product will deliver, who it serves, and how success will be measured.

| Property | Value |
| --- | --- |
| Status | Draft for review |
| Current milestone | Phase 3 - Documentation and wiki research |
| Product owner | To be assigned |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Executive Summary

The workbench is a human-supervised investigation system for Azure DevOps support. It coordinates specialized agents, uses only tools authorized for the active identity, preserves an evidence trail, and produces a final verdict that clearly separates facts, analysis, uncertainty, and access limitations.

## Purpose

Build a secure multi-agent assistant for Azure DevOps support investigations. The system helps a support escalation engineer plan an investigation, consult authorized evidence sources, correlate findings, and produce a reviewable final verdict.

The system assists human judgment. It does not replace the engineer, bypass access controls, or independently perform customer-impacting actions.

## Target Users

- Azure DevOps support escalation engineers
- Support engineers seeking peer assistance
- Subject-matter experts reviewing complex investigations

## Primary Jobs

1. Convert a support question into a structured investigation plan.
2. Route each task to the appropriate specialist agent.
3. Design and, when authorized, execute Kusto queries.
4. Research Azure DevOps documentation, wikis, DTS references, and approved internal sources.
5. Correlate evidence and identify contradictions or missing information.
6. Produce a final verdict with confidence, evidence, limitations, and next actions.
7. Draft a customer-safe response without exposing internal-only data.

## MVP Scope

The first release contains:

- A planner and orchestrator
- An Azure DevOps documentation and wiki research agent
- A Kusto query-design agent
- A validation and evidence-correlation agent
- A standard final-verdict format
- Identity, permission, approval, and audit controls

### MVP Capability Matrix

| Capability | MVP behavior |
| --- | --- |
| Investigation planning | Break a question into bounded, reviewable tasks |
| Agent routing | Select only the specialists required for the task |
| Documentation research | Search approved Microsoft Learn, Azure DevOps wiki, and DTS references |
| Kusto assistance | Design safe KQL and execute only after authorization is confirmed |
| Evidence handling | Normalize findings with source, freshness, confidence, and limitations |
| Final verdict | Present confirmed, likely, unverified, contradicted, and blocked findings |
| Mutations | Disabled |
| ICM | Excluded |

## Deferred Scope

- ICM integration
- Automated write operations
- Fully autonomous case handling
- Cross-identity or cross-tenant workflows
- A Web UI, which is planned after the orchestration MVP
- Long-term customer or case memory

## Core User Flow

1. The user starts a session.
2. The system identifies and pins the authenticated account and tenant.
3. The system displays available tools and inaccessible capabilities.
4. The user submits an investigation question.
5. The orchestrator creates a plan and selects specialist agents.
6. Agents collect only authorized evidence and return structured findings.
7. A validator checks evidence quality, freshness, conflicts, and gaps.
8. The system presents a final verdict for human review.
9. Any write operation requires a separate explicit approval.

## Final Verdict

Every completed investigation must distinguish:

- Confirmed findings
- Likely findings
- Unverified claims
- Contradictory evidence
- Access-blocked evidence
- Confidence level and rationale
- Recommended next actions
- Customer-safe response draft
- Sources and data freshness

### Verdict Quality Bar

| Requirement | Expected behavior |
| --- | --- |
| Traceability | Every factual claim links to supporting evidence |
| Honesty | Missing access and missing evidence remain visible |
| Freshness | Time-sensitive evidence includes its observed timestamp |
| Safety | Internal-only data is excluded from the customer-safe draft |
| Reviewability | A human can challenge or revise individual findings |

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Pin one authenticated account and tenant to each session | Must |
| FR-02 | Discover configured capabilities separately from authorized capabilities | Must |
| FR-03 | Create a bounded investigation plan before invoking specialist agents | Must |
| FR-04 | Enforce agent-specific tool and source allowlists | Must |
| FR-05 | Record structured findings in an evidence ledger | Must |
| FR-06 | Generate KQL without claiming execution when cluster access is unavailable | Must |
| FR-07 | Produce a customer-safe response draft from approved evidence | Must |
| FR-08 | Require explicit approval for any future write operation | Must |
| FR-09 | Provide a Web investigation workbench after the orchestration MVP | Should |

## Non-Functional Requirements

| Area | Requirement |
| --- | --- |
| Security | Least privilege, fail closed, no credential exposure |
| Privacy | Data minimization, redaction, case isolation, bounded retention |
| Reliability | Explicit partial-failure and access-block reporting |
| Explainability | Evidence-backed conclusions and visible confidence rationale |
| Accessibility | Future Web UI targets WCAG 2.2 AA |
| Auditability | Investigation decisions can be reconstructed without storing tokens |
| Performance | Agents use bounded queries, timeouts, and result limits |

## Success Criteria

- No authentication token is exposed to prompts, logs, files, or agents.
- No agent accesses a resource outside the pinned identity's authorization.
- Every factual conclusion is traceable to evidence.
- The system clearly reports unavailable evidence instead of inventing results.
- KQL can be generated without claiming that it was executed.
- Write operations cannot occur without explicit user approval.
- A reviewer can reconstruct the investigation from the audit record.

## Non-Goals

- Circumventing Microsoft Entra ID, Conditional Access, tenant policy, RBAC, or content-exclusion controls
- Combining permissions from multiple identities
- Storing customer secrets or unrestricted case content
- Treating model output as authoritative without evidence
- Using Azure CLI token acquisition as the production authentication design

## Phase 1 Exit Criteria

Phase 1 is complete when the product scope, security boundaries, authentication lifecycle, agent responsibilities, evidence contract, and delivery phases are documented and approved.

## Related Pages

- [Architecture](Architecture.md)
- [System Rules](Rules.md)
- [Delivery Phases](Phases.md)
- [Design](Design.md)
- [Project Memory](Memory.md)
- [Project Changelog](CHANGELOG.md)