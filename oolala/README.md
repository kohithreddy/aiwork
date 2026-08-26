# ADO Voice Copilot

ADO Voice Copilot is a local-first Python application for Azure DevOps support
engineers. It recursively scans diagnostic artifacts, removes sensitive values,
runs evidence-based deterministic agents, optionally enriches the result through
a local Ollama model, and produces redacted Markdown/JSON reports.

The application does **not** require Azure OpenAI or OpenAI. External services,
Azure Speech, and MCP integrations are disabled by default.

## Capabilities

- Conversation-first Streamlit portal with local evidence selection,
  specialist controls, report drill-downs, and voice-command approval.
- Offline deterministic agents:
  - Log Analysis
  - Azure DevOps
  - Root Cause Analysis
  - Kusto Query
  - Evidence Validation
  - Customer Response
- Findings always include Issue, Severity, Confidence, Evidence, File, Line
  Number, Reasoning, and Recommended Action.
- Deterministic evidence quality is scored separately from confidence using
  evidence count, independent sources, validation, timestamp correlation, and
  contradiction detection.
- Findings progress through HYPOTHESIS, CORRELATED, VALIDATED, and VERIFIED;
  root cause confirmation requires VERIFIED status and quality of at least 80.
- Three Kusto query depths: Validation, Investigation, and Deep-Dive.
- Recursive `.log`, `.txt`, `.json`, `.xml`, `.yaml`, `.yml`, and `.csv`
  scanning with count, size, symlink, and excluded-folder controls.
- PAT, bearer token, SAS token, secret/key, connection string, email, and
  tenant-ID redaction before model prompts and again during export.
- `whisper.cpp` transcription, silence-based recording, optional `Hey ADO`
  wake phrase, continuous CLI listening, and push-to-talk.
- Transcript preview and explicit approval before any voice command executes.
- Windows `System.Speech` TTS by default; optional gated Azure Speech.
- Typed MCP boundaries for Azure DevOps, Bluebird, Kusto, IcM, and Microsoft
  Learn, with feature flags and per-call approval.

## Security defaults

- Logs are sensitive; other supported files are potentially sensitive.
- Files are read locally and are never uploaded by default.
- Ollama is disabled and restricted to loopback unless explicitly changed.
- MCP is globally disabled, every service is disabled, and approval is required.
- Azure Speech is disabled. Credentials are read only from environment
  variables if it is explicitly enabled.
- Symlinks are not followed.
- Voice WAV files and whisper transcript sidecars are deleted after processing.

See [THREATMODEL.md](THREATMODEL.md) before using production/customer data.

## Prerequisites

- Windows 10/11
- Python 3.11 or newer
- PowerShell 5.1 or PowerShell 7
- Optional: Ollama
- Optional voice: Git, CMake, Visual Studio 2022 Build Tools with **Desktop
  development with C++**, and a working microphone

Install Python if needed:

```powershell
winget install --id Python.Python.3.11 --exact
```

## Application setup

From `F:\agency\oolala`:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\SETUP.ps1
.\RUN.ps1
```

Open the local URL printed by Streamlit. The setup creates `.venv` and installs
the package in editable mode.

Select a local evidence file or folder in **Evidence and specialist context**,
then ask a question in the conversation. Follow-up questions reuse that
evidence selection plus the two most recent user requests, then run the
deterministic investigation pipeline again.
Voice commands enter the same conversation after transcript preview and
explicit approval. Detailed findings, Kusto queries, evidence relationships,
and exportable responses remain available beneath the latest answer.

To keep the portal closed until a local audio trigger is heard, run:

```powershell
.\RUN.ps1 -Mode wake-dashboard
```

The listener activates the dashboard as soon as it hears meaningful local
audio, including one clap or **Wake up ADO**. The listener displays the wake
phrase while it waits. Logzi introduces its capabilities, assembles all six
specialists one at a time, and then opens the conversation.
Audio stays local, temporary recordings are deleted, and `dashboard` mode
remains available as the direct-launch fallback.

Manual equivalent:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m streamlit run src\ado_voice_copilot\dashboard.py
```

## Ollama setup

Install Ollama and the preferred model:

