# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Python local service with a Streamlit browser interface. The recovered original dashboard currently requires Python 3.14.

## Users

Azure DevOps support engineers investigating local diagnostic artifacts on Windows.

## Product Purpose

ADO Voice Copilot provides a private, evidence-first workspace for scanning local support artifacts, redacting sensitive values, coordinating deterministic specialist analysis, and producing traceable engineering and customer-ready outputs.

## Positioning

The product treats deterministic, source-linked findings as the system of record while using voice and optional local models only as supporting interaction layers.

## Operating Context

The application runs locally on Windows. A background microphone listener can wake the portal after one clap or the phrase "Wake up ADO", start the local server, and open the dashboard in the default browser.

## Capabilities and Constraints

- Keep source artifacts and analysis local by default.
- Preserve redaction before analysis and export.
- Preserve evidence links to file and line.
- Require explicit approval before executing transcribed voice commands.
- Use the existing Python orchestrator and specialist agents.
- Provide the original Streamlit dashboard and cinematic command-center experience.
- Do not make direct external MCP calls from the dashboard.

## Brand Commitments

The product name is ADO Voice Copilot. The assistant identity is Logzi. Product language should be calm, precise, private, and operational rather than playful.

## Evidence on Hand

The repository contains the deterministic analysis engine, wake listener, Streamlit dashboard, architecture and threat-model documentation, tests, and sample diagnostic artifacts. No customer claims, benchmarks, or production service integrations should be invented.

## Product Principles

- Local evidence stays authoritative.
- Privacy boundaries are visible and conservative.
- Every conclusion remains inspectable.
- Voice accelerates access without bypassing approval.
- The interface favors operational clarity over spectacle.

## Accessibility & Inclusion

The browser dashboard should support keyboard operation, visible focus, responsive layouts, reduced motion, and readable contrast.
