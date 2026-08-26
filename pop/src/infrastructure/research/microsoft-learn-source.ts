import {
  researchSourceResponseSchema,
  type DocumentationSearchRequest,
  type ResearchSourceResponse,
} from "../../domain/research.js";
import type { DocumentationSource } from "../../application/research/documentation-source.js";

export interface MicrosoftLearnSearchItem {
  title: string;
  url: string;
  excerpt: string;
  lastUpdatedAt?: string;
}

export interface MicrosoftLearnSearchClient {
  search(
    query: string,
    maximumResults: number,
  ): Promise<
    | { status: "completed"; items: MicrosoftLearnSearchItem[]; detail: string }
    | { status: "access_blocked" | "content_excluded"; detail: string }
    | { status: "failed"; detail: string; errorCategory: string }
  >;
}

export class MicrosoftLearnSource implements DocumentationSource {
  readonly id = "microsoft-learn";

  constructor(private readonly client: MicrosoftLearnSearchClient) {}

  async search(request: DocumentationSearchRequest): Promise<ResearchSourceResponse> {
    const response = await this.client.search(request.query, request.maximumResults);
    if (response.status !== "completed") {
      return researchSourceResponseSchema.parse({
        ...response,
        documents: [],
      });
    }

    const retrievedAt = new Date().toISOString();
    const approvedItems = response.items.filter((item) => isApprovedLearnUrl(item.url));
    if (approvedItems.length !== response.items.length) {
      return researchSourceResponseSchema.parse({
        status: "failed",
        documents: [],
        detail: "The Microsoft Learn client returned a reference outside approved Microsoft domains.",
        errorCategory: "UNAPPROVED_SOURCE_REFERENCE",
      });
    }

    return researchSourceResponseSchema.parse({
      status: "completed",
      detail: response.detail,
      documents: approvedItems.slice(0, request.maximumResults).map((item) => ({
        sourceId: this.id,
        title: item.title,
        reference: item.url,
        excerpt: item.excerpt,
        ...(item.lastUpdatedAt ? { lastUpdatedAt: item.lastUpdatedAt } : {}),
        retrievedAt,
        classification: "public",
      })),
    });
  }
}

function isApprovedLearnUrl(reference: string): boolean {
  try {
    const url = new URL(reference);
    return (
      url.protocol === "https:" &&
      (url.hostname === "learn.microsoft.com" || url.hostname.endsWith(".microsoft.com"))
    );
  } catch {
    return false;
  }
}
