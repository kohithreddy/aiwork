# Operations and troubleshooting

## Deployment and rollback

Build immutable images for the API and each adapter. Promote by environment with workload identity, private networking where required, policy checks, database migration gates, and feature flags. Roll back application images and skill/profile pins independently. Never roll back task-state schemas destructively.

## Monitoring

Alert on:

- request success, rejection, partial result, and failure rate by capability and target
- p50/p95/p99 latency and deadline exhaustion
- retries, retry-budget exhaustion, circuit state, and dead letters
- idempotency collisions and replay outcomes
- adapter health and target discovery status
- evidence validation failures, contradictions, and staleness
- model tokens, API calls, storage growth, queue depth, and cost budget variance
- authentication failures and approval-policy violations

Use correlation, request, and task IDs in traces. Do not log credentials, authorization headers, raw sensitive records, or full prompts.

## Recovery

1. Stop or flag the affected capability.
2. Preserve task, result, evidence, audit, and dead-letter records.
3. Correct configuration or deploy a compatible adapter/skill version.
4. Replay only retryable or operator-approved tasks with the original idempotency key.
5. Validate evidence freshness and downstream side effects.
6. Record the incident and recovery evidence.

## Troubleshooting target discovery

- `permission_required`: grant only documented read permission to the runtime identity.
- `configuration_required`: verify base collection URL, project, authentication mode, network route, and certificate chain.
- `requires_upgrade`: update the configurable target-support policy after compatibility testing.
- `temporarily_unavailable`: inspect dependency health and retry budget; do not bypass TLS.
