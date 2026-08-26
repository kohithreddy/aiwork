import { z } from "zod";

export const researchDocumentSchema = z.object({
  sourceId: z.string().min(1),
  title: z.string().min(1),
  reference: z.string().min(1),
  excerpt: z.string().min(1),
  lastUpdatedAt: z.string().datetime().optional(),
  retrievedAt: z.string().datetime(),
  classification: z.enum(["public", "internal"]),
});

export type ResearchDocument = z.infer<typeof researchDocumentSchema>;

export const researchSourceResponseSchema = z
  .object({
    status: z.enum(["completed", "access_blocked", "content_excluded", "failed"]),
    documents: z.array(researchDocumentSchema),
    detail: z.string().min(1),
    errorCategory: z.string().min(1).optional(),
  })
  .superRefine((response, context) => {
    if (response.status !== "completed" && response.documents.length > 0) {
      context.addIssue({
        code: "custom",
        message: "Blocked, excluded, or failed responses cannot include documents.",
        path: ["documents"],
      });
    }

    if (response.status === "failed" && !response.errorCategory) {
      context.addIssue({
        code: "custom",
        message: "Failed responses must preserve an error category.",
        path: ["errorCategory"],
      });
    }
  });

export type ResearchSourceResponse = z.infer<typeof researchSourceResponseSchema>;

export interface DocumentationSearchRequest {
  query: string;
  timeRange: {
    start: string;
    end: string;
  };
  maximumResults: number;
}
