# Oolala Project Handoff

## Purpose

Oolala, packaged as `ado-voice-copilot`, is a Windows-first, local-first
investigation application for Azure DevOps support engineers. It scans local
diagnostic artifacts, removes sensitive values, runs deterministic analysis
agents, generates evidence-linked findings and Kusto queries, and produces
redacted customer and engineering reports.

This document is intended to be portable context for another engineering or AI
tool to review the current application and recommend compatible addons.

## Current State

- Local dashboard: `http://127.0.0.1:8501`
- Dashboard framework: Streamlit
- Dashboard is intentionally bound to loopback rather than all network
  interfaces.
- Streamlit usage telemetry is disabled.
- Streamlit's deployment control is hidden using minimal toolbar mode.
- The original cinematic command-center dashboard is restored.
- Automated test status: 42 tests passing.
- Azure DevOps showcase project:
  `https://dev.azure.com/KohithFS/agenticcsip`
- Azure DevOps team: `oolala`
- Team area path: `agenticcsip\oolala`
- The Oolala backlog contains 65 team-scoped work items with a complete
  Epic-to-Task/Bug hierarchy.
- The reviewed Azure Container Apps hostname returned:
  `404 - This Container App is stopped or does not exist`.

## Work Completed

### Application validation

- Located the Python project and existing pytest configuration.
- Checked application, tests, configuration, and PowerShell launch scripts for
  obvious hard-coded credential assignments.
- Ran tests with common credential environment variables removed from the test
  process.
- Confirmed the complete suite passes.
- Confirmed the local Streamlit endpoint returns HTTP 200.

### Azure DevOps showcase governance

The `agenticcsip` project now contains a dedicated `oolala` team with the
default area path `agenticcsip\oolala`.

The team backlog contains:

| Work item type | Count |
|---|---:|
| Epic | 3 |
| Feature | 8 |
| User Story | 16 |
| Task | 32 |
| Bug | 6 |
| **Total** | **65** |

All work items are assigned to the Oolala area, and every task has a valid
parent and sprint assignment. The following dated iterations are assigned to
the team:

| Iteration | Dates |
|---|---|
| Oolala Sprint 1 - Foundation | August 3-16, 2026 |
| Oolala Sprint 2 - Intelligence | August 17-30, 2026 |
| Oolala Sprint 3 - Experience | August 31-September 13, 2026 |
| Oolala Sprint 4 - Integration | September 14-27, 2026 |

Task planning metadata was validated and updated:

- 30 code-backed tasks are Closed.
- Task 2370, the approved Azure DevOps MCP transport adapter, is Active.
- Task 2371, per-call approval and MCP audit tests, remains New.
- All tasks have an owner, Activity, Original Estimate, and appropriate
  Completed Work or Remaining Work.
- Total task plan: 159 hours, 148 completed, 11 remaining.

An `Oolala Command Center` dashboard container was created in Azure DevOps.
Dashboard widget creation and layout are not exposed through the configured
MCP tools, so widget composition remains a manual Azure DevOps UI step.

### Secure local hosting

- The first Streamlit launch bound to all interfaces and advertised network and
  external URLs.
- That process was stopped.
- The dashboard was restarted with:

  ```powershell
  $env:STREAMLIT_SERVER_ADDRESS = "127.0.0.1"
  $env:STREAMLIT_SERVER_HEADLESS = "true"
  .\RUN.ps1
  ```

- The resulting endpoint is available only through:

  ```text
  http://127.0.0.1:8501
  ```

### Streamlit configuration

`.streamlit\config.toml` currently provides:

- dark base theme defaults
- disabled usage statistics
- headless server mode
- 1 MB upload limit
- polling file watcher
- minimal client toolbar to remove the Deploy control

### Dashboard experience

The dashboard was enhanced from a static dark interface into a coordinated
light/dark cinematic command center. It now includes:

- theme-specific page, sidebar, panel, control, finding, badge, and status
  colors
- subtle animated signal sweep
- background grid
- glowing local-status indicator
- responsive metric hover states
- command interface card
- live phase cards and progress bar
- reduced-motion support
- final review banner

The visual language is original and should not use copyrighted character names,
logos, audio, clips, or proprietary movie assets.

### Live pipeline phases

`CopilotOrchestrator.analyze()` now accepts an optional progress callback:

```python
progress_callback: Callable[[str, str, int], None]
```

The callback reports actual execution phases:

