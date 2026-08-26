# ADO Voice Copilot

ADO Voice Copilot is a local-first engineering assistant that scans local diagnostic
files, identifies evidence-backed failure signals, generates investigation artifacts,
and offers explicit push-to-talk controls backed only by the Azure Speech SDK.

It does **not** execute Kusto queries, deploy infrastructure, send logs to MCP providers,
or invent findings. When the available files do not support a conclusion, reports say
**Insufficient evidence**.

## Features

- Recursive `.log`, `.txt`, `.json`, `.xml`, `.yaml`, `.yml`, and `.csv` scanning with
  count, per-file size, total-size, and exclusion limits.
- Sanitized evidence with source file and line number.
- Exception, stack trace, authentication, network, timeout, HTTP, Azure DevOps, and
  pipeline failure detection.
- Structured severity, confidence, reasoning, potential root cause, and actions.
- Parameterized Kusto templates grouped into validation, investigation, and follow-up;
  templates are never executed.
- RCA Summary, LQR, customer update, internal notes, and a separate concise
  voice-safe summary.
- Agency CLI executable detection, safe help/version probing, command discovery,
  allowlisted argument-vector invocation, timeout, capture, and JSON parsing.
- MCP provider registry stubs disabled by default, with per-provider approval gates.
- Responsive dashboard with dark/light mode and explicit command preview/cancellation.
- Strict TypeScript browser client with typed API contracts, command palette, keyboard
   navigation, copy/export actions, and accessible status notifications.

## Quick start

Prerequisite: Python 3.12 on Windows.

```powershell
.\setup.ps1
Copy-Item .env.example .env
.\run.ps1
```

Open <http://127.0.0.1:8765>. The service binds to loopback by default.

### Azure Speech configuration

Set these in `.env`; never commit the file:

```text
ADO_AZURE_SPEECH_KEY=<secret>
ADO_AZURE_SPEECH_REGION=<region>
```

An endpoint can be supplied with `ADO_AZURE_SPEECH_ENDPOINT`. Speech recognition and
synthesis use `azure-cognitiveservices-speech`; ElevenLabs and browser speech services
are not used.

## Voice limitations

Browser-grade, always-on wake-word recognition is intentionally not claimed. The browser
cannot provide a portable Azure Speech custom keyword recognizer without platform-specific
native packaging, and continuous background microphone capture would weaken privacy.

The dashboard therefore uses a credible explicit flow:

1. Hold **Push to talk**.
2. The browser captures mono PCM WAV with requested echo cancellation, automatic gain,
   and noise suppression.
3. Release to send that one recording to the local FastAPI backend.
4. Azure Speech performs one-shot recognition with configurable initial/end silence
   timeouts.
5. The backend validates the `Hey ADO` phrase and returns a command preview.
6. Nothing runs until the user selects **Run command**; **Cancel** aborts a pending request.

Only the explicitly generated `voice_safe_summary` may be sent to synthesis. The backend
blocks text containing recognized secrets, customer identifiers, or local paths, then
redacts and truncates the final spoken text.

## Configuration

Settings use the `ADO_` prefix. Important values:

| Setting | Default | Purpose |
|---|---:|---|
| `ADO_WORKSPACE_ROOT` | current directory | Hard boundary for scans |
| `ADO_SCAN_MAX_FILES` | `500` | Maximum supported files |
| `ADO_SCAN_MAX_FILE_BYTES` | `5242880` | Per-file limit |
| `ADO_SCAN_MAX_TOTAL_BYTES` | `52428800` | Total scan limit |
| `ADO_SPEECH_INITIAL_SILENCE_TIMEOUT_MS` | `5000` | Start-of-speech timeout |
| `ADO_SPEECH_END_SILENCE_TIMEOUT_MS` | `1200` | End-of-phrase timeout |
| `ADO_AGENCY_EXECUTABLE` | auto-detect | Optional Agency executable |
| `ADO_MCP_ENABLED` | `false` | Global MCP feature flag |

Comma-separated values are accepted for extension and approved-provider environment
settings. Scans cannot escape the configured workspace root.

## API overview

- `GET /api/health`
- `GET /api/config/public`
- `POST /api/scan`
- `POST /api/analyze`
- `POST /api/intent/preview`
- `GET /api/agency/status`
- `POST /api/agency/invoke`
- `GET /api/mcp/providers`
- `POST /api/mcp/providers/{name}/enable`
- `POST /api/voice/transcribe` (WAV upload)
- `POST /api/voice/synthesize` (explicit voice-safe text only)

Interactive API documentation is at `/docs`.

## Agency CLI behavior

The adapter does not assume command names. It searches an explicit configured path or
the candidates `agency` and `agency-cli`, safely probes `--version` and `--help`, parses
the help command section, and allowlists only discovered commands. Invocation uses
`subprocess.run()` with an argv list, `shell=False`, a workspace working directory,
timeout, output cap, and optional structured JSON parsing.

## MCP policy

MCP is code-complete only as a registry/guardrail stub; there is no provider transport
and no external log transmission. Before any future MCP customer-data use, the product
must display:

> Verify current TRiP approval requirements before use.

See [MCP_APPROVAL_CHECKLIST.md](MCP_APPROVAL_CHECKLIST.md).

## Development and validation

```powershell
 npm run check
 npm run build
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m compileall -q app tests
```

TypeScript source lives in `app/frontend`; `npm run build` emits browser modules to
`app/static`. The generated JavaScript is committed so production startup does not require
Node.js. Use `npm run watch` while iterating on the dashboard.

Tests use temporary local fixtures and mocks. They make no Azure, ADO, Kusto, MCP, or
Agency network calls.

## Implementation plan

1. **Local boundary and schemas** — define typed settings, API models, path containment,
   redaction, and compliance gates.
2. **Evidence pipeline** — recursively scan bounded files; run modular log and ADO
   detectors; validate every finding against its source line.
3. **Engineering outputs** — derive cautious RCA hypotheses, parameterized Kusto
   templates, and audience-specific reports.
4. **Optional adapters** — discover the Agency CLI and integrate Azure Speech with
   explicit push-to-talk; keep MCP transport absent and disabled.
5. **Operator experience** — expose FastAPI endpoints and a responsive dashboard with
   preview, cancel, voice-safe playback, and clear integration status.
6. **Assurance** — test boundaries, redaction, evidence validation, no-findings behavior,
   adapter allowlisting, API behavior, and compileability.

## Infrastructure

`infra/main.bicep` describes Azure Speech, Key Vault, Log Analytics, and Application
Insights only. `infra/deploy.ps1` is an explicit operator-run deployment helper. This
project does not invoke Azure CLI automatically.

