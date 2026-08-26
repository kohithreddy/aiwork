from __future__ import annotations

import re

from ..domain import Finding, Severity
from .base import AgentContext


class LogAnalysisAgent:
    name = "Log Analysis"

    _rules = (
        (
            re.compile(r"\b(fatal|panic|unhandled exception|critical)\b", re.I),
            "Critical process failure",
            Severity.CRITICAL,
            0.93,
            "The line contains a critical termination marker.",
            "Capture the surrounding stack trace, preserve timestamps, and identify the first failing component.",
        ),
        (
            re.compile(r"\b(timeout|timed out|deadline exceeded)\b", re.I),
            "Operation timeout",
            Severity.HIGH,
            0.88,
            "The operation exceeded a configured or upstream time limit.",
            "Correlate duration with dependency latency and retry behavior; then verify timeout settings.",
        ),
        (
            re.compile(r"\b(401|403|unauthorized|forbidden|access denied)\b", re.I),
            "Authentication or authorization failure",
            Severity.HIGH,
            0.9,
            "The evidence contains an access-control failure marker.",
            "Verify identity, token scope, resource permissions, and token expiration without exposing credentials.",
        ),
        (
            re.compile(r"\b(429|throttl|rate limit|too many requests)\b", re.I),
            "Service throttling",
            Severity.MEDIUM,
            0.9,
            "The service reported throttling or rate limiting.",
            "Apply bounded exponential backoff with jitter and reduce request concurrency.",
        ),
        (
            re.compile(r"\b(error|exception|failed|failure)\b", re.I),
            "Error reported in support artifact",
            Severity.HIGH,
            0.82,
            "The line contains an explicit error or failure marker.",
            "Inspect adjacent lines and correlated operation identifiers to isolate the originating failure.",
        ),
        (
            re.compile(r"\b(warn|warning|degraded|retry)\b", re.I),
            "Warning or degraded behavior",
            Severity.MEDIUM,
            0.72,
            "The line indicates degraded behavior that may precede a failure.",
            "Track recurrence and correlate the warning with later errors before changing production settings.",
        ),
    )

    def __init__(self, max_findings: int = 200) -> None:
        self.max_findings = max_findings

    def run(self, context: AgentContext) -> None:
        for document in context.documents:
            for line_number, line in enumerate(document.lines, start=1):
                evidence = line.strip()
                if not evidence:
                    continue
                for pattern, issue, severity, confidence, reasoning, action in self._rules:
                    if pattern.search(evidence):
                        context.findings.append(
                            Finding(
                                issue=issue,
                                severity=severity,
                                confidence=confidence,
                                evidence=evidence[:500],
                                file=document.relative_path,
                                line_number=line_number,
                                reasoning=reasoning,
                                recommended_action=action,
                                agent=self.name,
                            )
                        )
                        break
                if len(context.findings) >= self.max_findings:
                    return
