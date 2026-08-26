[CmdletBinding()]
param(
    [string]$PythonCommand = "py",
    [switch]$ForceRecreate
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

function Resolve-Python312 {
    param([string]$Command)

    if ($Command -eq "py") {
        try {
            & py -3.12 -c "import sys; assert sys.version_info[:2] == (3, 12)" 2>$null
            if ($LASTEXITCODE -eq 0) {
                return @("py", "-3.12")
            }
        }
        catch {
        }
    }

    $Resolved = Get-Command $Command -ErrorAction SilentlyContinue
    if ($null -ne $Resolved) {
        & $Resolved.Source -c "import sys; assert sys.version_info[:2] == (3, 12)"
        if ($LASTEXITCODE -eq 0) {
            return @($Resolved.Source)
        }
    }

    throw "Python 3.12 is required. Install it, or pass -PythonCommand with its executable path."
}

$Python = Resolve-Python312 -Command $PythonCommand
if ($ForceRecreate -and (Test-Path ".venv")) {
    Remove-Item -Recurse -Force ".venv"
}

if (-not (Test-Path ".venv\Scripts\python.exe")) {
    if ($Python.Count -eq 2) {
        & $Python[0] $Python[1] -m venv .venv
    }
    else {
        & $Python[0] -m venv .venv
    }
}

& ".venv\Scripts\python.exe" -m pip install --upgrade pip
& ".venv\Scripts\python.exe" -m pip install -r requirements.txt

$Npm = Get-Command npm -ErrorAction SilentlyContinue
if ($null -eq $Npm) {
    throw "Node.js with npm is required to build the TypeScript dashboard."
}
& $Npm.Source install
& $Npm.Source run build

Write-Host ""
Write-Host "Setup complete. Copy .env.example to .env, configure Azure Speech if needed,"
Write-Host "then run .\run.ps1." -ForegroundColor Green

