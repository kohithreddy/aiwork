import { findingSchema, type Finding } from "./contracts.js";

export class EvidenceLedger {
  readonly #entries: Finding[] = [];

  append(finding: Finding): void {
    const parsed = structuredClone(findingSchema.parse(finding));
    if (this.#entries.some((entry) => entry.findingId === parsed.findingId)) {
      throw new Error(`DUPLICATE_FINDING: ${parsed.findingId}`);
    }
    this.#entries.push(parsed);
  }

  list(investigationId: string): readonly Finding[] {
    return this.#entries
      .filter((entry) => entry.investigationId === investigationId)
      .map((entry) => structuredClone(entry));
  }
}
