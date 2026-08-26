# Design

> **Status:** Interactive Phase 6 workbench implemented for the synthetic investigation flow.

| Property | Value |
| --- | --- |
| Status | Interactive implementation |
| Target phase | Phase 6 - Web investigation workbench |
| Accessibility target | WCAG 2.2 AA |
| Last reviewed | 2026-08-16 |

[[_TOC_]]

## Product Experience Goal

Create a calm, evidence-first investigation workspace that helps a support engineer understand what the system is doing, challenge its conclusions, and retain control over every sensitive or mutating action.

## Design Principles

1. **Evidence before decoration** - prioritize sources, freshness, confidence, and limitations.
2. **Identity is always visible** - show the active account, tenant, and capability state without exposing credentials.
3. **Human control is explicit** - separate investigation, authentication consent, and operational approval.
4. **Uncertainty is a first-class state** - never hide blocked, missing, stale, or contradictory evidence.
5. **Progressive disclosure** - show the verdict first while keeping queries, agent activity, and raw evidence available.
6. **Operational accessibility** - support keyboard navigation, screen readers, high contrast, zoom, and reduced motion.

## Planned Information Architecture

| Area | Purpose |
| --- | --- |
| Session header | Active identity, tenant, environment, and capability health |
| Investigation brief | User question, scope, time range, and constraints |
| Plan panel | Agent tasks, dependencies, progress, and failures |
| Evidence timeline | Findings, sources, freshness, and contradictions |
| KQL workspace | Query state, review, copy, validation, and execution status |
| Verdict workspace | Confirmed, likely, unverified, contradicted, and blocked findings |
| Response editor | Customer-safe draft with internal-only content excluded |
| Audit drawer | Approvals, tool activity, revisions, and timestamps |

## Required States

- Loading and capability discovery
- Ready
- Interaction or consent required
- Partial evidence
- Access blocked
- Identity drift detected
- Agent or tool failure
- Empty investigation
- Completed and reviewed

## Visual System

The initial workbench uses a dark operational palette, restrained blue/cyan activity accents, green completion states, compact typography, and layered panels optimized for evidence-dense workflows. Status is communicated with text, icons, and shape in addition to color.

The interface includes visible keyboard focus, semantic sections, an activity live region, responsive single-column behavior, and reduced-motion support.

## Phase 6 Deliverables

- [x] User-flow represented by the live phase pipeline
- [x] Investigation workspace
- [x] Initial design tokens and typography
- [x] Accessible semantic component implementation
- [x] Responsive desktop and narrow-screen behavior
- [x] Loading, empty, processing, error, and completed states
- [x] Interactive synthetic prototype
- [ ] Usability and accessibility review

## Related Pages

- [Product Requirements](PRD.md)
- [Architecture](Architecture.md)
- [System Rules](Rules.md)
- [Delivery Phases](Phases.md)
- [Project Memory](Memory.md)
- [Project Changelog](CHANGELOG.md)