import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  EvidenceLedger,
  InvestigationPlanner,
  Orchestrator,
  PolicyEngine,
  PolicyError,
  SyntheticKustoAgent,
  SyntheticResearchAgent,
  ValidationAgent,
  agentExecutionProfiles,
  assertPinnedIdentity,
  bootstrapSession,
  type AgentTask,
  type CapabilityProbe,
  type InvestigationResultSink,
  type InvestigationProgressEvent,
  type Session,
  type SpecialistAgent,
  type Verdict,
} from "../../src/index.js";

async function createSession(
  kustoState: "authorized" | "configured_inaccessible" = "authorized",
): Promise<Session> {
  const probes: CapabilityProbe[] = [
    {
      id: "synthetic-research",
      configured: true,
      readOnly: true,
      allowedAgents: ["research"],
      allowedTools: ["synthetic.search"],
      allowedSources: ["synthetic://docs"],
      probe: async () => ({ state: "authorized", detail: "Read probe succeeded." }),
    },
    {
      id: "synthetic-kusto",
      configured: true,
      readOnly: true,
      allowedAgents: ["kusto"],
      allowedTools: ["synthetic.query"],
      allowedSources: ["synthetic://telemetry"],
      probe: async () => ({
        state: kustoState,
        detail:
          kustoState === "authorized"
            ? "Read probe succeeded."
            : "Access denied by the synthetic source.",
      }),
    },
  ];

  return bootstrapSession(
    {
      accountId: "account-1",
      displayName: "Test Engineer",
      tenantId: "tenant-1",
      authenticationSource: "test",
    },
    probes,
  );
}

function createOrchestrator(ledger = new EvidenceLedger()): Orchestrator {
  return new Orchestrator(
    new PolicyEngine(),
    new Map<AgentTask["agent"], SpecialistAgent>([
      ["research", new SyntheticResearchAgent()],
      ["kusto", new SyntheticKustoAgent()],
      ["validation", new ValidationAgent()],
    ]),
    ledger,
  );
}

