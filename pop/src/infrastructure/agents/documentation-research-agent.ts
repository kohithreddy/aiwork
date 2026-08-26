import { createId } from "../../domain/id.js";
import {
  agentResultSchema,
  type AgentResult,
  type AgentTask,
  type Finding,
} from "../../domain/contracts.js";
import type { EvidenceLedger } from "../../domain/evidence-ledger.js";
import type { DocumentationSource } from "../../application/research/documentation-source.js";
import type { SpecialistAgent } from "../../application/agents/specialist-agent.js";

export class DocumentationResearchAgent implements SpecialistAgent {
  readonly name = "research" as const;
  readonly #sources: ReadonlyMap<string, DocumentationSource>;

  constructor(sources: Iterable<DocumentationSource>) {
    this.#sources = new Map([...sources].map((source) => [source.id, source]));
  }

  async run(task: AgentTask, _ledger: EvidenceLedger): Promise<AgentResult> {
    const findings: Finding[] = [];
    const accessBlocks: string[] = [];
    const failures: string[] = [];

    for (const sourceId of task.allowedSources) {
      const source = this.#sources.get(sourceId);
      if (!source) {
        const detail = `Approved source ${sourceId} is not configured for this agent.`;
        findings.push(makeStateFinding(task, sourceId, "access_blocked", detail));
        accessBlocks.push(detail);
        continue;
      }

      const response = await source.search({
        query: task.objective,
        timeRange: task.timeRange,
        maximumResults: 10,
      });

      if (response.status === "access_blocked" || response.status === "content_excluded") {
        findings.push(makeStateFinding(task, sourceId, "access_blocked", response.detail));
        accessBlocks.push(response.detail);
        continue;
      }

      if (response.status === "failed") {
        const category = response.errorCategory ?? "UNKNOWN_SOURCE_FAILURE";
        findings.push(
          makeStateFinding(
            task,
            sourceId,
            "unverified",
            `${category}: ${response.detail}`,
          ),
        );
        failures.push(category);
        continue;
      }

      if (response.documents.length === 0) {
        findings.push(
          makeStateFinding(
            task,
            sourceId,
            "unverified",
            "The approved source returned no relevant documents.",
          ),
        );
        continue;
      }

      for (const document of response.documents) {
        findings.push({
          findingId: createId(),
          investigationId: task.investigationId,
          taskId: task.taskId,
          agent: this.name,
          claim: `Approved source located: ${document.title}`,
          status: "confirmed",
          sourceReference: document.reference,
          sourceTimestamp: document.lastUpdatedAt ?? document.retrievedAt,
          evidence: document.excerpt,
          reasoning: `The ${document.sourceId} adapter returned this citation through an authorized, allowlisted search.`,
          confidence: document.lastUpdatedAt ? 0.9 : 0.75,
          limitations: document.lastUpdatedAt
            ? []
            : ["The source did not provide a last-updated timestamp; retrieval time is shown."],
          createdAt: new Date().toISOString(),
        });
      }
    }

    const hasConfirmed = findings.some((finding) => finding.status === "confirmed");
    const status =
      failures.length > 0
        ? hasConfirmed
          ? "partial"
          : "failed"
        : accessBlocks.length > 0
          ? hasConfirmed
            ? "partial"
            : "access_blocked"
          : "completed";

    return agentResultSchema.parse({
      taskId: task.taskId,
      status,
      findings,
      queriesDesigned: [],
      queriesExecuted: [],
      accessBlocks,
      assumptions: [],
      recommendedNextSteps:
        accessBlocks.length > 0
          ? ["Use a new authorized session if the blocked source is required."]
          : [],
    });
  }
}

function makeStateFinding(
  task: AgentTask,
  sourceId: string,
  status: "unverified" | "access_blocked",
  detail: string,
): Finding {
  const now = new Date().toISOString();
  return {
    findingId: createId(),
    investigationId: task.investigationId,
    taskId: task.taskId,
    agent: "research",
    claim: detail,
    status,
    sourceReference: `source://${sourceId}`,
    sourceTimestamp: now,
    evidence: detail,
    reasoning:
      status === "access_blocked"
        ? "The source explicitly reported an authorization or content-exclusion boundary."
        : "The source did not provide evidence that can confirm the requested claim.",
    confidence: status === "access_blocked" ? 1 : 0,
    limitations: [detail],
    createdAt: now,
  };
}
