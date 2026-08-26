import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  AuthorizedDocumentationSource,
  DocumentationResearchAgent,
  EvidenceLedger,
  InvestigationPlanner,
  MicrosoftLearnSource,
  Orchestrator,
  PolicyEngine,
  SyntheticKustoAgent,
  ValidationAgent,
  bootstrapSession,
  type AgentTask,
  type DocumentationSource,
  type SpecialistAgent,
} from "../../src/index.js";

function createTask(allowedSources: string[]): AgentTask {
  const now = new Date();
  return {
    taskId: "research-phase3",
    investigationId: randomUUID(),
    agent: "research",
    objective: "Find guidance for Azure DevOps pipeline failures.",
    allowedSources,
    allowedTools: ["documentation.search"],
    timeRange: {
      start: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      end: now.toISOString(),
    },
    dataHandlingConstraints: ["No credentials", "No customer identifiers"],
    expectedOutput: "Traceable documentation findings",
    dependsOn: [],
  };
}

describe("Phase 3 documentation research", () => {
  it("produces freshness-aware Microsoft Learn citations", async () => {
    const lastUpdatedAt = "2026-08-01T00:00:00.000Z";
    const source = new MicrosoftLearnSource({
      search: vi.fn().mockResolvedValue({
        status: "completed",
        detail: "Search completed.",
        items: [
          {
            title: "Troubleshoot Azure Pipelines",
            url: "https://learn.microsoft.com/azure/devops/pipelines/troubleshooting",
            excerpt: "Review pipeline logs and identify the failed task.",
            lastUpdatedAt,
          },
        ],
      }),
    });
    const agent = new DocumentationResearchAgent([source]);

    const result = await agent.run(createTask(["microsoft-learn"]), new EvidenceLedger());

    expect(result.status).toBe("completed");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      status: "confirmed",
      sourceReference:
        "https://learn.microsoft.com/azure/devops/pipelines/troubleshooting",
      sourceTimestamp: lastUpdatedAt,
      limitations: [],
    });
  });

  it("invokes only sources present in the task allowlist", async () => {
    const allowedSearch = vi.fn().mockResolvedValue({
      status: "completed",
      detail: "Search completed.",
      items: [],
    });
    const prohibitedSearch = vi.fn();
    const allowed = new AuthorizedDocumentationSource("azure-devops-wiki", {
      search: allowedSearch,
    });
    const prohibited = new AuthorizedDocumentationSource("dts", {
      search: prohibitedSearch,
    });
    const agent = new DocumentationResearchAgent([allowed, prohibited]);

    await agent.run(createTask(["azure-devops-wiki"]), new EvidenceLedger());

    expect(allowedSearch).toHaveBeenCalledOnce();
    expect(prohibitedSearch).not.toHaveBeenCalled();
  });

  it("reports content exclusion without inventing or rerouting evidence", async () => {
    const dtsSearch = vi.fn();
    const wiki = new AuthorizedDocumentationSource("azure-devops-wiki", {
      search: vi.fn().mockResolvedValue({
        status: "content_excluded",
        detail: "The requested wiki path is restricted by content exclusion policy.",
      }),
    });
    const dts = new AuthorizedDocumentationSource("dts", { search: dtsSearch });
    const agent = new DocumentationResearchAgent([wiki, dts]);

    const result = await agent.run(
      createTask(["azure-devops-wiki"]),
      new EvidenceLedger(),
    );

    expect(result.status).toBe("access_blocked");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.status).toBe("access_blocked");
    expect(result.findings[0]?.claim).toContain("content exclusion");
    expect(dtsSearch).not.toHaveBeenCalled();
  });

  it("rejects Microsoft Learn references outside approved domains", async () => {
    const source = new MicrosoftLearnSource({
      search: vi.fn().mockResolvedValue({
        status: "completed",
        detail: "Search completed.",
        items: [
          {
            title: "Untrusted result",
            url: "https://example.com/copied-doc",
            excerpt: "Untrusted content",
          },
        ],
      }),
    });
    const agent = new DocumentationResearchAgent([source]);

    const result = await agent.run(createTask(["microsoft-learn"]), new EvidenceLedger());

    expect(result.status).toBe("failed");
    expect(result.findings[0]?.status).toBe("unverified");
    expect(result.findings[0]?.claim).toContain("UNAPPROVED_SOURCE_REFERENCE");
  });

  it("reports an allowlisted but unconfigured source as access blocked", async () => {
    const sources: DocumentationSource[] = [];
    const agent = new DocumentationResearchAgent(sources);

    const result = await agent.run(createTask(["dts"]), new EvidenceLedger());

    expect(result.status).toBe("access_blocked");
    expect(result.accessBlocks[0]).toContain("not configured");
  });

  it("runs approved documentation research through the orchestrator", async () => {
    const learnSource = new MicrosoftLearnSource({
      search: vi.fn().mockResolvedValue({
        status: "completed",
        detail: "Search completed.",
        items: [
          {
            title: "Pipeline troubleshooting",
            url: "https://learn.microsoft.com/azure/devops/pipelines/troubleshooting",
            excerpt: "Inspect the failed task logs.",
            lastUpdatedAt: "2026-08-01T00:00:00.000Z",
          },
        ],
      }),
    });
    const session = await bootstrapSession(
      {
        accountId: "account-1",
        displayName: "Test Engineer",
        tenantId: "tenant-1",
        authenticationSource: "test",
      },
      [
        {
          id: "learn",
          configured: true,
          readOnly: true,
          allowedAgents: ["research"],
          allowedTools: ["documentation.search"],
          allowedSources: ["microsoft-learn"],
          probe: async () => ({ state: "authorized", detail: "Read probe succeeded." }),
        },
        {
          id: "synthetic-kusto",
          configured: true,
          readOnly: true,
          allowedAgents: ["kusto"],
          allowedTools: ["synthetic.query"],
          allowedSources: ["synthetic://telemetry"],
          probe: async () => ({ state: "authorized", detail: "Read probe succeeded." }),
        },
      ],
    );
    const plan = new InvestigationPlanner().createPlan(
      session,
      "Why did the pipeline fail?",
    );
    const orchestrator = new Orchestrator(
      new PolicyEngine(),
      new Map<AgentTask["agent"], SpecialistAgent>([
        ["research", new DocumentationResearchAgent([learnSource])],
        ["kusto", new SyntheticKustoAgent()],
        ["validation", new ValidationAgent()],
      ]),
      new EvidenceLedger(),
    );

    const verdict = await orchestrator.execute(session, plan);

    expect(verdict.confirmed.some((finding) =>
      finding.sourceReference.startsWith("https://learn.microsoft.com/"),
    )).toBe(true);
  });
});