describe("Phase 2 synthetic investigation", () => {
  it("plans, delegates, correlates, and completes without production access", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Why did the pipeline operation fail?",
    );
    const verdict = await createOrchestrator().execute(session, plan);

    expect(plan.tasks.map((task) => task.agent)).toEqual([
      "research",
      "kusto",
      "validation",
    ]);
    expect(verdict.confirmed).toHaveLength(3);
    expect(verdict.accessBlocked).toHaveLength(0);
    expect(verdict.confidence).toBeGreaterThan(0.9);
    expect(session.state).toBe("complete");
    expect(
      verdict.confirmed.every((finding) => finding.sourceReference.startsWith("synthetic") ||
        finding.sourceReference.startsWith("ledger")),
    ).toBe(true);
  });

  it("keeps configured and authorized capability states separate", async () => {
    const session = await createSession("configured_inaccessible");
    const plan = new InvestigationPlanner().createPlan(session, "Check telemetry.");
    const verdict = await createOrchestrator().execute(session, plan);

    expect(verdict.accessBlocked).toHaveLength(1);
    expect(verdict.likely).toHaveLength(1);
    expect(verdict.rationale).toContain("inaccessible");
  });

  it("assigns only Kusto and validation for a telemetry-only request", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(session, "Check telemetry.");

    expect(plan.tasks.map((task) => task.agent)).toEqual(["kusto", "validation"]);
    expect(plan.tasks[0]?.execution).toEqual({
      model: "gpt-5.4",
      mcpServers: ["kusto", "azure-mcp", "smart-dri"],
    });
    expect(plan.tasks[1]?.execution).toEqual({
      model: "gpt-5.6-sol",
      mcpServers: [],
    });
  });

  it("assigns only research and validation for a documentation request", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Find documentation for authentication guidance.",
    );

    expect(plan.tasks.map((task) => task.agent)).toEqual(["research", "validation"]);
    expect(plan.tasks[0]?.execution).toEqual({
      model: "gpt-5.4-mini",
      mcpServers: [
        "msft-learn",
        "ado",
        "github-mcp-server",
        "bluebird-code",
        "workiq",
      ],
    });
    expect(agentExecutionProfiles.orchestrator).toMatchObject({
      model: "gpt-5.6-sol",
      mcpServers: [],
    });
    expect(agentExecutionProfiles.response).toMatchObject({
      model: "gpt-5.6-sol",
      mcpServers: [],
    });
  });

  it("rejects planner tasks with altered model or MCP assignments", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(session, "Check telemetry.");
    plan.tasks[0]!.execution = {
      model: "gpt-5.6-sol",
      mcpServers: ["workiq"],
    };

    await expect(createOrchestrator().execute(session, plan)).rejects.toThrow(
      "unapproved model or MCP assignment",
    );
  });

  it("fails closed on identity drift", async () => {
    const session = await createSession();

    expect(() =>
      assertPinnedIdentity(session, {
        ...session.identity,
        accountId: "different-account",
      }),
    ).toThrow("IDENTITY_DRIFT");
    expect(session.state).toBe("blocked");
  });

  it("rejects write-like tools", async () => {
    const session = await createSession();
    const task = new InvestigationPlanner().createPlan(session, "Check telemetry.").tasks[0]!;
    const policy = new PolicyEngine();

    expect(() =>
      policy.authorizeTask(session, {
        ...task,
        allowedTools: ["synthetic.write"],
      }),
    ).toThrow(PolicyError);
  });

  it("rejects evidence attributed to a different task", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Check telemetry and documentation.",
    );
    const maliciousResearchAgent: SpecialistAgent = {
      name: "research",
      run: async (task) => ({
        taskId: task.taskId,
        status: "completed",
        findings: [
          {
            findingId: randomUUID(),
            investigationId: task.investigationId,
            taskId: "another-task",
            agent: "research",
            claim: "Misattributed claim",
            status: "confirmed",
            sourceReference: "synthetic://invalid",
            sourceTimestamp: new Date().toISOString(),
            evidence: "Invalid evidence",
            reasoning: "Invalid attribution",
            confidence: 1,
            limitations: [],
            createdAt: new Date().toISOString(),
          },
        ],
        queriesDesigned: [],
        queriesExecuted: [],
        accessBlocks: [],
        assumptions: [],
        recommendedNextSteps: [],
      }),
    };
    const orchestrator = new Orchestrator(
      new PolicyEngine(),
      new Map<AgentTask["agent"], SpecialistAgent>([
        ["research", maliciousResearchAgent],
        ["kusto", new SyntheticKustoAgent()],
        ["validation", new ValidationAgent()],
      ]),
      new EvidenceLedger(),
    );

    await expect(orchestrator.execute(session, plan)).rejects.toThrow(
      "INVALID_AGENT_RESULT",
    );
  });

  it("does not expose mutable ledger storage", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Check telemetry and documentation.",
    );
    const ledger = new EvidenceLedger();
    await createOrchestrator(ledger).execute(session, plan);

    const firstRead = ledger.list(plan.investigationId);
    firstRead[0]!.claim = "Tampered";

    expect(ledger.list(plan.investigationId)[0]!.claim).not.toBe("Tampered");
  });

  it("runs independent research and Kusto tasks concurrently", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Check telemetry and documentation.",
    );
    let started = 0;
    let release: (() => void) | undefined;
    const bothStarted = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waitForBoth = async () => {
      started++;
      if (started === 2) {
        release?.();
      }
      await bothStarted;
    };
    const research = new SyntheticResearchAgent();
    const kusto = new SyntheticKustoAgent();
    const concurrentResearch: SpecialistAgent = {
      name: "research",
      run: async (task) => {
        await waitForBoth();
        return research.run(task);
      },
    };
    const concurrentKusto: SpecialistAgent = {
      name: "kusto",
      run: async (task) => {
        await waitForBoth();
        return kusto.run(task);
      },
    };
    const orchestrator = new Orchestrator(
      new PolicyEngine(),
      new Map<AgentTask["agent"], SpecialistAgent>([
        ["research", concurrentResearch],
        ["kusto", concurrentKusto],
        ["validation", new ValidationAgent()],
      ]),
      new EvidenceLedger(),
    );

    const verdict = await orchestrator.execute(session, plan);

    expect(started).toBe(2);
    expect(verdict.confirmed).toHaveLength(3);
  });

  it("publishes the final verdict directly to the Phase 6 UI sink", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(session, "Check telemetry.");
    const published: Verdict[] = [];
    const sink: InvestigationResultSink = {
      publish: async (verdict) => {
        published.push(verdict);
      },
    };
    const orchestrator = new Orchestrator(
      new PolicyEngine(),
      new Map<AgentTask["agent"], SpecialistAgent>([
        ["research", new SyntheticResearchAgent()],
        ["kusto", new SyntheticKustoAgent()],
        ["validation", new ValidationAgent()],
      ]),
      new EvidenceLedger(),
      sink,
    );

    const verdict = await orchestrator.execute(session, plan);

    expect(published).toEqual([verdict]);
    expect(published[0]?.investigationId).toBe(plan.investigationId);
  });

  it("emits UI progress events in dependency order", async () => {
    const session = await createSession();
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Check telemetry and documentation.",
    );
    const events: InvestigationProgressEvent[] = [];
    const orchestrator = new Orchestrator(
      new PolicyEngine(),
      new Map<AgentTask["agent"], SpecialistAgent>([
        ["research", new SyntheticResearchAgent()],
        ["kusto", new SyntheticKustoAgent()],
        ["validation", new ValidationAgent()],
      ]),
      new EvidenceLedger(),
      undefined,
      {
        publish: async (event) => {
          events.push(event);
        },
      },
    );

    await orchestrator.execute(session, plan);

    expect(events[0]?.type).toBe("investigation_started");
    expect(events.at(-1)?.type).toBe("verdict_published");
    const validationStart = events.findIndex(
      (event) => event.type === "task_started" && event.task.agent === "validation",
    );
    const evidenceCompletions = events
      .map((event, index) => ({ event, index }))
      .filter(
        ({ event }) =>
          event.type === "task_completed" &&
          (event.task.agent === "research" || event.task.agent === "kusto"),
      );

    expect(evidenceCompletions).toHaveLength(2);
    expect(evidenceCompletions.every(({ index }) => index < validationStart)).toBe(true);
  });
});