| Progress | Pipeline phase | Dashboard identity |
|---:|---|---|
| 8% | Evidence intake | Pathfinder online |
| 18% | Privacy shield | Cipher Guard online |
| 27% | Command routing | Nexus routing |
| 38% | Log Analysis | Trace Sentinel arrived |
| 50% | Azure DevOps | Pipeline Warden arrived |
| 62% | Root Cause Analysis | Causality Engine arrived |
| 72% | Kusto Query | Telemetry Navigator arrived |
| 82% | Evidence validation | Verity Core arrived |
| 90% | Response synthesis | Briefing Forge arrived |
| 95% | Optional local model review | Local Oracle online |
| 100% | Mission review | Command review ready |

These are not simulated loading labels. They are emitted immediately before the
corresponding real application stage runs.

## Installed Environment

The following were detected in the working environment:

| Component | Detected version or state |
|---|---|
| Python | 3.14.6 |
| Pydantic | 2.13.4 |
| PyYAML | 6.0.3 |
| Streamlit | 1.60.0 |
| NumPy | 2.5.1 |
| sounddevice | 0.5.5 |
| pytest | 9.1.1 |
| Git | 2.55.0.windows.3 |
| CMake | 4.4.1 |
| Ollama | Installed |
| Ollama model | `qwen3:8b`, approximately 5.2 GB |
| whisper.cpp executable | Present |
| whisper.cpp model | `ggml-base.en.bin` present |

The application virtual environment is:

```text
F:\agency\oolala\.venv
```

## Setup and Launch

### Standard setup

From PowerShell:

```powershell
Set-Location F:\agency\oolala
Set-ExecutionPolicy -Scope Process Bypass
.\SETUP.ps1
```

The setup script:

1. Requires the Python launcher and Python 3.11 or newer.
2. Creates `.venv` when missing.
3. Upgrades pip.
4. Installs the project in editable mode with development dependencies.
5. Optionally installs Ollama and pulls `qwen3:8b`.
6. Optionally builds whisper.cpp and downloads its English base model.
7. Can run an explicitly supplied organization-approved Agency installer.

### Safe local dashboard launch

Preferred launch:

```powershell
Set-Location F:\agency\oolala
$env:STREAMLIT_SERVER_ADDRESS = "127.0.0.1"
$env:STREAMLIT_SERVER_HEADLESS = "true"
.\RUN.ps1
```

Open:

```text
http://127.0.0.1:8501
```

### CLI analysis

```powershell
.\RUN.ps1 -Mode cli `
  -Path "C:\Cases\Case123" `
  -Request "Analyze the pipeline failure and produce Kusto queries"
```

### Push-to-talk

```powershell
.\RUN.ps1 -Mode voice -Path "C:\Cases\Case123"
```

### Continuous voice

```powershell
.\RUN.ps1 -Mode voice-continuous -Path "C:\Cases\Case123"
```

### Test validation

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Expected current result:

```text
42 passed
```

## Architecture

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

Optional external boundaries:

```text
Application
  -> MCPGateway
  -> explicit approval callback
  -> organization-owned MCPTransport
  -> external service

Application
  -> optional Azure Speech adapter
  -> Azure Speech
```

## Main Modules

| Path | Responsibility |
|---|---|
| `src\ado_voice_copilot\dashboard.py` | Streamlit command-center dashboard loader |
| `src\ado_voice_copilot\cli.py` | CLI, voice, continuous listening, report execution |
| `src\ado_voice_copilot\config.py` | Strict validated configuration and approved environment overrides |
| `src\ado_voice_copilot\domain.py` | Findings, reports, documents, routes, severities, Kusto levels |
| `src\ado_voice_copilot\scanner.py` | Bounded recursive local artifact scanning |
| `src\ado_voice_copilot\redaction.py` | Deterministic sensitive-value redaction |
| `src\ado_voice_copilot\evidence_quality.py` | Independent 0-100 evidence scoring, ratings, and status transitions |
| `src\ado_voice_copilot\router.py` | Intent recognition and deterministic agent routing |
| `src\ado_voice_copilot\orchestrator.py` | Complete analysis lifecycle and progress events |
| `src\ado_voice_copilot\ollama.py` | Optional loopback-restricted local model client |
| `src\ado_voice_copilot\exporter.py` | Defense-in-depth Markdown and JSON export |
| `src\ado_voice_copilot\agents\log_analysis.py` | Log-pattern analysis |
| `src\ado_voice_copilot\agents\azure_devops.py` | Azure DevOps-specific diagnostics |
| `src\ado_voice_copilot\agents\root_cause.py` | Evidence-backed root-cause hypothesis |
| `src\ado_voice_copilot\agents\kusto.py` | Validation, investigation, and deep-dive KQL templates |
| `src\ado_voice_copilot\agents\evidence.py` | Source file and line validation |
| `src\ado_voice_copilot\agents\customer_response.py` | Customer response, LQR, and engineering notes |
| `src\ado_voice_copilot\voice\microphone.py` | Local microphone recording |
| `src\ado_voice_copilot\voice\whisper.py` | Local whisper.cpp transcription |
| `src\ado_voice_copilot\voice\controller.py` | Wake phrase, preview, approval, and execution order |
| `src\ado_voice_copilot\voice\tts.py` | Windows TTS and optional Azure Speech |
| `src\ado_voice_copilot\integrations\mcp.py` | Approval-gated, fail-closed integration boundary |

