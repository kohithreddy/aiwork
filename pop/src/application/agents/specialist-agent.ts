import type { AgentResult, AgentTask } from "../../domain/contracts.js";
import type { EvidenceLedger } from "../../domain/evidence-ledger.js";

export interface SpecialistAgent {
  readonly name: AgentTask["agent"];
  run(task: AgentTask, ledger: EvidenceLedger): Promise<AgentResult>;
}
