import { createId } from "../../domain/id.js";
import {
  investigationPlanSchema,
  type AgentTask,
  type InvestigationPlan,
  type Session,
} from "../../domain/contracts.js";
import { specialistExecutionProfile } from "../agents/agent-execution-profile.js";

export class InvestigationPlanner {
  createPlan(session: Session, question: string, now = new Date()): InvestigationPlan {
    if (!question.trim()) {
      throw new Error("QUESTION_REQUIRED: investigation question cannot be empty.");
    }

    const investigationId = createId();
    const end = now.toISOString();
    const start = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const researchAccess = getAuthorizedAccess(session, "research");
    const kustoAccess = getAuthorizedAccess(session, "kusto");
    const route = routeInvestigationQuestion(question);
    const tasks: AgentTask[] = [];

    if (route.research) {
      tasks.push(
        {
          taskId: "research-1",
          investigationId,
          agent: "research",
          objective: `Find approved documentation evidence relevant to: ${question.trim()}`,
          allowedSources: researchAccess.sources,
          allowedTools: researchAccess.tools,
          timeRange: { start, end },
          dataHandlingConstraints: ["No credentials", "No customer identifiers"],
          expectedOutput: "Traceable documentation findings",
          dependsOn: [],
          execution: specialistExecutionProfile("research"),
        },
      );
    }

    if (route.kusto) {
      tasks.push(
        {
          taskId: "kusto-1",
          investigationId,
          agent: "kusto",
          objective: `Design and evaluate a bounded telemetry query for: ${question.trim()}`,
          allowedSources: kustoAccess.sources,
          allowedTools: kustoAccess.tools,
          timeRange: { start, end },
          dataHandlingConstraints: [
            "Authorized data only",
            "Bounded time range",
            "Maximum 100 rows",
          ],
          expectedOutput: "Designed query and traceable synthetic findings",
          dependsOn: [],
          execution: specialistExecutionProfile("kusto"),
        },
      );
    }

    tasks.push({
      taskId: "validate-1",
      investigationId,
      agent: "validation",
      objective: "Validate findings, freshness, contradictions, and evidence gaps.",
      allowedSources: [],
      allowedTools: [],
      timeRange: { start, end },
      dataHandlingConstraints: ["Use ledger evidence only"],
      expectedOutput: "Evidence quality and contradiction findings",
      dependsOn: tasks.map((task) => task.taskId),
      execution: specialistExecutionProfile("validation"),
    });

    return investigationPlanSchema.parse({
      investigationId,
      question: question.trim(),
      createdAt: now.toISOString(),
      tasks,
      routingRationale: route.rationale,
    });
  }
}

export interface InvestigationRoute {
  research: boolean;
  kusto: boolean;
  rationale: string;
}

const researchTerms = [
  "documentation",
  "docs",
  "learn",
  "wiki",
  "runbook",
  "guidance",
  "code",
  "repository",
  "repo",
  "pull request",
  "pipeline",
  "trigger",
  "yaml",
];

const telemetryTerms = [
  "kusto",
  "kql",
  "telemetry",
  "log",
  "logs",
  "metric",
  "failure",
  "failed",
  "latency",
  "performance",
  "availability",
  "operation",
  "deployment",
  "incident",
];

export function routeInvestigationQuestion(question: string): InvestigationRoute {
  const normalized = question.toLowerCase();
  const research = researchTerms.some((term) => normalized.includes(term));
  const kusto = telemetryTerms.some((term) => normalized.includes(term));

  if (research || kusto) {
    const specialists = [
      research ? "documentation and code research" : undefined,
      kusto ? "telemetry analysis" : undefined,
    ].filter(Boolean);
    return {
      research,
      kusto,
      rationale: `The request requires ${specialists.join(" and ")}.`,
    };
  }

  return {
    research: true,
    kusto: true,
    rationale:
      "The request is ambiguous, so both evidence specialists are assigned before validation.",
  };
}

function getAuthorizedAccess(
  session: Session,
  agent: "research" | "kusto",
): { tools: string[]; sources: string[] } {
  const capabilities = session.capabilities.filter(
    (capability) =>
      capability.state === "authorized" &&
      capability.readOnly &&
      capability.allowedAgents.includes(agent),
  );

  return {
    tools: [...new Set(capabilities.flatMap((capability) => capability.allowedTools))],
    sources: [...new Set(capabilities.flatMap((capability) => capability.allowedSources))],
  };
}
