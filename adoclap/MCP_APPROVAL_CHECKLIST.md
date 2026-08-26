# MCP Approval Checklist

MCP support is disabled by default and implemented only as a provider registry stub. No
external log transmission or provider transport is present.

Before implementing or enabling any provider:

- [ ] Confirm the provider has a documented business owner and data-processing purpose.
- [ ] Classify every field that could leave the workstation.
- [ ] Verify contractual, privacy, regional, retention, and tenant-isolation requirements.
- [ ] Complete security review, threat modeling, credential storage, and least-privilege review.
- [ ] Define an explicit per-provider allowlist and supported read-only operations.
- [ ] Add outbound destination controls, authentication, audit logs, timeout, and response limits.
- [ ] Prove that raw logs, secrets, tokens, customer identifiers, and local paths are not sent.
- [ ] Add tests that use fakes and demonstrate default-deny behavior.
- [ ] Obtain documented provider approval and configure `ADO_MCP_APPROVED_PROVIDERS`.
- [ ] Require an operator confirmation for each customer-data action.
- [ ] Display this exact warning before MCP customer-data use:

> Verify current TRiP approval requirements before use.

- [ ] Verify current TRiP approval requirements and record the outcome; do not rely on this
  repository as the source of current policy.
- [ ] Define a kill switch and incident response path before production enablement.

Enabling the global feature flag alone is insufficient. The registry also requires an
approved provider and warning acknowledgement. Until a reviewed transport is implemented,
`invoke()` always raises `NotImplementedError`.

