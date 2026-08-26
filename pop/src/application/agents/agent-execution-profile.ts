import type { AgentTask } from "../../domain/contracts.js";

export type AgentRole =
  | "orchestrator"
  | AgentTask["agent"]
  | "response";

export type ModelId = "gpt-5.6-sol" | "gpt-5.4" | "gpt-5.4-mini";

export type McpServerId =
  | "ado"
  | "azure-mcp"
  | "bluebird-code"
  | "github-mcp-server"
  | "icm"
  | "kusto"
  | "msft-learn"
  | "smart-dri"
  | "workiq";

export interface AgentExecutionProfile {
  role: AgentRole;
  model: ModelId;
  mcpServers: readonly McpServerId[];
  instructions: string;
}

export const agentExecutionProfiles = {
  orchestrator: {
    role: "orchestrator",
    model: "gpt-5.6-sol",
    mcpServers: [],
    instructions:
      "Classify the request, create least-privilege tasks, and never query evidence sources directly.",
  },
  research: {
    role: "research",
    model: "gpt-5.4-mini",
    mcpServers: [
      "msft-learn",
      "ado",
      "github-mcp-server",
      "bluebird-code",
      "workiq",
    ],
    instructions:
      "Collect traceable documentation, code, repository, and organizational evidence using read-only tools.",
  },
  kusto: {
    role: "kusto",
    model: "gpt-5.4",
    mcpServers: ["kusto", "azure-mcp", "smart-dri"],
    instructions:
      "Design bounded read-only telemetry queries and preserve the executed query with every finding.",
  },
  validation: {
    role: "validation",
    model: "gpt-5.6-sol",
    mcpServers: [],
    instructions:
      "Use only the evidence ledger to identify contradictions, gaps, freshness issues, and confidence.",
  },
  response: {
    role: "response",
    model: "gpt-5.6-sol",
    mcpServers: [],
    instructions:
      "Compose a concise user-facing answer using only the validated verdict.",
  },
} as const satisfies Record<AgentRole, AgentExecutionProfile>;

export function specialistExecutionProfile(agent: AgentTask["agent"]) {
  const profile = agentExecutionProfiles[agent];
  return {
    model: profile.model,
    mcpServers: [...profile.mcpServers],
  };
}
