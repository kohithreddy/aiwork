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
  type SpecialistAgent,
} from "../index.js";

const session = await bootstrapSession(
  {
    accountId: "synthetic-user",
    displayName: "Synthetic Support Engineer",
    tenantId: "synthetic-tenant",
    authenticationSource: "phase2-test-harness",
  },
  [
    {
      id: "synthetic-research",
      configured: true,
      readOnly: true,
      allowedAgents: ["research"],
      allowedTools: ["synthetic.search"],
      allowedSources: ["synthetic://docs"],
      probe: async () => ({ state: "authorized", detail: "Synthetic read probe succeeded." }),
    },
    {
      id: "synthetic-kusto",
      configured: true,
      readOnly: true,
      allowedAgents: ["kusto"],
      allowedTools: ["synthetic.query"],
      allowedSources: ["synthetic://telemetry"],
      probe: async () => ({ state: "authorized", detail: "Synthetic read probe succeeded." }),
    },
  ],
);

const plan = new InvestigationPlanner().createPlan(
  session,
  "Why did the synthetic operation fail?",
);
const ledger = new EvidenceLedger();
const orchestrator = new Orchestrator(
  new PolicyEngine(),
  new Map<AgentTask["agent"], SpecialistAgent>([
    ["research", new SyntheticResearchAgent()],
    ["kusto", new SyntheticKustoAgent()],
    ["validation", new ValidationAgent()],
  ]),
  ledger,
);

const verdict = await orchestrator.execute(session, plan);
console.log(JSON.stringify({ session, plan, verdict }, null, 2));