## Analysis Lifecycle

1. The operator selects a local evidence path.
2. The operator enters an investigation command.
3. `FileScanner` discovers supported files within configured limits.
4. `Redactor` removes sensitive values before agent processing.
5. `IntentRouter` selects relevant deterministic agents.
6. Log Analysis extracts source-linked failure evidence.
7. Azure DevOps analysis recognizes platform-specific conditions.
8. Root Cause Analysis produces an evidence-backed hypothesis.
9. Kusto Query generates three levels of investigation query.
10. Evidence Validation checks source files and line references.
11. Evidence Quality scores evidence count, independent sources, validation,
    timestamp correlation, and contradictions separately from confidence.
12. Findings transition through HYPOTHESIS, CORRELATED, VALIDATED, or VERIFIED.
13. Root cause confirmation requires quality of at least 80 and VERIFIED status.
14. Customer Response creates customer, LQR, and engineering drafts.
15. Optional Ollama enrichment receives redacted evidence only.
16. `AnalysisReport` is assembled.
17. `ReportExporter` redacts the serialized output again.
18. The dashboard transitions to mission review.

## Data and Domain Model

Every authoritative finding requires:

- issue
- enumerated severity
- confidence from 0 to 1
- evidence
- relative source file
- line number
- reasoning
- recommended action
- producing agent
- evidence validation notes

Model output cannot directly create authoritative findings. Deterministic
findings remain the system of record.

## Supported Inputs

The scanner currently supports:

- `.log`
- `.txt`
- `.json`
- `.xml`
- `.yaml`
- `.yml`
- `.csv`

Default constraints:

- maximum 500 files
- maximum 5 MB per file
- symlinks are not followed
- common build, dependency, VCS, and cache directories are excluded

## Outputs

The application can produce:

- interactive findings
- root-cause hypothesis
- validation Kusto query
- investigation Kusto query
- deep-dive Kusto query
- customer update
- LQR draft
- engineering notes
- redacted Markdown report
- redacted JSON report
- optional spoken concise summary

## Security and Privacy Posture

Security defaults:

- local files are never uploaded by the core application
- all scanned documents are treated as sensitive by default
- redaction occurs before agent and model processing
- output is redacted again before export
- Ollama is disabled by default
- Ollama defaults to loopback
- non-loopback Ollama requires an explicit override
- the MCP gateway fails closed when no application-owned transport is present
- every MCP request requires an approval callback
- MCP requires explicit per-call approval
- Azure Speech is disabled by default
- secrets are read from environment variables rather than configuration files
- Streamlit telemetry is disabled
- dashboard hosting is restricted to loopback for local use
- evidence rendered in custom HTML is escaped
- voice transcripts require preview before execution
- temporary voice audio and transcript files are deleted after processing

Important residual risks:

- pattern-based redaction cannot detect every proprietary secret format
- generated findings still require engineer review
- enabling remote services changes the trust boundary
- customer logs should use approved retention and NTFS access controls
- operators must not enter credentials into the command field
- exports must be reviewed before sharing

## Configuration Defaults

`config.yaml` currently enables the MCP feature and all listed service flags:

```yaml
ollama:
  enabled: false
  base_url: "http://127.0.0.1:11434"
  allow_remote_endpoint: false

tts:
  provider: "windows"
  azure_speech_enabled: false

mcp:
  enabled: true
  require_approval: true
  services:
    azure_devops: { enabled: true }
    bluebird: { enabled: true }
    kusto: { enabled: true }
    icm: { enabled: true }
    microsoft_learn: { enabled: true }
```

