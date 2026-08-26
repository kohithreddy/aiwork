# Architecture

> **Document purpose:** Describe the system structure, trust boundaries, authentication lifecycle, component contracts, and initial technology direction.

| Property | Value |
| --- | --- |
| Status | Phase 2 baseline implemented |
| Architecture style | Policy-enforcing hub and spoke |
| Authentication model | Delegated, silent first, consent on demand |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Architectural Style

Use a hub-and-spoke architecture with a policy-enforcing orchestrator and narrowly scoped specialist agents. Tool authorization remains outside the model and is enforced by the host, MCP server, Microsoft Entra ID, and downstream service.

```mermaid
graph TD
    U[Support engineer] --> G[Session and identity gate]
    G --> P[Policy engine]
    P --> O[Orchestrator]
    O --> R[Documentation and wiki agent]
    O --> K[Kusto query agent]
    R --> E[(Evidence ledger)]
    K --> E
    E --> V[Evidence validation agent]
    V --> E
    E --> C[Verdict composer]
    C --> W[Phase 6 Web UI result sink]
    W --> H[Human review]
```

> Authorization flows through the host, MCP server, Microsoft Entra ID, and target service. The orchestrator cannot grant or expand access.

## Trust Boundaries

1. **User interface boundary**: accepts questions and approvals but never receives reusable credentials.
2. **Orchestrator boundary**: plans and routes work but cannot expand permissions.
3. **Agent boundary**: exposes only task-specific context and tools.
4. **MCP boundary**: owns service authentication and enforces its configured access.
5. **Service boundary**: Microsoft Entra ID, RBAC, Conditional Access, and service policy make the final authorization decision.
6. **Evidence boundary**: stores normalized findings without credential material.

## Session Bootstrap

At the beginning of every session:

1. Discover the account, tenant, and authentication source without reading raw tokens.
2. Pin the account and tenant to the session.
3. Build a capability manifest from configured MCP servers and read-only authorization probes.
4. Display the active identity and available capabilities.
5. Require user action if interaction, MFA, consent, or a claims challenge is needed.
6. Reject silent identity changes for the remainder of the session.

Configuration and authorization are different. A configured MCP server is listed as available only after an authorized read-only operation succeeds. Otherwise it is reported as configured but inaccessible.

### Session State Model

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated
    Unauthenticated --> InteractionRequired
    Unauthenticated --> IdentityPinned
    InteractionRequired --> IdentityPinned
    IdentityPinned --> CapabilitiesChecked
    CapabilitiesChecked --> Ready
    Ready --> Blocked: Identity drift or policy violation
    Ready --> Complete
    Blocked --> [*]
    Complete --> [*]
