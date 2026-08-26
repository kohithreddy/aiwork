[CmdletBinding(SupportsShouldProcess, ConfirmImpact = "High")]
param(
    [Parameter(Mandatory)]
    [string]$SubscriptionId,

    [Parameter(Mandatory)]
    [string]$ResourceGroup,

    [string]$Location = "eastus",
    [string]$ParametersFile = (Join-Path $PSScriptRoot "parameters.json"),
    [switch]$WhatIf
)

$ErrorActionPreference = "Stop"
$TemplateFile = Join-Path $PSScriptRoot "main.bicep"

if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
    throw "Azure CLI is required for this operator-run script."
}
if (-not (Test-Path $TemplateFile) -or -not (Test-Path $ParametersFile)) {
    throw "Template or parameters file was not found."
}

Write-Host "No application code, logs, or customer data are uploaded by this script."
Write-Host "Review the Bicep, parameters, subscription, and TRiP requirements before continuing."

if (-not $PSCmdlet.ShouldProcess(
    "$SubscriptionId/$ResourceGroup",
    "Validate and deploy Azure Speech, Key Vault, Log Analytics, and Application Insights"
)) {
    return
}

& az account set --subscription $SubscriptionId
if ($LASTEXITCODE -ne 0) { throw "Unable to select the Azure subscription." }

& az group create --name $ResourceGroup --location $Location --only-show-errors | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Unable to create or validate the resource group." }

if ($WhatIf) {
    & az deployment group what-if `
        --resource-group $ResourceGroup `
        --template-file $TemplateFile `
        --parameters "@$ParametersFile"
}
else {
    & az deployment group create `
        --name "ado-voice-copilot-$((Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss'))" `
        --resource-group $ResourceGroup `
        --template-file $TemplateFile `
        --parameters "@$ParametersFile" `
        --only-show-errors
}

if ($LASTEXITCODE -ne 0) {
    throw "Azure deployment command failed."
}
