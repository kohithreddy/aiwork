import {
  researchSourceResponseSchema,
  type DocumentationSearchRequest,
  type ResearchDocument,
  type ResearchSourceResponse,
} from "../../domain/research.js";
import type { DocumentationSource } from "../../application/research/documentation-source.js";

export interface AuthorizedDocumentationItem {
  title: string;
  reference: string;
  excerpt: string;
  lastUpdatedAt?: string;
}

export interface AuthorizedDocumentationClient {
  search(
    query: string,
    maximumResults: number,
  ): Promise<
    | { status: "completed"; items: AuthorizedDocumentationItem[]; detail: string }
    | { status: "access_blocked" | "content_excluded"; detail: string }
    | { status: "failed"; detail: string; errorCategory: string }
  >;
}

export class AuthorizedDocumentationSource implements DocumentationSource {
  constructor(
    readonly id: "azure-devops-wiki" | "dts",
    private readonly client: AuthorizedDocumentationClient,
  ) {}

  async search(request: DocumentationSearchRequest): Promise<ResearchSourceResponse> {
    const response = await this.client.search(request.query, request.maximumResults);
    if (response.status !== "completed") {
      return researchSourceResponseSchema.parse({
        ...response,
        documents: [],
      });
    }

    const retrievedAt = new Date().toISOString();
    const documents: ResearchDocument[] = response.items
      .slice(0, request.maximumResults)
      .map((item) => ({
        sourceId: this.id,
        title: item.title,
        reference: item.reference,
        excerpt: item.excerpt,
        ...(item.lastUpdatedAt ? { lastUpdatedAt: item.lastUpdatedAt } : {}),
        retrievedAt,
        classification: "internal",
      }));

    return researchSourceResponseSchema.parse({
      status: "completed",
      detail: response.detail,
      documents,
    });
  }
}
