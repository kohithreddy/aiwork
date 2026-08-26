import {
  agentResultSchema,
  investigationPlanSchema,
  verdictSchema,
  type AgentResult,
  type AgentTask,
  type Finding,
  type InvestigationPlan,
  type Session,
  type Verdict,
} from "../../domain/contracts.js";
import type { SpecialistAgent } from "../agents/specialist-agent.js";
import { EvidenceLedger } from "../../domain/evidence-ledger.js";
import { PolicyEngine, PolicyError } from "../policy/policy-engine.js";
import type { InvestigationResultSink } from "../delivery/investigation-result-sink.js";
import type { InvestigationProgressSink } from "./investigation-progress-sink.js";
import { specialistExecutionProfile } from "../agents/agent-execution-profile.js";

export class Orchestrator {
  constructor(
    private readonly policy: PolicyEngine,
    private readonly agents: Map<AgentTask["agent"], SpecialistAgent>,
    private readonly ledger: EvidenceLedger,
    private readonly resultSink?: InvestigationResultSink,
    private readonly progressSink?: InvestigationProgressSink,
  ) {}

  async execute(session: Session, plan: InvestigationPlan): Promise<Verdict> {
    const validatedPlan = validatePlan(plan);
    const completed = new Set<string>();
    const pending = [...validatedPlan.tasks];
    const results: AgentResult[] = [];
    await this.progressSink?.publish({
      type: "investigation_started",
      investigationId: validatedPlan.investigationId,
      tasks: validatedPlan.tasks,
      occurredAt: new Date().toISOString(),
    });

    while (pending.length > 0) {
      const readyTasks = pending.filter((task) =>
        task.dependsOn.every((dependency) => completed.has(dependency)),
      );
      if (readyTasks.length === 0) {
        throw new Error("INVALID_PLAN: task dependencies cannot be resolved.");
      }

      const readyTaskIds = new Set(readyTasks.map((task) => task.taskId));
      for (let index = pending.length - 1; index >= 0; index--) {
        const task = pending[index];
        if (task && readyTaskIds.has(task.taskId)) {
          pending.splice(index, 1);
        }
      }

      const batchResults = await Promise.all(
        readyTasks.map((task) => this.executeTask(session, task)),
      );
      for (const result of batchResults) {
        for (const finding of result.findings) {
          this.ledger.append(finding);
        }
        results.push(result);
        completed.add(result.taskId);
      }
    }

    session.state = "complete";
    const verdict = composeVerdict(
      validatedPlan.investigationId,
      this.ledger.list(validatedPlan.investigationId),
      results,
    );
    await this.resultSink?.publish(verdict);
    await this.progressSink?.publish({
      type: "verdict_published",
      investigationId: validatedPlan.investigationId,
      verdict,
      occurredAt: new Date().toISOString(),
    });
    return verdict;
  }

  private async executeTask(session: Session, task: AgentTask): Promise<AgentResult> {
    const agent = this.agents.get(task.agent);
    if (!agent) {
      throw new Error(`AGENT_NOT_FOUND: ${task.agent}`);
    }
    if (agent.name !== task.agent) {
      throw new Error(
        `AGENT_ROUTING_MISMATCH: task requires ${task.agent}, registry contains ${agent.name}.`,
      );
    }

    await this.progressSink?.publish({
      type: "task_started",
      investigationId: task.investigationId,
      task,
      occurredAt: new Date().toISOString(),
    });

    let result: AgentResult;
    try {
      this.policy.authorizeTask(session, task);
      result = validateAgentResult(task, await agent.run(task, this.ledger));
    } catch (error) {
      if (!(error instanceof PolicyError) || error.code !== "CAPABILITY_UNAUTHORIZED") {
        throw error;
      }
      result = validateAgentResult(
        task,
        await agent.run(
          { ...task, allowedSources: [], allowedTools: [] },
          this.ledger,
        ),
      );
    }
    await this.progressSink?.publish({
      type: "task_completed",
      investigationId: task.investigationId,
      task,
      occurredAt: new Date().toISOString(),
    });
    return result;
  }
}

function validatePlan(plan: InvestigationPlan): InvestigationPlan {
  const parsed = investigationPlanSchema.parse(plan);
  const taskIds = new Set<string>();

  for (const task of parsed.tasks) {
    const expectedExecution = specialistExecutionProfile(task.agent);
    if (
      !task.execution ||
      task.execution.model !== expectedExecution.model ||
      task.execution.mcpServers.length !== expectedExecution.mcpServers.length ||
      task.execution.mcpServers.some(
        (server, index) => server !== expectedExecution.mcpServers[index],
      )
    ) {
      throw new Error(
        `INVALID_PLAN: task ${task.taskId} has an unapproved model or MCP assignment.`,
      );
    }
    if (task.investigationId !== parsed.investigationId) {
      throw new Error(
        `INVALID_PLAN: task ${task.taskId} belongs to a different investigation.`,
      );
    }
    if (taskIds.has(task.taskId)) {
      throw new Error(`INVALID_PLAN: duplicate task ID ${task.taskId}.`);
    }
    taskIds.add(task.taskId);
  }

  for (const task of parsed.tasks) {
    for (const dependency of task.dependsOn) {
      if (!taskIds.has(dependency) || dependency === task.taskId) {
        throw new Error(
          `INVALID_PLAN: task ${task.taskId} has invalid dependency ${dependency}.`,
        );
      }
    }
  }

  return parsed;
}

function validateAgentResult(task: AgentTask, result: AgentResult): AgentResult {
  const parsed = agentResultSchema.parse(result);
  if (parsed.taskId !== task.taskId) {
    throw new Error(
      `INVALID_AGENT_RESULT: expected task ${task.taskId}, received ${parsed.taskId}.`,
    );
  }

  for (const finding of parsed.findings) {
    if (
      finding.taskId !== task.taskId ||
      finding.investigationId !== task.investigationId ||
      finding.agent !== task.agent
    ) {
      throw new Error(
        `INVALID_AGENT_RESULT: finding ${finding.findingId} is attributed to the wrong task, investigation, or agent.`,
      );
    }
  }

  return parsed;
}

function composeVerdict(
  investigationId: string,
  findings: readonly Finding[],
  results: AgentResult[],
): Verdict {
  const byStatus = (status: Finding["status"]) =>
    findings.filter((finding) => finding.status === status);
  const confidence =
    findings.length === 0
      ? 0
      : findings.reduce((sum, finding) => sum + finding.confidence, 0) / findings.length;
  const blocked = byStatus("access_blocked");

  return verdictSchema.parse({
    investigationId,
    confirmed: byStatus("confirmed"),
    likely: byStatus("likely"),
    unverified: byStatus("unverified"),
    contradicted: byStatus("contradicted"),
    accessBlocked: blocked,
    confidence,
    rationale:
      blocked.length > 0
        ? "Confidence is reduced because one or more required evidence sources were inaccessible."
        : "Confidence reflects the average confidence of traceable synthetic findings.",
    recommendedNextActions: [
      ...new Set(results.flatMap((result) => result.recommendedNextSteps)),
    ],
    customerSafeDraft:
      blocked.length > 0
        ? "The available evidence is incomplete. Additional authorized review is required."
        : "The synthetic investigation completed and the available evidence was consistent.",
    completedAt: new Date().toISOString(),
  });
}
