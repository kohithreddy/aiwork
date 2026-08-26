---
name: capability-routing
description: Create deterministic capability-routed execution plans using versioned task contracts. Use for planning orchestrated work across adapters.
---

# Capability routing

1. Normalize the request into outcomes, constraints, target, requester, deadline, approval context, and data classification.
2. Resolve operations through the capability catalog; never route by hard-coded MCP identity.
3. Generate a task graph using Task Contract v1 fields, including dependencies and idempotency keys.
4. Keep reasoning separate from deterministic execution.
5. Require explicit approval for destructive, privileged, bulk, structural, permission, service-connection, or production operations.
6. Represent unavailable operations as `unsupported`, `permission_required`, `configuration_required`, `requires_upgrade`, or `temporarily_unavailable`.
7. Prefer targeted retrieval, bounded cost, and the smallest production-worthy vertical slice.

Output the selected capability, specialist execution profile, skill version, dependency graph, risks, approval requirements, and measurable completion evidence.
