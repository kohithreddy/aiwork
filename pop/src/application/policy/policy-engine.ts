import type { AgentTask, Capability, Session } from "../../domain/contracts.js";

export class PolicyError extends Error {
  constructor(
    public readonly code:
      | "SESSION_NOT_READY"
      | "WRITE_PROHIBITED"
      | "CAPABILITY_UNAUTHORIZED"
      | "TOOL_NOT_ALLOWED"
      | "SOURCE_NOT_ALLOWED",
    message: string,
  ) {
    super(`${code}: ${message}`);
  }
}

export class PolicyEngine {
  authorizeTask(session: Session, task: AgentTask): Capability[] | undefined {
    if (session.state !== "ready") {
      throw new PolicyError("SESSION_NOT_READY", "The session is not ready.");
    }

    if (task.allowedTools.some((tool) => isWriteTool(tool))) {
      throw new PolicyError("WRITE_PROHIBITED", "Phase 2 permits read-only tools only.");
    }

    if (task.agent === "validation") {
      if (task.allowedTools.length > 0 || task.allowedSources.length > 0) {
        throw new PolicyError(
          "TOOL_NOT_ALLOWED",
          "The validation agent cannot access external tools or sources.",
        );
      }
      return undefined;
    }

    const capabilities = session.capabilities.filter(
      (capability) =>
        capability.allowedAgents.includes(task.agent) &&
        capability.state === "authorized" &&
        capability.readOnly,
    );
    if (
      capabilities.length === 0 ||
      (task.allowedTools.length === 0 && task.allowedSources.length === 0)
    ) {
      throw new PolicyError(
        "CAPABILITY_UNAUTHORIZED",
        `No read-only capability is authorized for agent ${task.agent}.`,
      );
    }

    for (const tool of task.allowedTools) {
      if (!capabilities.some((capability) => capability.allowedTools.includes(tool))) {
        throw new PolicyError("TOOL_NOT_ALLOWED", `Tool ${tool} is not allowed.`);
      }
    }

    for (const source of task.allowedSources) {
      if (!capabilities.some((capability) => capability.allowedSources.includes(source))) {
        throw new PolicyError("SOURCE_NOT_ALLOWED", `Source ${source} is not allowed.`);
      }
    }

    return capabilities;
  }
}

function isWriteTool(tool: string): boolean {
  return /(?:write|create|update|delete|mutate|execute)/i.test(tool);
}