```powershell
winget install --id Ollama.Ollama --exact
# Reopen PowerShell if ollama is not yet on PATH.
ollama pull qwen3:8b
ollama list
```

Or use:

```powershell
.\SETUP.ps1 -InstallOllama
```

The selection order is:

1. `qwen3:8b`
2. `llama3.1:8b`
3. `gemma3`
4. `mistral-small`

Install any fallback with `ollama pull <model>`. Enable enrichment in the
dashboard, set `ollama.enabled: true` in `config.yaml`, or pass
`--enable-ollama`. Ollama remains optional; all tests and core analysis run
without it.

The default endpoint is `http://127.0.0.1:11434`. A non-loopback endpoint is
rejected unless `allow_remote_endpoint: true` is explicitly configured. That
changes the privacy boundary and is not recommended for customer logs.

## whisper.cpp setup

Install build tools:

```powershell
winget install --id Git.Git --exact
winget install --id Kitware.CMake --exact
winget install --id Microsoft.VisualStudio.2022.BuildTools --exact
```

In Visual Studio Installer, add **Desktop development with C++**. Then:

```powershell
Set-Location F:\agency\oolala
New-Item -ItemType Directory -Force tools | Out-Null
git clone https://github.com/ggerganov/whisper.cpp.git tools\whisper.cpp
cmake -S tools\whisper.cpp -B tools\whisper.cpp\build -A x64 -DWHISPER_BUILD_EXAMPLES=ON
cmake --build tools\whisper.cpp\build --config Release
New-Item -ItemType Directory -Force tools\whisper.cpp\models | Out-Null
Invoke-WebRequest `
  -Uri "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin" `
  -OutFile "tools\whisper.cpp\models\ggml-base.en.bin"
```

The automated equivalent is:

```powershell
.\SETUP.ps1 -InstallWhisperCpp
```

Defaults in `config.yaml` point to:

```text
tools\whisper.cpp\build\bin\Release\whisper-cli.exe
tools\whisper.cpp\models\ggml-base.en.bin
```

If your build places `whisper-cli.exe` elsewhere, update
`whisper.executable`.

### Voice modes

Push-to-talk:

```powershell
.\RUN.ps1 -Mode voice -Path C:\Cases\Case123
```

Continuous listening:

```powershell
.\RUN.ps1 -Mode voice-continuous -Path C:\Cases\Case123
```

Continuous mode records one utterance at a time, prints the transcript, and asks
for approval before executing. `--approve-transcript` is available for controlled
automation, but the preview is still printed first.

Wake phrase behavior:

```yaml
whisper:
  wake_phrase: "Hey ADO"
  require_wake_phrase: false
```

When `require_wake_phrase` is true, utterances without the phrase are previewed
but rejected. Push-to-talk remains the fallback.

Portal launch triggers are configured separately:

```yaml
portal_launch:
  wake_phrase: "Wake up ADO"
  activate_on_sound: true
  sound_active_threshold: 0.03
  clap_enabled: true
```

### Silence timeout and noise suppression

`silence_timeout_seconds` ends a recording after speech has stopped.
`max_recording_seconds` provides a hard cap. `noise_suppression` enables a local
adaptive noise gate using the first 0.5 seconds as an ambient estimate, and
`noise_gate_threshold` provides its minimum RMS threshold.

This is a lightweight gate, not acoustic echo cancellation or RNNoise. For noisy
environments, also enable Windows microphone noise suppression/audio
enhancements, use a headset, raise the threshold gradually, and verify transcript
quality before execution.

## Text-to-speech

The default portal narration uses Piper with the local
`en_US-lessac-medium` voice:

```yaml
tts:
  provider: "piper"
  voice_name: "en_US-lessac-medium"
  piper_model: "models\\piper\\en_US-lessac-medium.onnx"
```

Install Piper and download the model during setup:

```powershell
.\.venv\Scripts\python.exe -m pip install "piper-tts>=1.6,<2"
.\.venv\Scripts\python.exe -m piper.download_voices `
  en_US-lessac-medium --download-dir models\piper
```

Windows TTS uses PowerShell and `System.Speech` without cloud access:

```yaml
tts:
  enabled: true
  provider: "windows"
