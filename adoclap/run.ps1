[CmdletBinding()]
param(
    [string]$HostAddress = "127.0.0.1",
    [int]$Port = 8765,
    [switch]$Reload
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

$Python = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) {
    throw "Virtual environment not found. Run .\setup.ps1 first."
}

$Arguments = @(
    "-m", "uvicorn", "app.main:app",
    "--host", $HostAddress,
    "--port", $Port.ToString()
)
if ($Reload) {
    $Arguments += "--reload"
}

Write-Host "Starting ADO Voice Copilot at http://${HostAddress}:$Port"
& $Python @Arguments

