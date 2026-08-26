[CmdletBinding()]
param(
    [switch]$InstallOllama,
    [switch]$InstallWhisperCpp,
    [string]$AgencyInstallerPath
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
    throw "Python launcher not found. Install Python 3.11+ from https://python.org."
}

& py -3 -c "import sys; assert sys.version_info >= (3, 11), 'Python 3.11+ required'"
if ($LASTEXITCODE -ne 0) {
    throw "Python 3.11 or newer is required."
}

if (-not (Test-Path ".venv\Scripts\python.exe")) {
    & py -3 -m venv .venv
}

$Python = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
& $Python -m pip install --upgrade pip
& $Python -m pip install -e ".[dev]"

$PiperModel = "models\piper\en_US-lessac-medium.onnx"
if (-not (Test-Path $PiperModel)) {
    New-Item -ItemType Directory -Force -Path "models\piper" | Out-Null
    & $Python -m piper.download_voices `
        en_US-lessac-medium --download-dir "models\piper"
}

if ($InstallOllama) {
    $Ollama = Get-Command ollama -ErrorAction SilentlyContinue
    $OllamaExe = if ($Ollama) { $Ollama.Source } else { $null }
    if (-not $Ollama) {
        if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
            throw "winget is required for automatic Ollama installation."
        }
        & winget install --id Ollama.Ollama --exact --accept-package-agreements --accept-source-agreements
        $Candidate = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
        if (Test-Path $Candidate) {
            $OllamaExe = $Candidate
        } else {
            $Ollama = Get-Command ollama -ErrorAction SilentlyContinue
            $OllamaExe = if ($Ollama) { $Ollama.Source } else { $null }
        }
    }
    if (-not $OllamaExe) {
        throw "Ollama installed but is not available in this shell. Reopen PowerShell and run: ollama pull qwen3:8b"
    }
    & $OllamaExe pull qwen3:8b
}

if ($InstallWhisperCpp) {
    foreach ($Tool in @("git", "cmake")) {
        if (-not (Get-Command $Tool -ErrorAction SilentlyContinue)) {
            throw "$Tool is required. Install Git, CMake, and Visual Studio C++ Build Tools."
        }
    }
    if (-not (Test-Path "tools\whisper.cpp\.git")) {
        New-Item -ItemType Directory -Force -Path "tools" | Out-Null
        & git clone https://github.com/ggerganov/whisper.cpp.git "tools\whisper.cpp"
    }
    & cmake -S "tools\whisper.cpp" -B "tools\whisper.cpp\build" -A x64 -DWHISPER_BUILD_EXAMPLES=ON
    & cmake --build "tools\whisper.cpp\build" --config Release
    New-Item -ItemType Directory -Force -Path "tools\whisper.cpp\models" | Out-Null
    $ModelPath = "tools\whisper.cpp\models\ggml-base.en.bin"
    if (-not (Test-Path $ModelPath)) {
        Invoke-WebRequest `
            -Uri "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin" `
            -OutFile $ModelPath
    }
}

if ($AgencyInstallerPath) {
    $Installer = Resolve-Path $AgencyInstallerPath -ErrorAction Stop
    Write-Host "Running the explicitly supplied, organization-approved Agency installer."
    & $Installer
}

Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host "Dashboard: .\RUN.ps1"
Write-Host "CLI:       .\RUN.ps1 -Mode cli -Path .\samples"
