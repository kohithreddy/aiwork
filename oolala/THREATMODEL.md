# Threat Model

## Scope

This threat model covers local scanning, redaction, deterministic analysis,
optional Ollama, voice capture/transcription, TTS, report export, Streamlit, and
the optional MCP boundary. It does not certify third-party tools or an
organization-provided MCP transport.

## Assets

- Customer and service diagnostic artifacts
- Azure DevOps PATs, OAuth/bearer tokens, SAS tokens, and connection strings
- Tenant IDs, email addresses, operation metadata, and customer identifiers
- Generated findings and customer communications
- Microphone audio and transcripts
- Optional Azure Speech credentials
- Trust in evidence/file/line attribution

## Trust boundaries

1. **Local files to scanner** — files may be malformed, huge, linked, or hostile.
2. **Scanned text to analysis** — text may contain secrets or prompt injection.
3. **Application to Ollama** — normally loopback, but still a separate process.
4. **Microphone to command execution** — speech may be accidental or adversarial.
5. **Application to PowerShell TTS** — generated text reaches a subprocess.
6. **Application to Azure Speech** — optional network disclosure boundary.
7. **Application to MCP transport** — optional external action/data boundary.
8. **Report to support workflow** — a user may over-trust a generated conclusion.

## Threats and mitigations

### Sensitive data disclosure

**Threats**

- Secrets are embedded in logs, prompts, findings, subprocess errors, or exports.
- A remote Ollama endpoint receives customer data.
- Azure Speech receives an unredacted response.
- MCP arguments disclose credentials.

**Mitigations**

- Redaction covers PATs, bearer tokens, SAS values, assignments for secrets/keys,
  connection strings, emails, and labeled tenant IDs.
- Documents are redacted before entering agent or model context.
- Model responses, customer drafts, MCP requests/responses, warnings, and final
  exports are redacted again.
- Ollama is disabled and loopback-only by default.
- Azure Speech and MCP are disabled by default.
- Secrets are expected in environment variables or transport credential
  providers, never config files or MCP arguments.

**Residual risk**

Pattern-based redaction cannot identify every proprietary secret format or
free-form personal datum. Users must inspect exports before sharing.

### Unbounded resource consumption

**Threats**

- Large directory trees, huge files, dense error logs, long audio, or stalled
  subprocesses exhaust memory/CPU.

**Mitigations**

- File count and per-file byte limits.
- Explicit extension allowlist and excluded folders.
- Maximum deterministic findings.
- Recording duration and silence caps.
- whisper.cpp and Ollama timeouts.
- Ollama prompt excerpt budget.

**Residual risk**

Files are read into memory up to configured limits. Raising limits can still
create local denial of service.

### Path traversal and link escape

**Threats**

- Symlinks escape the selected investigation directory.
- Reports overwrite an unintended local file.

**Mitigations**

- Scanner does not follow symlinks by default.
- Paths are resolved before use.
- Export is explicit and local.

**Residual risk**

The user running the process has authority over output paths. Run with a
least-privileged account and verify export destinations.

### Prompt injection and model hallucination

**Threats**

- A log line instructs the model to reveal data or fabricate evidence.
- Model output is treated as verified root cause.

**Mitigations**

- Deterministic agents are authoritative.
- Ollama is optional and receives a fixed system instruction.
- Model notes cannot create `Finding` objects.
- Findings require source file and line.
- Evidence Validation checks each reference and lowers confidence on mismatch.
- Evidence Quality separately measures source strength and penalizes explicit
  contradictions; it does not reuse or inflate agent confidence.
- Root cause confirmation is rejected by the domain model unless evidence
  quality is at least 80 and the finding status is VERIFIED.
- RCA begins as a hypothesis and only the deterministic evidence validator can
  promote it to a confirmed root cause.

**Residual risk**

Model notes may still be misleading. They require engineer review.

### Voice spoofing or accidental execution

**Threats**

- Background speech becomes a command.
- Transcription error changes intent.
- Continuous listening executes without awareness.

**Mitigations**

- Optional wake phrase requirement.
- Push-to-talk fallback.
- Silence and maximum-duration limits.
- Transcript preview before execution.
- Interactive approval by default.
- UI permits transcript editing before approval.
- Continuous mode has a stop event and Ctrl+C handling.

**Residual risk**

`--approve-transcript` intentionally removes interactive confirmation after the
printed preview. Do not use it in shared or noisy environments.

### Command or script injection

**Threats**

- Transcript/output is interpolated into PowerShell.
- whisper.cpp path or arguments invoke a shell.

**Mitigations**

- Whisper runs an argument list with `shell=False`.
- Windows TTS base64-encodes UTF-16 text before embedding it in a fixed
  PowerShell script.
- Voice commands become analysis instructions, not operating-system commands.
- Agency setup only runs a path explicitly supplied by the operator.

**Residual risk**

Third-party executables and approved installer scripts execute with user
privileges and must be verified before use.

### Unauthorized external actions

**Threats**

- A feature flag silently enables MCP.
- An agent invokes Azure DevOps, Kusto, IcM, or other systems.

**Mitigations**

- No concrete external transport ships with the application.
- Global and per-service MCP flags default to false.
- `MCPGateway` requires a per-call approval callback by default.
- Agents do not import or invoke MCP.
- Dashboard displays integration state but makes no calls.

**Residual risk**

An organization-provided transport may contain additional risks. It needs
separate threat modeling, allowlisting, audit logs, and least-privilege identity.

### Evidence tampering and incorrect attribution

**Threats**

- A finding references a nonexistent line.
- Redaction changes line positions.
- Duplicate or truncated evidence causes confusion.

**Mitigations**

- Redaction replaces values in place and preserves line breaks.
- Evidence validation checks relative file, line bounds, and text.
- Long evidence is prefix-validated after bounded display truncation.
- Confidence is capped at 25% when validation fails.

**Residual risk**

Concurrent modification of source files after scanning can make a later manual
review differ. Preserve the original evidence under approved case-retention
controls.

### Browser and dashboard exposure

**Threats**

- Streamlit binds beyond localhost or renders hostile HTML from logs.
- Framework telemetry leaks metadata.

**Mitigations**

- The application does not render evidence directly as trusted HTML; values are
  HTML-escaped.
- Streamlit usage telemetry is disabled.
- No file uploader or external service invocation is provided.

**Residual risk**

Operators must not expose the dashboard through a public reverse proxy. Apply
host firewall and authentication controls if remote access is required.

## Operational checklist

- Confirm `ollama.enabled`, `mcp.enabled`, and `azure_speech_enabled` are false
  unless the case has approved those boundaries.
- Keep Ollama on loopback.
- Review `config.yaml` limits before scanning unusually large cases.
- Use a dedicated local case directory with restricted NTFS permissions.
- Preview voice transcripts and redacted exports.
- Never paste credentials into the instruction field.
- Delete local reports/audio remnants according to case retention policy.
- Review and threat-model every organization-owned MCP or Agency adapter.

## Security test expectations

Offline tests must continue to verify:

- sensitive-pattern redaction
- scan limits and folder exclusion
- source-linked finding validation
- MCP global, service, and approval gates
- no Ollama requirement for orchestration
- structured Kusto outputs
