# Cost model

Track cost per capability execution:

`total = model tokens + external API calls + worker compute + queue operations + evidence storage + telemetry`

The first read-only slice uses no model tokens, two Azure DevOps calls, and a small normalized evidence record. Cost controls include deterministic routing, targeted retrieval, bounded pagination, response hashing instead of raw duplication, retention tiers, sampling for verbose telemetry, adapter autoscaling, and budgets by tenant/capability.

Model use is reserved for planning or composition that cannot be deterministic. Cache only non-sensitive, freshness-bounded results and include cache provenance in evidence.
