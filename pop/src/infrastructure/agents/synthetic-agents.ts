import { createId } from "../../domain/id.js";
import {
  agentResultSchema,
  type AgentResult,
  type AgentTask,
  type Finding,
} from "../../domain/contracts.js";
import type { EvidenceLedger } from "../../domain/evidence-ledger.js";
import type { SpecialistAgent } from "../../application/agents/specialist-agent.js";

export class SyntheticResearchAgent implements SpecialistAgent {
  readonly name = "research" as const;

  async run(task: AgentTask): Promise<AgentResult> {
    if (task.allowedTools.length === 0) {
      return blockedResult(task, "Synthetic documentation capability is not authorized.");
    }

    const finding = makeFinding(task, {
      claim: "The synthetic runbook requires identity pinning before investigation work begins.",
      status: "confirmed",
      sourceReference: "synthetic://docs/runbook/identity",
      evidence: "Runbook section 2 requires a single pinned account and tenant.",
      reasoning: "The source directly states the required session behavior.",
      confidence: 0.98,
      limitations: ["Synthetic documentation only"],
    });

    return completedResult(task, [finding]);
  }
}

export class SyntheticKustoAgent implements SpecialistAgent {
  readonly name = "kusto" as const;

  async run(task: AgentTask): Promise<AgentResult> {
    const query =
      "SyntheticTelemetry | where Timestamp between (ago(24h) .. now()) | summarize Failures=countif(Result == 'Failed') | take 100";

    if (task.allowedTools.length === 0) {
      return agentResultSchema.parse({
        ...blockedResult(task, "Synthetic telemetry capability is not authorized."),
        queriesDesigned: [query],
      });
    }

    const finding = makeFinding(task, {
      claim: "Synthetic telemetry contains three failed operations in the bounded time range.",
      status: "confirmed",
      sourceReference: "synthetic://telemetry/query/phase2-demo",
      evidence: "The deterministic synthetic dataset returned Failures=3.",
      reasoning: "The bounded read-only synthetic query directly produced the aggregate.",
      confidence: 0.96,
      limitations: ["Synthetic telemetry only", "Not representative of production"],
    });

    return agentResultSchema.parse({
      ...completedResult(task, [finding]),
      queriesDesigned: [query],
      queriesExecuted: [query],
    });
  }
}

export class ValidationAgent implements SpecialistAgent {
  readonly name = "validation" as const;

  async run(task: AgentTask, ledger: EvidenceLedger): Promise<AgentResult> {
    const existing = ledger.list(task.investigationId);
    const accessBlocked = existing.filter((finding) => finding.status === "access_blocked");
    const finding = makeFinding(task, {
      claim:
        accessBlocked.length > 0
          ? "The investigation is incomplete because required evidence was access blocked."
          : "All synthetic findings are traceable and no contradictions were detected.",
      status: accessBlocked.length > 0 ? "likely" : "confirmed",
      sourceReference: "ledger://validation",
      evidence: `Validated ${existing.length} ledger finding(s); ${accessBlocked.length} access block(s).`,
      reasoning: "Validation checked source references, freshness, confidence, and limitations.",
      confidence: accessBlocked.length > 0 ? 0.65 : 0.94,
      limitations:
        accessBlocked.length > 0
          ? ["One or more evidence sources were unavailable"]
          : ["Validation covers synthetic evidence only"],
    });

    return completedResult(task, [finding]);
  }
}

function completedResult(task: AgentTask, findings: Finding[]): AgentResult {
  return agentResultSchema.parse({
    taskId: task.taskId,
    status: "completed",
    findings,
    queriesDesigned: [],
    queriesExecuted: [],
    accessBlocks: [],
    assumptions: [],
    recommendedNextSteps: [],
  });
}

function blockedResult(task: AgentTask, reason: string): AgentResult {
  const finding = makeFinding(task, {
    claim: reason,
    status: "access_blocked",
    sourceReference: "capability://manifest",
    evidence: reason,
    reasoning: "The capability manifest does not authorize the required source.",
    confidence: 1,
    limitations: [reason],
  });

  return agentResultSchema.parse({
    taskId: task.taskId,
    status: "access_blocked",
    findings: [finding],
    queriesDesigned: [],
    queriesExecuted: [],
    accessBlocks: [reason],
    assumptions: [],
    recommendedNextSteps: ["Start a new authenticated session with the required authorization."],
  });
}

function makeFinding(
  task: AgentTask,
  input: Pick<
    Finding,
    | "claim"
    | "status"
    | "sourceReference"
    | "evidence"
    | "reasoning"
    | "confidence"
    | "limitations"
  >,
): Finding {
  const now = new Date().toISOString();
  return {
    findingId: createId(),
    investigationId: task.investigationId,
    taskId: task.taskId,
    agent: task.agent,
    sourceTimestamp: now,
    createdAt: now,
    ...input,
  };
}