```

OpenAI's `gpt-4o-mini-tts` remains available as an optional online provider.
Set the API key only in the process environment:

```powershell
$env:OPENAI_API_KEY = "set-in-this-process-only"
```

```yaml
tts:
  provider: "openai"
  voice_name: "verse"
  openai_model: "gpt-4o-mini-tts"
```

OpenAI narration is AI-generated and sends already-redacted narration text to
the OpenAI API.

Azure Speech is disabled by default. To opt in:

```powershell
.\.venv\Scripts\python.exe -m pip install -e ".[azure-speech]"
$env:AZURE_SPEECH_REGION = "your-region"
$env:AZURE_SPEECH_KEY = "set-in-this-process-only"
```

Then set:

```yaml
tts:
  provider: "azure"
  voice_name: "en-US-LunaNeural"
  azure_speech_enabled: true
```

Never place the key in `config.yaml`. Enabling Azure Speech sends synthesized
text to Azure; use only approved, already-redacted text.

## CLI

```powershell
.\RUN.ps1 -Mode cli -Path C:\Cases\Case123 `
  -Request "Analyze the pipeline failure and produce Kusto queries"
```

Direct examples:

```powershell
.\.venv\Scripts\ado-voice-copilot.exe C:\Cases\Case123 `
  --request "Analyze logs" `
  --output output\case123.md

.\.venv\Scripts\ado-voice-copilot.exe C:\Cases\Case123 `
  --request "Generate Kusto queries" `
  --format json `
  --output output\case123.json
```

## Configuration

`config.yaml` contains safe runnable defaults. Environment overrides:

| Variable | Purpose |
|---|---|
| `ADO_VOICE_OLLAMA_ENABLED` | Enable local Ollama enrichment |
| `ADO_VOICE_OLLAMA_URL` | Ollama endpoint |
| `ADO_VOICE_MCP_ENABLED` | Global MCP feature flag |
| `ADO_VOICE_AZURE_SPEECH_ENABLED` | Azure Speech feature flag |
| `ADO_VOICE_REQUIRE_WAKE_PHRASE` | Require wake phrase |
| `ADO_VOICE_WAKE_PHRASE` | Change wake phrase |

Do not use environment variables to bypass organizational approvals.

## MCP integration

No external MCP service is called by this repository. `MCPGateway` is a typed
boundary that requires:

1. `mcp.enabled: true`
2. the individual service `enabled: true`
3. an application-owned `MCPTransport`
4. a per-call approval callback returning `true`

Example configuration:

```yaml
mcp:
  enabled: true
  require_approval: true
  services:
    azure_devops: { enabled: true }
    bluebird: { enabled: false }
    kusto: { enabled: false }
    icm: { enabled: false }
    microsoft_learn: { enabled: true }
```

Application-owned adapter example:

```python
from ado_voice_copilot.integrations import MCPGateway, MCPRequest, MCPService

gateway = MCPGateway(
    config.mcp,
    transport=my_org_approved_transport,
    approval_callback=lambda request: show_approval_dialog(request),
)
response = gateway.invoke(MCPRequest(
    service=MCPService.AZURE_DEVOPS,
    tool="get_work_item",
    arguments={"id": 123},
    justification="Validate the approved support case reference",
))
```

Arguments shown to approval and passed to the adapter are redacted. Configure
authentication inside the approved transport via a secure credential provider,
not in request arguments or this repository.

## Agency tooling

“Agency” does not identify one unambiguous runtime package, so this project does
not invent or install a mandatory dependency. ADO Voice Copilot runs without it.
If your organization has an approved Agency installer, provide its reviewed local
script explicitly:

```powershell
.\SETUP.ps1 -AgencyInstallerPath C:\ApprovedTools\Install-Agency.ps1
```

Then connect it through an organization-owned adapter boundary. Do not use an
unverified package merely named `agency`.

## Development and validation

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m compileall -q src tests
.\.venv\Scripts\python.exe -c "import ado_voice_copilot; print(ado_voice_copilot.__version__)"
```

Tests are fully offline and do not require Ollama, whisper.cpp, a microphone,
Azure credentials, or MCP services.

## Project documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — modules, trust boundaries, and flow.
- [THREATMODEL.md](THREATMODEL.md) — assets, threats, mitigations, residual risk.
