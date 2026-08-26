import type { Verdict } from "../../domain/contracts.js";

export interface InvestigationResultSink {
  publish(verdict: Verdict): Promise<void>;
}
