# ADO CSS multi-agent orchestrator

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0`
- npm
- GitHub Copilot access and an authenticated Copilot CLI session
- Azure credentials only if the authorized internal Azure/Kusto telemetry tools are used

The application never signs in to or queries a customer Azure DevOps organization. Customer-org evidence must be supplied explicitly by the support engineer as an approved attachment or in the request.

## Fresh-clone setup

1. Run `npm ci` to install the locked, platform-appropriate dependencies.
2. Run `npm run build`.
3. Run `npm start`.

The build validates the local software stack before syntax checks and tests run. Start and development commands repeat this validation.

## MCP initialization

Each agent owns its MCP configuration:

- `ado-css-kusto-agent`: user-supplied diagnostics and authorized internal Azure/Kusto telemetry through Azure MCP. It has no Azure DevOps MCP connection.
- `ado-css-msdocs-agent`: Microsoft Learn remote MCP at its public streamable HTTP endpoint.
- `ado-css-wits-agent`: evidence-only work-item analysis; no MCP server and no customer-organization connection.
- `ado-css-multiagentorchestrator`: synthesis only; no direct MCP server.

When a browser session initializes agents, the application creates each specialist session with its declared MCP servers and validates that every required server reports `connected`. An agent remains offline if any required server cannot start or authenticate.
Automatic MCP configuration discovery is disabled. User-level or workspace-level MCP definitions cannot add an Azure DevOps connection to these sessions.

### Approval alignment

The MCP allowlist was verified on 2026-08-25 against internal Evergreen article 5121779, revision 7:

- **Azure MCP Server** is configured using Microsoft's documented `@azure/mcp@latest` local launch tuple with `tools: ["*"]` enabled.
- **Microsoft Learn MCP Server** is configured at its documented streamable HTTP endpoint, `https://learn.microsoft.com/api/mcp`.
- The approved **Azure DevOps Remote MCP Server** is not needed and is not configured.
- The open-source **Azure DevOps MCP Server** (`@azure-devops/mcp`) is prohibited for customer-data troubleshooting. Runtime and stack validation fail closed if it or any non-allowlisted MCP server is introduced.

Approval status can change. Re-verify the internal article before adding a server or changing an endpoint/package identity; do not infer approval from similar product names.

Never enter customer Azure DevOps credentials, organization names, personal access tokens, or session tokens into this application.