```

## Authentication Decision

### Existing MCP Integrations

The application invokes the MCP tool and allows the MCP server to manage authentication. The application does not acquire or handle the MCP server's access token.

### Custom CLI or Desktop Integration

Use MSAL public-client authentication:

1. Attempt silent acquisition from the protected token cache.
2. If user interaction is required, open an interactive browser.
3. Use device-code flow only where browser interaction is unavailable and organizational policy permits it.
4. Request only the scopes required for the selected capability.

### Future Web UI

Use authorization-code flow with PKCE for user sign-in. A confidential backend uses on-behalf-of flow when it must call a downstream API with delegated user permissions. Token caches are partitioned by session, tenant, account, client, and resource.

### Development Fallback

Azure CLI credentials may be enabled explicitly for local development. They must not be selected automatically, used in production, or treated as proof that the intended identity is active.

### Authentication Decision Record

| Decision | Selected approach | Reason |
| --- | --- | --- |
| MCP authentication | MCP-owned credentials | Prevent token extraction and duplicate auth logic |
| Custom client authentication | MSAL delegated flow | Supported token cache, consent, MFA, and claims handling |
| Session behavior | Silent first, interactive fallback | Avoid unnecessary prompts without bypassing user interaction |
| Scope acquisition | Incremental least privilege | Reduce standing permissions |
| Identity changes | New authenticated session | Prevent permission mixing and identity ambiguity |
| Azure CLI tokens | Development fallback only | Avoid depending on mutable CLI state in production |

## Core Components

### Session and Identity Gate

- Pins account and tenant
- Produces a capability manifest
- Detects identity drift
- Coordinates interactive authentication
- Exposes status, never token material

### Policy Engine

- Applies tool and source allowlists
- Enforces read-only defaults
- Applies data-classification and redaction rules
- Blocks cross-identity workflows
- Requires approval for future mutations

### Orchestrator

- Classifies the request
- Creates a bounded investigation plan
- Selects the minimum required agents
- Runs independent research and Kusto tasks concurrently
- Starts validation only after its required evidence dependencies complete
- Passes only necessary context
- Tracks dependencies, timeouts, and failures
- Publishes the final verdict directly to the configured Web UI result sink
- Cannot grant permissions or override the policy engine

### Specialist Agents

Every agent has a narrow purpose, explicit input contract, explicit output contract, and fixed tool allowlist.

Initial agents:

- **Research agent**: searches approved Azure DevOps documentation, wikis, and DTS references.
- **Kusto agent**: designs safe KQL and executes it only when authorization is confirmed.
- **Validation agent**: checks source quality, freshness, contradictions, and unsupported conclusions.

ICM is excluded from the MVP.

### Documentation Research Boundary

Phase 3 uses an application-level `DocumentationSource` port. Infrastructure adapters normalize Microsoft Learn, Azure DevOps wiki, and DTS results into citation-bearing research documents. The adapters receive already-authorized clients from the host; they never acquire, inspect, or persist credentials.

Research source responses use explicit `completed`, `access_blocked`, `content_excluded`, and `failed` states. Content exclusion and authorization failures are recorded as blocked evidence and do not trigger fallback searches. Microsoft Learn references are restricted to approved HTTPS Microsoft domains.

### Evidence Ledger

The ledger is append-only within an investigation and stores normalized findings:

```text
finding_id
agent
claim
status
source_reference
source_timestamp
evidence_excerpt_or_summary
confidence
limitations
created_at
```

Authentication data, secrets, and unnecessary customer identifiers are prohibited.

### Verdict Composer

The composer consumes the evidence ledger and produces:

- Confirmed findings
- Likely findings
- Unverified or contradictory claims
- Access-blocked evidence
- Confidence and rationale
- Recommended next actions
- Customer-safe response draft
- Source list and freshness

It may summarize evidence but may not upgrade confidence or remove limitations without supporting evidence.

## Standard Agent Contract

### Input

```text
task_id
investigation_id
objective
allowed_sources
allowed_tools
time_range
data_handling_constraints
expected_output
```

### Output

```text
task_id
status
findings[]
queries_designed[]
queries_executed[]
access_blocks[]
assumptions[]
recommended_next_steps[]
```

### Finding Status Vocabulary

| Status | Meaning |
| --- | --- |
| Confirmed | Directly supported by sufficient authorized evidence |
| Likely | Supported by evidence but missing full confirmation |
| Unverified | Plausible but not supported by available evidence |
| Contradicted | Conflicts with stronger or newer evidence |
| Access blocked | Required evidence exists outside current authorization |

## Audit Model

Record:

- Session identity reference and tenant
- Capability discovery result
- Investigation plan
- Agent and tool invocation metadata
- Approvals
- Evidence references
- Verdict revisions

Do not record tokens, secrets, raw authentication responses, or unrestricted customer payloads.

## Initial Technology Direction

Phase 2 uses Node.js with strict TypeScript as a local CLI/library core. Zod provides runtime contract validation, Vitest provides policy and orchestration tests, and the evidence ledger remains in memory for synthetic investigations until an approved persistence and retention design is selected.

### Source Layout

```text
src/
  application/       Use cases, orchestration, planning, policy, and ports
  domain/            Runtime contracts and evidence state
  infrastructure/    Synthetic agents and documentation-source adapters
  cli/               Executable entry points
  web/               React workbench and browser-safe synthetic runtime
  index.ts           Stable public library exports
tests/
  integration/       End-to-end orchestration and policy behavior
```

Dependencies point inward: infrastructure implements application ports, application coordinates domain types, and entry points compose the system.

### Web Workbench Integration

The React workbench subscribes to typed orchestration progress events rather than inferring state from timers. It displays task start/completion, evidence ledger findings, confidence, limitations, and the final verdict. The browser runtime is explicitly labeled synthetic and uses the same planner, policy engine, contracts, orchestrator, and agents as the CLI demo.

Production service authentication remains outside the browser bundle. Future live integrations must use an approved backend boundary and the existing result-sink contract.

The architecture requires:

- An MSAL-supported runtime
- An MCP client
- Strong schema validation
- Encrypted token caching
- Structured logging with redaction
- An append-only evidence and audit store
- Automated policy and contract tests

Technology selection must not weaken the security rules in `Rules.md`.

## Open Architecture Decisions

| ID | Decision | Needed by |
| --- | --- | --- |
| ADR-001 | Node.js with strict TypeScript | Decided for Phase 2 |
| ADR-002 | Local CLI/library core with domain, application, infrastructure, and CLI boundaries | Decided for Phase 2 |
| ADR-003 | In-memory append-only ledger for synthetic Phase 2; production persistence deferred | Partially decided |
| ADR-004 | Audit retention and approved storage location | Phase 2 |
| ADR-005 | Web UI hosting and backend boundary | Phase 6 |

## Related Pages

- [Product Requirements](PRD.md)
- [System Rules](Rules.md)
- [Delivery Phases](Phases.md)
- [Design](Design.md)
- [Project Memory](Memory.md)
- [Project Changelog](CHANGELOG.md)