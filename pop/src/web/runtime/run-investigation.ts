import {
  EvidenceLedger,
  InvestigationPlanner,
  Orchestrator,
  PolicyEngine,
  SyntheticKustoAgent,
  SyntheticResearchAgent,
  ValidationAgent,
  bootstrapSession,
  type AgentTask,
  type InvestigationPlan,
  type InvestigationProgressEvent,
  type Session,
  type SpecialistAgent,
  type Verdict,
} from "../../index.js";

export interface InvestigationRun {
  session: Session;
  plan: InvestigationPlan;
  verdict: Verdict;
}

export async function runInvestigation(
  question: string,
  onProgress: (event: InvestigationProgressEvent) => void,
): Promise<InvestigationRun> {
  const session = await bootstrapSession(
    {
      accountId: "synthetic-user",
      displayName: "Synthetic Support Engineer",
      tenantId: "synthetic-tenant",
      authenticationSource: "browser-demo",
    },
    [
      {
        id: "synthetic-research",
        configured: true,
        readOnly: true,
        allowedAgents: ["research"],
        allowedTools: ["synthetic.search"],
        allowedSources: ["synthetic://docs"],
        probe: async () => ({
          state: "authorized",
          detail: "Synthetic documentation probe succeeded.",
        }),
      },
      {
        id: "synthetic-kusto",
        configured: true,
        readOnly: true,
        allowedAgents: ["kusto"],
        allowedTools: ["synthetic.query"],
        allowedSources: ["synthetic://telemetry"],
        probe: async () => ({
          state: "authorized",
          detail: "Synthetic telemetry probe succeeded.",
        }),
      },
    ],
  );

  const plan = new InvestigationPlanner().createPlan(session, question);
  const agents = new Map<AgentTask["agent"], SpecialistAgent>([
    ["research", withDelay(new SyntheticResearchAgent(), 850)],
    ["kusto", withDelay(new SyntheticKustoAgent(), 1100)],
    ["validation", withDelay(new ValidationAgent(), 650)],
  ]);
  const orchestrator = new Orchestrator(
    new PolicyEngine(),
    agents,
    new EvidenceLedger(),
    undefined,
    {
      publish: async (event) => {
        onProgress(event);
      },
    },
  );

  const verdict = await orchestrator.execute(session, plan);
  return { session, plan, verdict };
}

function withDelay(agent: SpecialistAgent, delay: number): SpecialistAgent {
  return {
    name: agent.name,
    run: async (task, ledger) => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      return agent.run(task, ledger);
    },
  };
}
