# ADR 0001: Capability-routed common workers

- Status: Accepted
- Date: 2026-08-11

## Decision

Route tasks by registered capability. Execute them in a common worker runtime with independently secured adapters. Specialists use versioned skill manifests pinned by execution profiles.

## Alternatives

- One conversational agent per Azure DevOps domain: rejected because informal conversation is not a reliable task transport and duplicates cross-cutting controls.
- Hard-coded MCP routing: rejected because adding an adapter would require orchestrator changes.
- Exactly-once processing: rejected because external systems and queues generally cannot guarantee it end to end.

## Consequences

Adapters can deploy and scale independently. At-least-once processing requires idempotency keys, preconditions for writes, durable task state, and replay procedures.
