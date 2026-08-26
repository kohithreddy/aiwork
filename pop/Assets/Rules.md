# System Rules

> **Document purpose:** Define mandatory security and behavioral constraints. Product features must conform to this page.

| Property | Value |
| --- | --- |
| Status | Draft for security review |
| Enforcement | Required |
| Applies to | Orchestrator, agents, tools, storage, UI, and operators |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Requirement Language

| Term | Meaning |
| --- | --- |
| **Must** | Mandatory; implementation cannot ship without compliance |
| **Should** | Expected unless a reviewed exception is documented |
| **May** | Optional behavior that must still obey all security rules |

## Security Principles

1. Follow Microsoft security, privacy, compliance, TRIP, and organizational policies.
2. Use least privilege and deny access by default.
3. Never bypass authentication, authorization, Conditional Access, tenant restrictions, content exclusions, or tool policy.
4. Treat all customer, case, telemetry, and internal engineering data as sensitive.
5. Prefer read-only operations. Writes require a separate explicit approval.

## Identity Rules

- Pin one account, tenant, and session identity before processing a request.
- Display the pinned identity and tenant to the user without exposing token data.
- Never combine, exchange, impersonate, or infer permissions across identities.
- Never silently switch accounts when a resource denies access.
- Stop the affected task if the observed account differs from the pinned account.
- Mark resources requiring another identity as `Access blocked`.
- A new identity requires a new authenticated session unless an approved account-switching design is added later.

## Authentication Rules

- MCP servers own and protect their credentials. Agents must not request, extract, inspect, copy, or persist MCP tokens.
- Custom integrations must use a Microsoft-supported authentication library such as MSAL.
- Attempt silent token acquisition from an encrypted token cache first.
- Use interactive authentication only when sign-in, MFA, consent, Conditional Access, or a claims challenge requires it.
- Request delegated, resource-specific, least-privilege scopes.
- Request additional scopes incrementally instead of requesting broad consent in advance.
- Never reuse an access token for a different audience or resource.
- Azure CLI tokens may be used only as an explicitly enabled local-development fallback, never as the production authentication mechanism.
- Never place access tokens, refresh tokens, authorization codes, cookies, client secrets, certificates, or credential material in prompts, logs, source control, project memory, telemetry, or error messages.

## Agent Rules

- The orchestrator may delegate tasks but may not grant capabilities.
- Each agent receives only the tools and case context required for its task.
- Agents must distinguish observed facts from analysis and assumptions.
- Agents must cite their sources and state data freshness.
- Agents must report access failures and incomplete evidence explicitly.
- Agents must not manufacture query results, documentation, incidents, work items, or customer impact.
- Agents must stop when a task would require an unauthorized identity or prohibited source.
- No agent may execute write operations during the MVP.

## Kusto Rules

- Query only clusters and databases authorized for the pinned identity.
- Do not assume that a configured cluster is accessible.
- Validate access with a read-only operation before claiming execution capability.
- When access is unavailable, provide KQL for the user to review and run in an authorized environment.
- Clearly label queries as `Designed only`, `Validated`, or `Executed`.
- Apply bounded time ranges and result limits by default.
- Avoid retrieving unnecessary customer identifiers, secrets, payloads, or unrestricted raw data.
- Redact sensitive values from displayed results.

## Evidence Rules

Each finding must contain:

- Claim
- Status: confirmed, likely, unverified, contradicted, or access blocked
- Source
- Source timestamp or freshness
- Relevant evidence
- Agent reasoning
- Confidence
- Limitations

Evidence must be validated across more than one source when the severity or customer impact justifies it. Lack of corroboration must reduce confidence rather than be hidden.

## Data Handling Rules

- Minimize data collection and context shared with agents.
- Keep investigations isolated by case and session.
- Do not retain customer data beyond the approved investigation lifecycle.
- Redact secrets and unnecessary identifiers before displaying or persisting content.
- Do not store customer or case content in `Memory.md`.
- Audit records must contain actions and source references, not authentication material.

## Approval Rules

Authentication consent and operational approval are separate:

- Authentication consent grants a requested delegated scope.
- Operational approval authorizes one clearly described mutation.

Future write operations must show the target, intended change, expected effect, and rollback or recovery path before requesting approval.

## Failure Rules

- Fail closed when identity, tenant, scope, tool authorization, or data classification is uncertain.
- Do not convert access failures into empty or success-shaped results.
- Preserve the original error category while removing secrets.
- Provide a safe recovery action when possible.

## Precedence

When instructions conflict, apply the following order:

1. Microsoft security, privacy, compliance, TRIP, and organizational policy
2. Identity-provider, tenant, Conditional Access, RBAC, and content-exclusion controls
3. Tool and MCP server restrictions
4. This document
5. Product and agent prompts
6. User-requested workflow preferences

Lower-priority instructions must never weaken a higher-priority control.

## Release Gate

Before a capability is enabled, reviewers must confirm:

- [ ] Identity and tenant behavior is documented
- [ ] Required scopes and tools follow least privilege
- [ ] Read and write operations are distinguished
- [ ] Sensitive data paths and retention are documented
- [ ] Failure modes do not create success-shaped results
- [ ] Logs and errors are checked for secret exposure
- [ ] Access-block behavior is tested
- [ ] Human approval boundaries are tested

## Project File Rules

- `PRD.md` defines product requirements and scope.
- `Architecture.md` defines system flow, components, contracts, and technology decisions.
- `Rules.md` defines mandatory behavioral and security boundaries.
- `Phases.md` defines delivery stages and exit criteria.
- `Design.md` will define the future visual system and Web UI.
- `Memory.md` will be activated after implementation begins and will contain only project progress and durable engineering decisions.
- `CHANGELOG.md` records completed changes, approvals, and recoverable source-control checkpoints.

## Related Pages

- [Product Requirements](PRD.md)
- [Architecture](Architecture.md)
- [Delivery Phases](Phases.md)
- [Design](Design.md)
- [Project Memory](Memory.md)
- [Project Changelog](CHANGELOG.md)