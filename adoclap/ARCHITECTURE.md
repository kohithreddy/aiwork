# Architecture

## Design goals

ADO Voice Copilot prioritizes local evidence custody, deterministic findings, explicit
operator control, and replaceable integrations. The backend is a Python 3.12 FastAPI
process serving both JSON endpoints and a static dashboard.

## Component map

```text
Browser dashboard
  ├─ local scan / analysis requests ───────────────┐
  ├─ push-to-talk WAV + command preview ───────┐   │
  └─ voice-safe summary playback ───────────┐   │   │
                                             ▼   ▼   ▼
FastAPI routes
  ├─ IntentRouter
  ├─ AzureSpeechAdapter ── Azure Speech SDK (only explicit audio/text)
  ├─ AgencyCliAdapter ──── local discovered executable (shell=False)
  ├─ McpRegistry ───────── disabled transport stubs
  └─ AnalysisOrchestrator
       ├─ WorkspaceScanner
       ├─ Redactor
       ├─ LogAgent + AdoAgent
       ├─ EvidenceValidationAgent
       ├─ RcaAgent
       ├─ KustoAgent (templates only)
       └─ SummaryAgent
```

## Evidence lifecycle

1. `WorkspaceScanner` resolves a requested directory under the configured workspace.
2. The scanner walks only allowed file extensions while enforcing count and byte limits.
3. Detection agents match explicit line-level signals.
4. `Redactor` sanitizes evidence before it enters a finding.
5. `EvidenceValidationAgent` compares each finding with the exact scanned source line and
   rejects unverifiable output.
6. RCA and report agents consume only validated findings. No finding means all outputs
   explicitly state **Insufficient evidence**.

The incident context field is reserved for future operator context and is deliberately not
used to create findings, preventing an unverified narrative from becoming evidence.

## Kusto safety

`KustoAgent` returns fixed templates with `declare query_parameters`. Runtime values never
enter template strings, and no Kusto client or execution endpoint exists. Operators must
review and run templates in an approved environment.

## Voice architecture

The browser captures a finite WAV recording after explicit press/hold. The local backend
uses Azure Speech SDK one-shot recognition and configured silence timeouts. The
`IntentRouter` checks `Hey ADO`, recognizes a constrained command set, and sends a preview.
Execution is a separate user action.

For synthesis, the UI can submit only `ReportBundle.voice_safe_summary`. The API model
requires the literal `voice_safe: true`; the adapter independently blocks recognized
sensitive content and applies final path/secret/customer-identifier sanitization.

## Optional integrations

- **Agency CLI:** local process only, discovered rather than assumed, no shell.
- **MCP:** global feature flag defaults false. Providers require preconfiguration and
  explicit approval. The registry contains no transport implementation.
- **Azure infrastructure:** Bicep is operator-controlled and separate from runtime.

## Runtime and failure behavior

The server binds to loopback by default. Missing Azure Speech configuration disables voice
buttons without affecting local analysis. Missing Agency CLI returns status diagnostics.
Unsafe scan paths return a client error. File access errors are recorded as skipped rather
than terminating a bounded scan.

