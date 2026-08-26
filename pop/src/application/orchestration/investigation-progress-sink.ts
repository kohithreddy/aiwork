import type { AgentTask, Verdict } from "../../domain/contracts.js";

export type InvestigationProgressEvent =
  | {
      type: "investigation_started";
      investigationId: string;
      tasks: AgentTask[];
      occurredAt: string;
    }
  | {
      type: "task_started";
      investigationId: string;
      task: AgentTask;
      occurredAt: string;
    }
  | {
      type: "task_completed";
      investigationId: string;
      task: AgentTask;
      occurredAt: string;
    }
  | {
      type: "verdict_published";
      investigationId: string;
      verdict: Verdict;
      occurredAt: string;
    };

export interface InvestigationProgressSink {
  publish(event: InvestigationProgressEvent): Promise<void>;
}
