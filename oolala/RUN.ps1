[CmdletBinding()]
param(
    [ValidateSet("dashboard", "wake-dashboard", "cli", "voice", "voice-continuous")]
    [string]$Mode = "dashboard",
    [string]$Path = ".",
    [string]$Request = "Analyze these Azure DevOps support logs",
    [string]$Config = "config.yaml"
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$Python = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $Python)) {
    throw "Virtual environment not found. Run .\SETUP.ps1 first."
}

switch ($Mode) {
    "dashboard" {
        & $Python -m streamlit run "src\ado_voice_copilot\dashboard.py"
    }
    "wake-dashboard" {
        & $Python -m ado_voice_copilot.portal_launcher --config $Config
    }
    "cli" {
        & $Python -m ado_voice_copilot.cli $Path --request $Request --config $Config
    }
    "voice" {
        & $Python -m ado_voice_copilot.cli $Path --voice --config $Config
    }
    "voice-continuous" {
        & $Python -m ado_voice_copilot.cli $Path --continuous --config $Config
    }
}
