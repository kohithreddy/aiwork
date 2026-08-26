from __future__ import annotations

import re


class Redactor:
    """Conservatively removes likely credentials and customer-identifying data."""

    _patterns: tuple[tuple[str, re.Pattern[str]], ...] = (
        (
            "[REDACTED_SECRET]",
            re.compile(
                r"(?i)\b(api[_-]?key|secret|password|passwd|token|authorization)"
                r"\s*[:=]\s*[\"']?[^\s,\"']+"
            ),
        ),
        (
            "[REDACTED_BEARER_TOKEN]",
            re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{8,}"),
        ),
        (
            "[REDACTED_CONNECTION_STRING]",
            re.compile(
                r"(?i)\b(?:AccountKey|SharedAccessKey|ClientSecret)"
                r"\s*=\s*[^;\s]+"
            ),
        ),
        (
            "[REDACTED_EMAIL]",
            re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE),
        ),
        (
            "[REDACTED_IP]",
            re.compile(
                r"(?<![\d.])(?:25[0-5]|2[0-4]\d|1?\d?\d)"
                r"(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}(?![\d.])"
            ),
        ),
        (
            "[REDACTED_GUID]",
            re.compile(
                r"\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-"
                r"[89ab][0-9a-f]{3}-[0-9a-f]{12}\b",
                re.IGNORECASE,
            ),
        ),
    )
    _path_pattern = re.compile(r"(?i)(?:[A-Z]:\\|/home/|/users/)[^\s\"']+")

    def redact(self, text: str) -> str:
        sanitized = text
        for replacement, pattern in self._patterns:
            sanitized = pattern.sub(replacement, sanitized)
        return sanitized[:2_000]

    def voice_safe(self, text: str, max_length: int = 320) -> str:
        sanitized = self.redact(text)
        sanitized = self._path_pattern.sub("[REDACTED_PATH]", sanitized)
        sanitized = re.sub(r"\s+", " ", sanitized).strip()
        if not sanitized:
            return "Insufficient evidence."
        if len(sanitized) > max_length:
            sanitized = sanitized[: max_length - 1].rstrip() + "…"
        return sanitized

    def contains_sensitive_data(self, text: str) -> bool:
        return self.redact(text) != text or bool(self._path_pattern.search(text))

