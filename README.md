# aiwork

**MCP servers and evidence-first tooling for Azure DevOps.** Inspect provisioning logs, route read-only requests, and turn diagnostic files into findings people can trace back to the source.

[Explore the projects](#project-directory) · [Watch the walkthroughs](#project-walkthroughs) · [Find MCP tools](#managed-devops-pool-mcp-tool-reference)

## Project directory

| Project | Start here if you need to… |
| --- | --- |
| [Managed DevOps Pool MCP (`MDPMCP`)](./custommcps/Managed%20DevOps%20Pool%20MCP/README.md) | Browse Azure Blob Storage and inspect the provisioning logs for a Managed DevOps Pool. |
| [Agent Orchestrator](./Agent%20Orchestrator/README.md) | Route an Azure DevOps request to a read-only adapter and normalize the result as evidence. |
| [ADO Voice Copilot](./adoclap/README.md) · [v2 onboarding prototype](./adoclap/v2/README.md) | Ask about local diagnostics with push-to-talk and trace findings to a file and line. |
| [Oolala — local diagnostic reports](./oolala/README.md) | Analyze local diagnostic files and export redacted Markdown or JSON reports. |
| [Pop Agent](./pop/) | Frame a support investigation, organize evidence, and show what remains unproven. |
| [Simpson — ADO CSS Orchestrator](./simpson/README.md) | Route approved attachments to specialists and review the resulting findings. |

## Project walkthroughs

Six short illustrations use fictional inputs. They are workflow guides, not live recordings; the captions describe the same flows without motion.

### Managed DevOps Pool MCP

![A fictional pool folder opens, its stdout log is selected, and a bounded preview shows an example provisioning warning.](./docs/showcase/managed-devops-pool-mcp.gif)

Browse the provisioning folder, check the selected blob’s metadata and ETag, then read the smallest log slice needed. [Open setup and permissions](./custommcps/Managed%20DevOps%20Pool%20MCP/README.md).

<details>
<summary><strong>Agent Orchestrator</strong> — Route a read-only Azure DevOps request</summary>

![A project lookup passes through Gateway, Router, and Evidence in sequence.](./docs/showcase/agent-orchestrator.gif)

Accept an `azuredevops.projects.get` request, choose the adapter for that capability, and normalize the result as evidence. [Open the architecture and run guide](./Agent%20Orchestrator/README.md).

</details>

<details>
<summary><strong>ADO Voice Copilot</strong> — Ask a question and trace the answer</summary>

![A push-to-talk waveform accompanies a finding linked to a line in a fictional pipeline log.](./docs/showcase/ado-voice-copilot.gif)

Select local diagnostics, ask a question with push-to-talk, and review the source file and line behind the observation. [Open the project guide](./adoclap/README.md).

</details>

<details>
<summary><strong>Oolala</strong> — Export a redacted diagnostic report</summary>

![Sample local files flow through redaction to Markdown and JSON report exports.](./docs/showcase/oolala.gif)

Scan selected files, redact sensitive values, and export a report as Markdown or JSON. [Open the local Python setup](./oolala/README.md).

</details>

<details>
<summary><strong>Pop Agent</strong> — Separate the observation from the cause</summary>

![An evidence ledger records an observed build queue delay while leaving the cause unknown.](./docs/showcase/pop-agent.gif)

Frame the case, review the evidence ledger, and flag gaps instead of promoting a hypothesis to a verdict. [Browse the investigation workbench](./pop/).

</details>

<details>
<summary><strong>Simpson</strong> — Turn approved evidence into a specialist handoff</summary>

![An approved example log is handed to a specialist and summarized for review without asserting a root cause.](./docs/showcase/simpson.gif)

Start with approved evidence, select the relevant specialist, and review what the evidence supports. [Open the orchestration guide](./simpson/README.md).

</details>

## Managed DevOps Pool MCP tool reference

| Tool ID | Capability |
| --- | --- |
| `check_storage_connection` | Verify read access to the configured Azure Blob container. |
| `list_directory` | Browse one page of folder and file metadata. |
| `get_blob_metadata` | Inspect a selected file’s size, content type, modification time, and ETag. |
| `read_text_blob` | Read a bounded chunk from a supported provisioning log or text file. |

`MDPMCP` is a local Python MCP server over **stdio**, not a hosted endpoint. It uses the operator’s Azure CLI identity for read-only access. Repository access does not grant Azure permissions. Only share log content with an AI client when authorized.

[MCP collection](./custommcps/README.md) · [Server source](./custommcps/Managed%20DevOps%20Pool%20MCP/MDPMCP/server.py) · [Package metadata](./custommcps/Managed%20DevOps%20Pool%20MCP/pyproject.toml)
