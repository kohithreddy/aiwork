import type {
  DocumentationSearchRequest,
  ResearchSourceResponse,
} from "../../domain/research.js";

export interface DocumentationSource {
  readonly id: string;
  search(request: DocumentationSearchRequest): Promise<ResearchSourceResponse>;
}
