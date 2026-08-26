# ADR 0002: Versioned skills for specialist profiles

- Status: Accepted
- Date: 2026-08-11

## Decision

Represent each specialist's behavior as a signed or digest-addressed `SkillManifest` with semantic version, compatible contracts, policy labels, evaluation suite, and health. Profiles pin exact skill versions.

## Alternatives

- Embed mutable prompts in orchestrator code: rejected because upgrades cannot be evaluated or rolled back independently.
- Allow specialists to invoke each other through chat: rejected because messages are not durable task contracts.
- Auto-upgrade to the newest skill: rejected because it can change production behavior without compatibility evidence.

## Consequences

Skill promotion requires contract tests, policy checks, evaluation thresholds, canary rollout, and rollback to the previous pin.
