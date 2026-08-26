from __future__ import annotations

import re

from app.agents.base import DetectionRule, PatternAgent
from app.models.schemas import Confidence, Severity


class LogAgent(PatternAgent):
    name = "log-analysis"
    rules = (
        DetectionRule(
            category="exception",
            title="Unhandled or explicit exception detected",
            pattern=re.compile(
                r"\b(?:unhandled\s+exception|[A-Za-z][A-Za-z0-9_.]*(?:Exception|Error)\b"
                r"|panic:|fatal error)\b",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The evidence line explicitly names an exception or fatal error.",
            root_cause="A component reported an exception; the triggering condition requires adjacent context.",
            actions=(
                "Inspect preceding and following log lines for the originating operation.",
                "Correlate the timestamp and operation identifier across component logs.",
            ),
        ),
        DetectionRule(
            category="stack-trace",
            title="Stack trace frame detected",
            pattern=re.compile(
                r"(?:^\s*at\s+[A-Za-z0-9_.$<>]+\(|Traceback \(most recent call last\)|"
                r"File \".+\", line \d+)",
                re.IGNORECASE,
            ),
            severity=Severity.MEDIUM,
            confidence=Confidence.HIGH,
            reasoning="The line has a recognized stack-trace frame format.",
            root_cause="A failure propagated through the displayed call path; the first exception message is needed.",
            actions=(
                "Locate the first exception message associated with this stack trace.",
                "Map the top application frame to the deployed build version.",
            ),
        ),
        DetectionRule(
            category="authentication",
            title="Authentication or authorization failure",
            pattern=re.compile(
                r"\b(?:unauthorized|forbidden|authentication failed|authorization failed|"
                r"invalid token|token expired|access denied|AADSTS\d+|401|403)\b",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The line explicitly reports an authentication or authorization failure.",
            root_cause="Identity, token, credential, or permission validation failed.",
            actions=(
                "Validate identity configuration, token audience, expiry, and assigned permissions.",
                "Check for recent credential rotation or role-assignment changes.",
            ),
        ),
        DetectionRule(
            category="network",
            title="Network connectivity failure",
            pattern=re.compile(
                r"\b(?:connection refused|connection reset|name or service not known|"
                r"no such host|dns (?:failure|error)|socket error|network unreachable|"
                r"tls handshake|certificate verify failed)\b",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The evidence contains an explicit network, DNS, TLS, or socket failure.",
            root_cause="A network path, name-resolution, TLS, or endpoint availability issue is indicated.",
            actions=(
                "Validate DNS resolution and TCP/TLS connectivity from the affected host.",
                "Review endpoint, firewall, proxy, and certificate changes.",
            ),
        ),
        DetectionRule(
            category="timeout",
            title="Operation timeout detected",
            pattern=re.compile(
                r"\b(?:timed?\s*out|timeout(?:exception)?|deadline exceeded|"
                r"operation canceled due to timeout)\b",
                re.IGNORECASE,
            ),
            severity=Severity.MEDIUM,
            confidence=Confidence.HIGH,
            reasoning="The line explicitly states that a deadline or timeout was exceeded.",
            root_cause="The operation did not complete within its configured time budget.",
            actions=(
                "Measure dependency latency for the same time window.",
                "Check saturation, retries, and timeout configuration before increasing limits.",
            ),
        ),
        DetectionRule(
            category="http",
            title="HTTP failure response detected",
            pattern=re.compile(
                r"(?:\bHTTP(?:/\d(?:\.\d)?)?\s+(?:4\d\d|5\d\d)\b|"
                r"\bstatus(?:\s+code)?\s*[:=]?\s*(?:4\d\d|5\d\d)\b)",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The evidence contains an HTTP client or server error status.",
            root_cause="An HTTP dependency or request was rejected or failed.",
            actions=(
                "Correlate the status with route, dependency, and request identifiers.",
                "Review service health and deployment changes for the failing endpoint.",
            ),
        ),
    )

