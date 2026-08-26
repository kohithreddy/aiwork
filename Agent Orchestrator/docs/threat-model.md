# Threat model

| Threat | Primary control |
|---|---|
| Prompt injection in work items, incidents, logs, or wiki content | Treat all external text as data; adapters cannot alter system policy or routing |
| Credential disclosure | Managed/workload identity first; approved secret injection; redaction; no request-body logging |
| Confused-deputy writes | Capability permissions, requester context, target binding, explicit approvals, preconditions |
| Replay or duplicate execution | Idempotency key, persisted terminal result, write preconditions |
| SSRF and target substitution | Registered HTTPS targets, target discovery, network allowlists, no TLS bypass |
| Malicious or incompatible skill update | Exact version pins, digest/signature, evaluation suite, staged promotion, rollback |
| Fabricated conclusion | Evidence references, retrieval time, digest, deterministic validation |
| Resource exhaustion | Deadlines, bounded payloads, pagination limits, retry budgets, circuit breakers |
| Cross-tenant data leakage | Per-target identity, classification enforcement, isolated stores and telemetry |
| Audit tampering | Append-only audit sink and Azure DevOps revision history for field changes |

Residual risks include compromised upstream systems, stale evidence, and authorization drift. Production readiness requires penetration testing, identity review, dependency scanning, and recovery exercises.
