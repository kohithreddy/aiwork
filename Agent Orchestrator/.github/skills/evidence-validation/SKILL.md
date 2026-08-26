---
name: evidence-validation
description: Validate evidence authority, freshness, completeness, consistency, and claim support. Use before producing material conclusions.
---

# Evidence validation

For every normalized record:

1. Verify evidence identity, authoritative source, target, retrieval time, and digest.
2. Check that the evidence supports the operation reported by the adapter.
3. Evaluate freshness against the request and domain volatility.
4. Detect missing fields, partial results, contradictory sources, and target mismatches.
5. Prefer deterministic rules before model-based evaluation.
6. Request only the missing evidence needed to resolve a gap.
7. Classify the result as `valid`, `invalid`, `incomplete`, `contradictory`, or `stale`.

Do not infer causation from correlation. Do not fabricate unavailable records.
