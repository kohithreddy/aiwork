from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class RedactionResult:
    text: str
    count: int
    categories: dict[str, int]


class Redactor:
    """Conservative redaction for support artifacts and generated output."""

    _sensitive_key = re.compile(
        r"(?i)(?:pat|token|secret|password|passwd|pwd|api[_ -]?key|"
        r"access[_ -]?key|account[_ -]?key|connection[_ -]?string|sas)"
    )

    _patterns: tuple[tuple[str, re.Pattern[str]], ...] = (
        (
            "CONNECTION_STRING",
            re.compile(r"(?i)\b(?:connection_?string)\s*[:=]\s*[^\r\n]+"),
        ),
        (
            "CONNECTION_STRING",
            re.compile(
                r"(?i)\b(?:DefaultEndpointsProtocol|Server|Data Source)="
                r"[^\r\n]+?(?:AccountKey|Password|Pwd)=[^;\r\n]+(?:;[^\r\n]*)?"
            ),
        ),
        (
            "BEARER_TOKEN",
            re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{12,}"),
        ),
        (
            "SAS_TOKEN",
            re.compile(r"(?i)\bSharedAccessSignature\s+[^\r\n]+"),
        ),
        (
            "SAS_VALUE",
            re.compile(
                r"(?i)(?P<prefix>[?&](?:sig|se|sp|sv|spr|srt|ss)=)"
                r"[^&\s\"']+"
            ),
        ),
        (
            "PAT",
            re.compile(
                r"(?i)(?P<prefix>\b(?:ado[_ -]?pat|pat)\s*[:=]\s*)"
                r"[A-Za-z0-9_-]{20,}"
            ),
        ),
        (
            "SECRET",
            re.compile(
                r"(?i)(?P<prefix>\b(?:client[_ -]?secret|api[_ -]?key|"
                r"access[_ -]?key|account[_ -]?key|password|passwd|pwd|"
                r"secret|token)\s*[:=]\s*)"
                r"(?!<REDACTED:)[^\s,;\"']{4,}"
            ),
        ),
        (
            "TENANT_ID",
            re.compile(
                r"(?i)(?P<prefix>\b(?:tenant|tenant[_ -]?id)\s*[:=]\s*)"
                r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-"
                r"[0-9a-f]{12}"
            ),
        ),
        (
            "EMAIL",
            re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b"),
        ),
        (
            "PAT",
            re.compile(r"\b(?:[A-Za-z0-9]{52}|[A-Za-z0-9]{84})\b"),
        ),
    )

    def redact(self, text: str) -> RedactionResult:
        output = text
        categories: Counter[str] = Counter()
        for category, pattern in self._patterns:
            def replace(match: re.Match[str], label: str = category) -> str:
                categories[label] += 1
                prefix = match.groupdict().get("prefix", "")
                return f"{prefix}<REDACTED:{label}>"

            output = pattern.sub(replace, output)
        return RedactionResult(
            text=output,
            count=sum(categories.values()),
            categories=dict(categories),
        )

    def redact_value(self, value: Any) -> Any:
        if isinstance(value, str):
            return self.redact(value).text
        if isinstance(value, dict):
            return {
                str(key): (
                    "<REDACTED:SECRET>"
                    if self._sensitive_key.search(str(key))
                    else self.redact_value(item)
                )
                for key, item in value.items()
            }
        if isinstance(value, list):
            return [self.redact_value(item) for item in value]
        if isinstance(value, tuple):
            return tuple(self.redact_value(item) for item in value)
        return value
