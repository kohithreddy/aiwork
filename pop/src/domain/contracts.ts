import { z } from "zod";

export const identitySchema = z.object({
  accountId: z.string().min(1),
  displayName: z.string().min(1),
  tenantId: z.string().min(1),
  authenticationSource: z.string().min(1),
});

export type Identity = z.infer<typeof identitySchema>;

export const capabilityStateSchema = z.enum([
  "authorized",
  "configured_inaccessible",
  "interaction_required",
]);

export const capabilitySchema = z.object({
  id: z.string().min(1),
  configured: z.boolean(),
  state: capabilityStateSchema,
  readOnly: z.boolean(),
  allowedAgents: z.array(z.enum(["research", "kusto", "validation"])),
  allowedTools: z.array(z.string().min(1)),
  allowedSources: z.array(z.string().min(1)),
  checkedAt: z.string().datetime(),
  detail: z.string().min(1),
});

export type Capability = z.infer<typeof capabilitySchema>;

export const sessionSchema = z.object({
  id: z.string().uuid(),
  identity: identitySchema,
  capabilities: z.array(capabilitySchema),
  state: z.enum(["ready", "blocked", "complete"]),
  createdAt: z.string().datetime(),
});

export type Session = z.infer<typeof sessionSchema>;

export const findingStatusSchema = z.enum([
  "confirmed",
  "likely",
  "unverified",
  "contradicted",
  "access_blocked",
]);

export const findingSchema = z.object({
  findingId: z.string().uuid(),
  investigationId: z.string().uuid(),
  taskId: z.string().min(1),
  agent: z.string().min(1),
  claim: z.string().min(1),
  status: findingStatusSchema,
  sourceReference: z.string().min(1),
  sourceTimestamp: z.string().datetime(),
  evidence: z.string().min(1),
  reasoning: z.string().min(1),
  confidence: z.number().min(0).max(1),
  limitations: z.array(z.string().min(1)),
  createdAt: z.string().datetime(),
});

export type Finding = z.infer<typeof findingSchema>;

export const agentTaskSchema = z.object({
  taskId: z.string().min(1),
  investigationId: z.string().uuid(),
  agent: z.enum(["research", "kusto", "validation"]),
  objective: z.string().min(1),
  allowedSources: z.array(z.string().min(1)),
  allowedTools: z.array(z.string().min(1)),
  timeRange: z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
  }),
  dataHandlingConstraints: z.array(z.string().min(1)),
  expectedOutput: z.string().min(1),
  dependsOn: z.array(z.string().min(1)),
  execution: z
    .object({
      model: z.enum(["gpt-5.6-sol", "gpt-5.4", "gpt-5.4-mini"]),
      mcpServers: z.array(
        z.enum([
          "ado",
          "azure-mcp",
          "bluebird-code",
          "github-mcp-server",
          "icm",
          "kusto",
          "msft-learn",
          "smart-dri",
          "workiq",
        ]),
      ),
    })
    .optional(),
});

export type AgentTask = z.infer<typeof agentTaskSchema>;

export const agentResultSchema = z
  .object({
    taskId: z.string().min(1),
    status: z.enum(["completed", "partial", "access_blocked", "failed"]),
    findings: z.array(findingSchema),
    queriesDesigned: z.array(z.string()),
    queriesExecuted: z.array(z.string()),
    accessBlocks: z.array(z.string()),
    assumptions: z.array(z.string()),
    recommendedNextSteps: z.array(z.string()),
  })
  .superRefine((result, context) => {
    for (const query of result.queriesExecuted) {
      if (!result.queriesDesigned.includes(query)) {
        context.addIssue({
          code: "custom",
          message: "Every executed query must also appear in queriesDesigned.",
          path: ["queriesExecuted"],
        });
      }
    }

    if (result.status === "access_blocked" && result.accessBlocks.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Access-blocked results must describe at least one access block.",
        path: ["accessBlocks"],
      });
    }
  });

export type AgentResult = z.infer<typeof agentResultSchema>;

export const investigationPlanSchema = z.object({
  investigationId: z.string().uuid(),
  question: z.string().min(1),
  tasks: z.array(agentTaskSchema).min(1).max(10),
  routingRationale: z.string().min(1).optional(),
  createdAt: z.string().datetime(),
});

export type InvestigationPlan = z.infer<typeof investigationPlanSchema>;

export const verdictSchema = z.object({
  investigationId: z.string().uuid(),
  confirmed: z.array(findingSchema),
  likely: z.array(findingSchema),
  unverified: z.array(findingSchema),
  contradicted: z.array(findingSchema),
  accessBlocked: z.array(findingSchema),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  recommendedNextActions: z.array(z.string().min(1)),
  customerSafeDraft: z.string().min(1),
  completedAt: z.string().datetime(),
});

export type Verdict = z.infer<typeof verdictSchema>;
