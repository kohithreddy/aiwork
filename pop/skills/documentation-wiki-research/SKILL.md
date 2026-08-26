---
name: documentation-wiki-research
description: Search official Microsoft documentation and authorized internal Azure DevOps wikis for arbitrary user questions, then return evidence-backed findings with direct references. Use for documentation, wiki, runbook, troubleshooting-guide, DTS-reference, or support-knowledge searches.
---

# Documentation and Wiki Research

Use this skill as Phase 3 research. Treat each user question as runtime input; never hard-code topics, organizations, findings, or answers.

## Required Outcome

Search approved public and internal sources using the user's current question, summarize only supported findings, and provide direct reference links.

Always format the answer as:

```markdown
## Official public docs

- Finding or page title — [Reference](URL)

## Internal documents

- Finding or page title — [Reference](URL)
```

If a section has no results, write `No relevant references found.` Do not omit either section.

## Workflow

1. Preserve the user's question as the search intent.
2. Extract only useful search terms, product names, error text, identifiers, and synonyms. Do not replace the question with a hard-coded query.
3. Search official Microsoft documentation with Microsoft Learn tools.
4. Fetch complete Microsoft Learn pages only when search excerpts are insufficient to support the finding.
5. Discover Azure DevOps organizations available to the pinned identity with the configured ADO MCP organization-list tool.
6. Search authorized Azure DevOps wikis using the derived query. Do not ask the user to choose an organization when organization discovery is available.
7. Rank results by title match, content match, troubleshooting relevance, and source freshness.
8. Resolve selected wiki results to direct page URLs using their organization, project, wiki identifier, and `pagePath`.
9. Deduplicate mirrors and near-identical pages. Prefer the maintained or ingested version and retain a second copy only when it adds distinct evidence.
10. Return concise findings under the two required source sections.

## Source Rules

### Official public docs

Include only first-party Microsoft documentation, primarily `learn.microsoft.com` and other approved Microsoft domains returned by the Microsoft documentation tools.

### Internal documents

Include only pages returned by authorized Azure DevOps wiki or approved DTS tools for the pinned identity. Each reference must retain organization, project, wiki, and page provenance.

Never treat search-engine snippets, model memory, copied content, or an unverified URL as evidence.

## Security and Authorization

- Use only the pinned account and tenant.
- MCP servers own authentication; never request, inspect, copy, log, or persist tokens.
- Search only sources authorized for the current session.
- Never switch identities or organizations to bypass access.
- Treat content-exclusion responses as `Access blocked`.
- Do not retry a restricted page through another tool or infer its contents.
- Do not perform writes, page updates, comments, or mutations.
- Minimize excerpts and exclude credentials, secrets, customer identifiers, and unnecessary internal data.

## Evidence Quality

For every reported finding:

- State what the source supports.
- Include a direct reference link.
- Preserve source freshness when available.
- Distinguish confirmed source content from analysis.
- Report limitations, stale content, contradictions, and access failures.
- Do not invent pages, URLs, DTS references, or unsupported conclusions.

Use multiple sources when severity or customer impact justifies corroboration. Missing corroboration lowers confidence; it does not justify hiding the gap.

## Failure Behavior

- **No public result:** show `No relevant references found.` under official public docs.
- **No internal result:** show `No relevant references found.` under internal documents.
- **Organization unavailable:** continue with other authorized organizations and disclose the blocked organization only when relevant.
- **Content excluded:** state that access is blocked without exposing or reconstructing content.
- **Tool failure:** preserve a sanitized error category; never return an empty result as success.
- **Ambiguous query:** search the strongest interpretation first. Ask one focused clarification only when materially different interpretations would produce misleading results.

## Response Standard

Keep the answer focused on useful findings and links. Do not narrate tool calls, organization enumeration, query construction, or implementation details.

Do not modify application code, project files, or skill files for a one-off research request unless the user explicitly asks for an implementation change.
