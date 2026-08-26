from __future__ import annotations

import re

from app.agents.base import DetectionRule, PatternAgent
from app.models.schemas import Confidence, Severity


class AdoAgent(PatternAgent):
    name = "ado-analysis"
    rules = (
        DetectionRule(
            category="ado",
            title="Azure DevOps service error detected",
            pattern=re.compile(
                r"\b(?:Azure DevOps|Visual Studio Team Services|TF\d{6}|VS\d{6}|"
                r"dev\.azure\.com).*(?:error|failed|denied|unavailable)|"
                r"\b(?:TF\d{6}|VS\d{6})\b",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The line explicitly references Azure DevOps with a failure indicator.",
            root_cause="An Azure DevOps operation failed; the service area and request identifier require validation.",
            actions=(
                "Identify the affected Azure DevOps service area and operation.",
                "Correlate the failure with request identifiers and service health.",
            ),
        ),
        DetectionRule(
            category="pipeline",
            title="Pipeline task or job failure detected",
            pattern=re.compile(
                r"(?:##\[error\]|task .* failed|job .* failed|pipeline .* failed|"
                r"process completed with exit code [1-9]\d*)",
                re.IGNORECASE,
            ),
            severity=Severity.HIGH,
            confidence=Confidence.HIGH,
            reasoning="The line explicitly marks a pipeline task, job, process, or run as failed.",
            root_cause="A pipeline execution step failed; the first failing task and its inputs require inspection.",
            actions=(
                "Locate the first failing task rather than downstream cancellation errors.",
                "Compare task inputs, agent image, dependencies, and the last successful run.",
            ),
        ),
        DetectionRule(
            category="pipeline",
            title="Pipeline artifact or agent issue detected",
            pattern=re.compile(
                r"\b(?:no agent found|agent .* offline|artifact .* not found|"
                r"unable to download artifact|checkout failed)\b",
                re.IGNORECASE,
            ),
            severity=Severity.MEDIUM,
            confidence=Confidence.HIGH,
            reasoning="The evidence reports an agent, checkout, or artifact availability problem.",
            root_cause="Required pipeline execution capacity or input artifacts were unavailable.",
            actions=(
                "Validate agent pool health, demands, and image compatibility.",
                "Confirm artifact publication, retention, permissions, and referenced build.",
            ),
        ),
    )

