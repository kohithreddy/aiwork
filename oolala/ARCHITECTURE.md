# Architecture

## Goals

ADO Voice Copilot is designed for local support investigation where diagnostic
artifacts may contain customer secrets or identifiers. Deterministic behavior is
the system of record; local model output is optional supporting context.

Primary quality attributes:

- Local-first privacy and explicit external trust boundaries
- Evidence traceability to file and line
- Offline testability
- Configuration validation and bounded resource use
- Replaceable voice, model, TTS, and MCP adapters
- Windows-first operation with Python 3.11+

## Component map

```text
Streamlit dashboard / CLI / Voice controller
                    |
              IntentRouter
                    |
            CopilotOrchestrator
          /         |          \
    FileScanner   Redactor   Optional OllamaClient
          \         |          /
             AgentContext
  -------------------------------------------------
  Log | Azure DevOps | RCA | Kusto | Evidence | Response
  -------------------------------------------------
                    |
              AnalysisReport
                    |
        Markdown / JSON ReportExporter
```

Optional integrations are separate trust boundaries:

```text
Application -> MCPGateway -> Approval callback -> MCPTransport -> External MCP
Application -> AzureSpeechTextToSpeech (disabled) -> Azure Speech
```

## Packages

| Module | Responsibility |
|---|---|
| `config.py` | Strict Pydantic configuration and environment overrides |
| `domain.py` | Findings, reports, Kusto queries, documents, routes |
| `scanner.py` | Bounded recursive artifact discovery and decoding |
| `redaction.py` | Deterministic sensitive-value removal |
| `evidence_quality.py` | Deterministic evidence scoring, ratings, and status transitions |
| `router.py` | Deterministic intent-to-agent routing |
| `ollama.py` | Loopback-restricted Ollama HTTP client |
| `orchestrator.py` | Scan, redact, route, execute, validate, summarize |
| `agents/` | Six local agents with narrow responsibilities |
| `voice/` | Microphone capture, whisper.cpp, wake phrase, TTS |
| `integrations/mcp.py` | Typed, feature-flagged, approval-gated MCP boundary |
| `exporter.py` | Defense-in-depth redacted Markdown/JSON export |
| `dashboard.py` | Conversation-first Streamlit portal and report drill-downs |
| `cli.py` | Command-line, push-to-talk, and continuous listening interface |

## Analysis lifecycle

1. A user selects a persistent local evidence context and sends a text or
   approved voice message through the shared conversation.
2. `FileScanner` resolves the path, refuses missing paths, ignores unsupported
   files, does not follow symlinks by default, and enforces file count/size
   limits.
3. `Redactor` processes every document before it enters `AgentContext`.
4. `IntentRouter` maps the redacted instruction to deterministic agents.
5. Log and Azure DevOps agents create structured source-linked findings.
6. Root Cause Analysis creates a clearly labeled evidence-backed hypothesis.
7. Kusto Query produces Validation, Investigation, and Deep-Dive templates.
8. Evidence Validation checks each finding against the redacted file and line;
   invalid references are retained but confidence is capped at 25%.
9. Evidence Quality independently scores the supporting evidence from 0 through
   100 using distinct evidence, independent sources, validation, timestamp
   correlation, and contradiction penalties.
10. A finding progresses through HYPOTHESIS, CORRELATED, VALIDATED, or VERIFIED.
    Root cause confirmation is forbidden unless quality is at least 80 and the
    status is VERIFIED.
11. Customer Response creates a concise draft from validated findings.
12. The portal adds a concise evidence-linked answer to conversation history.
    Follow-ups include up to two recent user requests and rerun against the
    current local evidence context; prior assistant or model text is never
    treated as evidence.
13. If explicitly enabled, Ollama receives only redacted excerpts and findings.
    Its response is supporting notes, not authoritative findings.
14. `ReportExporter` redacts the complete serialized report again.

## Domain invariants

`Finding` uses strict validation and requires:

- non-empty issue
- enumerated severity
- confidence from 0 through 1
- non-empty evidence
- non-empty relative file path
- line number of 1 or greater
- reasoning and recommended action
- producing agent

The evidence validator adds a validation note to every finding. A model cannot
directly create authoritative findings.

`EvidenceQuality` is separate from confidence. Confidence expresses how strongly
an agent believes its interpretation; evidence quality expresses how complete,
independent, validated, time-correlated, and contradiction-free the supporting
record is. The deterministic score is:

- evidence quantity: up to 20 points
- independent sources: up to 25 points
- validation coverage: up to 30 points
- timestamp correlation: 15 points
- contradictions: minus 20 points each, capped at a 60-point penalty

Ratings are Weak (0-39), Moderate (40-59), Strong (60-79), and Verified
(80-100).

## Voice architecture

`MicrophoneRecorder` uses a lazy `sounddevice`/PortAudio input stream, records
16-kHz mono float samples, optionally applies an adaptive local noise gate, and
writes PCM WAV into `.ado_voice_copilot\voice`.

`WhisperCppAdapter` invokes `whisper-cli.exe` without a shell and reads the local
text output. The WAV and transcript sidecar are deleted after processing.

`VoiceController`:

- strips the configured wake phrase if present
- rejects commands missing the phrase when it is required
- provides an immutable transcript preview object
- calls preview, then approval, then execution in that order
- supports a stop event for continuous listening

The Streamlit conversation provides push-to-talk beside text input, with the
same transcript preview and approval ordering. The CLI also provides continuous
listening because a long-running microphone loop is a poor fit for Streamlit's
rerun model.

The wake-dashboard launcher passes its local trigger into Streamlit. The portal
then runs its activation and specialist assembly experience. Evidence selection
uses the native local folder/file picker without sending the selection externally.

## Model boundary

The Ollama client uses the standard library HTTP stack and defaults to loopback.
It queries installed models and selects the first available preferred model:

1. Qwen3 8B
2. Llama 3.1 8B
3. Gemma 3
4. Mistral Small

Remote endpoints require a separate explicit flag. Ollama failure is non-fatal;
the deterministic report remains usable.

## MCP boundary

The project deliberately contains no concrete service client. `MCPGateway`
checks global and per-service flags, redacts request data, asks an application
approval callback, calls a supplied `MCPTransport`, then redacts the response.

This keeps Azure DevOps, Bluebird, Kusto, IcM, and Microsoft Learn authentication
and SDK choices outside the analysis core. Production transports should use
managed identity or an approved credential manager and should implement their
own allowlist, timeout, audit, and least-privilege controls.

## Configuration

`config.yaml` is loaded into strict Pydantic models. Unknown keys fail validation
instead of being silently ignored. A small allowlist of environment overrides is
supported; secrets are not configuration fields.

## Local state

- Source artifacts remain in the user-selected directory.
- Voice scratch files use `.ado_voice_copilot\voice` and are removed after use.
- Reports are written only to the path chosen by the user.
- Streamlit telemetry is disabled.
- No database or cloud persistence is required.

## Extension guidelines

- Add scanner types only after defining bounded parsing and redaction behavior.
- Add deterministic agent findings through the `Finding` model.
- Never make model output the sole source of evidence or line numbers.
- Implement external services behind `MCPTransport`; do not call them from
  agents.
- Preserve the preview/approval ordering for new execution surfaces.
- Add offline tests for every new heuristic and security gate.
