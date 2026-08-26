import { createId } from "../../domain/id.js";
import {
  capabilitySchema,
  identitySchema,
  sessionSchema,
  type Capability,
  type Identity,
  type Session,
} from "../../domain/contracts.js";

export interface CapabilityProbe {
  id: string;
  configured: boolean;
  readOnly: boolean;
  allowedAgents: Array<"research" | "kusto" | "validation">;
  allowedTools: string[];
  allowedSources: string[];
  probe: () => Promise<
    | { state: "authorized"; detail: string }
    | { state: "configured_inaccessible"; detail: string }
    | { state: "interaction_required"; detail: string }
  >;
}

export async function bootstrapSession(
  identityInput: Identity,
  probes: CapabilityProbe[],
): Promise<Session> {
  const identity = identitySchema.parse(identityInput);
  const capabilities: Capability[] = [];

  for (const probe of probes) {
    const result = probe.configured
      ? await probe.probe()
      : {
          state: "configured_inaccessible" as const,
          detail: "Capability is not configured.",
        };

    capabilities.push(
      capabilitySchema.parse({
        id: probe.id,
        configured: probe.configured,
        state: result.state,
        readOnly: probe.readOnly,
        allowedAgents: probe.allowedAgents,
        allowedTools: probe.allowedTools,
        allowedSources: probe.allowedSources,
        checkedAt: new Date().toISOString(),
        detail: result.detail,
      }),
    );
  }

  return sessionSchema.parse({
    id: createId(),
    identity,
    capabilities,
    state: "ready",
    createdAt: new Date().toISOString(),
  });
}

export function assertPinnedIdentity(session: Session, observed: Identity): void {
  const parsed = identitySchema.parse(observed);
  if (
    session.identity.accountId !== parsed.accountId ||
    session.identity.tenantId !== parsed.tenantId
  ) {
    session.state = "blocked";
    throw new Error("IDENTITY_DRIFT: observed identity differs from the pinned session identity.");
  }
}
