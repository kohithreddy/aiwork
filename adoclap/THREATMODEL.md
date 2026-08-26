# Threat Model

## Scope and assets

Protected assets include customer log content, credentials embedded in diagnostics,
local source paths, incident conclusions, Azure Speech credentials, and operator control
over local commands. The primary trust boundary is the configured workspace directory.

## Threats and mitigations

| Threat | Mitigation |
|---|---|
| Path traversal or symlink escape | Canonical path containment; unsafe links are skipped |
| Secret exposure in findings | Regex-based credential, token, connection string, email, IP, and GUID redaction |
| Sensitive spoken output | Dedicated voice-safe summary, sensitive-data block, path removal, length cap |
| Fabricated RCA | Line-addressed evidence, validation against source, cautious hypotheses, “Insufficient evidence” |
| Oversized/unbounded scans | Extension allowlist and configurable file count, file size, and total byte limits |
| Command injection | Agency argv invocation, `shell=False`, discovered-command allowlist, control-character rejection |
| Hung/local process abuse | Agency probe and invocation timeouts plus output caps |
| Accidental external transmission | MCP off by default, no MCP transport, no Kusto execution, explicit Speech action |
| Unreviewed voice action | Required phrase validation, command preview, explicit run, cancellation |
| Browser microphone persistence | Push-to-talk only; tracks stop and audio context closes on release |
| Cross-site use of local server | Loopback bind by default; operators should not expose the port |
| Azure secret in source | Environment settings and Key Vault infrastructure; `.env` ignored |

## Residual risks

- Pattern redaction is defense-in-depth, not a complete data-loss-prevention system.
- Sending audio to Azure Speech is an external transfer and requires organizational
  approval, correct regional configuration, and appropriate data-handling review.
- A malicious executable named `agency` earlier on `PATH` could be discovered. Production
  operators should set `ADO_AGENCY_EXECUTABLE` to a verified absolute path and apply
  executable signing/allowlisting controls.
- Browser noise suppression varies by device and browser.
- The local API has no authentication because it is designed for loopback use. If exposed
  beyond localhost, place it behind approved authentication, TLS, origin controls, and
  network policy.
- XML/YAML/JSON files are treated as bounded text, so no unsafe parser or entity expansion
  is invoked; semantic structure is not interpreted.

## Security validation checklist

1. Confirm loopback binding and workspace root before use.
2. Use synthetic logs to test redaction patterns used by the target team.
3. Keep `.env`, `.runtime`, and diagnostic fixtures out of source control.
4. Review Azure Speech data residency, retention, and networking settings.
5. Pin a verified Agency executable path in managed environments.
6. Keep MCP disabled until the approval checklist is complete.
7. Treat every generated cause as a hypothesis until independently validated.