These flags do not make MCP operational. The application still has no concrete
transport, dashboard approval callback, or runtime gateway wiring. The default
`DisabledMCPTransport` raises an error rather than performing an external
action. Disable service flags that are not explicitly required to preserve
least privilege.

The only supported environment overrides are explicit application feature
settings. Secrets are not part of the Pydantic configuration schema.

## Test Coverage

Existing tests cover:

- scanner behavior and limits
- sensitive-value redaction
- intent routing
- offline orchestration
- live orchestration progress events
- Kusto output structure
- evidence-linked finding validation
- optional Ollama behavior
- MCP gates and approval requirements
- voice workflow

## Known Constraints

- The dashboard uses Streamlit's rerun model rather than a persistent frontend
  state engine.
- Continuous microphone listening remains CLI-only.
- There is no concrete Azure DevOps, Kusto, IcM, Bluebird, Microsoft Learn, or
  other MCP transport in the application.
- The Azure DevOps MCP transport and its complete approval/audit test coverage
  remain the only open implementation tasks in the current Oolala task plan.
- Azure DevOps dashboard widgets and saved queries cannot currently be managed
  through the configured MCP tool surface.
- There is no database or cloud persistence layer.
- Authentication and multi-user authorization are not implemented because the
  current dashboard is intended for local loopback use.
- The existing analysis agents are heuristic and deterministic rather than
  full semantic reasoning engines.
- No production deployment definition is currently documented here.
- The previously checked Azure Container Apps URL had no active serving app.
- A PAT-like credential was observed in an unrelated Azure DevOps project
  description during project discovery. It must be revoked and removed; the
  credential value is intentionally not included in this handoff.

## Addon Design Rules

Any proposed addon should:

1. Preserve local-first operation by default.
2. Never expose secrets during installation, startup, execution, logging, or
   error handling.
3. Follow applicable Microsoft security, privacy, identity, accessibility, and
   engineering guidance.
4. Put external calls behind explicit feature flags and approval gates.
5. Prefer managed identity or an approved credential manager over static keys.
6. Redact outbound requests and inbound responses.
7. Preserve evidence-to-file-and-line traceability.
8. Keep model output advisory rather than authoritative.
9. Add bounded resource limits, timeouts, allowlists, and audit records.
10. Add offline tests for new deterministic behavior and security gates.
11. Avoid copyrighted character names, logos, audio, video, or visual assets.
12. Keep light/dark accessibility, readable contrast, and reduced-motion
    support.

## Candidate Addon Areas

These are review areas, not pre-approved implementation decisions:

- Microsoft Entra ID authentication for an approved remote deployment
- managed-identity Azure DevOps transport
- read-only Azure DevOps pipeline/build/work-item enrichment
- approved Kusto query execution with query preview and confirmation
- IcM incident context enrichment
- Microsoft Learn citation retrieval
- pluggable local parsers for ZIP, EVTX, HAR, TRX, and pipeline artifacts
- timeline and correlation visualization
- finding deduplication and grouping
- case comparison against a local, approved knowledge base
- report history with encrypted local persistence
- signed audit trail for approvals and external actions
- SBOM, dependency vulnerability scanning, and package provenance validation
- accessibility review and keyboard navigation improvements
- Playwright dashboard end-to-end tests
- configurable organization branding without third-party copyrighted assets
- extension SDK for new deterministic agents

Each addon must be separately threat-modeled before implementation.

## Prompt for Another Tool

The following prompt can be supplied with this file:

> Review the attached Oolala project handoff. Recommend high-value addons that
> fit the existing architecture. For every recommendation, provide the user
> value, affected modules, architecture changes, dependencies, Microsoft
> guidance that should be followed, secret and data-exposure risks,
> authentication approach, approval gates, offline fallback, test strategy,
> implementation complexity, and phased rollout plan. Preserve local-first
> behavior, evidence traceability, strict redaction, loopback-safe defaults, and
> deterministic findings. Do not recommend embedding credentials, bypassing
> approvals, exposing Streamlit publicly without authentication, or using
> copyrighted movie assets.

## Important Source Documents

- `README.md`
- `ARCHITECTURE.md`
- `THREATMODEL.md`
- `config.yaml`
- `pyproject.toml`
- `.streamlit\config.toml`
- `SETUP.ps1`
- `RUN.ps1`
- `src\ado_voice_copilot\`
- `tests\`
