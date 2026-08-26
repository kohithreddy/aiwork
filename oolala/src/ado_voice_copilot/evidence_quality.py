from __future__ import annotations

import re
from datetime import datetime

from .domain import EvidenceQuality, EvidenceQualityRating, FindingStatus


class EvidenceQualityScorer:
    """Calculates deterministic evidence strength without changing confidence."""

    _timestamp_patterns = (
        re.compile(
            r"\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}"
            r"(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?\b"
        ),
        re.compile(r"\b\d{2}:\d{2}:\d{2}(?:\.\d+)?\b"),
    )

    @classmethod
    def calculate(
        cls,
        *,
        evidence_count: int,
        independent_source_count: int,
        validated_evidence_count: int,
        timestamp_correlated: bool,
        contradiction_count: int,
    ) -> tuple[EvidenceQuality, FindingStatus]:
        if evidence_count < 0:
            raise ValueError("evidence_count cannot be negative")
        if independent_source_count < 0:
            raise ValueError("independent_source_count cannot be negative")
        if validated_evidence_count < 0:
            raise ValueError("validated_evidence_count cannot be negative")
        if contradiction_count < 0:
            raise ValueError("contradiction_count cannot be negative")
        if validated_evidence_count > evidence_count:
            raise ValueError(
                "validated_evidence_count cannot exceed evidence_count"
            )
        if independent_source_count > evidence_count:
            raise ValueError(
                "independent_source_count cannot exceed evidence_count"
            )

        evidence_points = (
            min(20, 5 + evidence_count * 5) if evidence_count else 0
        )
        source_points = min(25, independent_source_count * 10)
        validation_points = (
            round(30 * validated_evidence_count / evidence_count)
            if evidence_count
            else 0
        )
        timestamp_points = 15 if timestamp_correlated else 0
        contradiction_penalty = min(60, contradiction_count * 20)
        score = max(
            0,
            min(
                100,
                evidence_points
                + source_points
                + validation_points
                + timestamp_points
                - contradiction_penalty,
            ),
        )
        quality = EvidenceQuality(
            score=score,
            rating=EvidenceQualityRating.for_score(score),
            evidence_count=evidence_count,
            independent_source_count=independent_source_count,
            validated_evidence_count=validated_evidence_count,
            timestamp_correlated=timestamp_correlated,
            contradiction_count=contradiction_count,
        )
        return quality, cls.status_for(quality)

    @staticmethod
    def status_for(quality: EvidenceQuality) -> FindingStatus:
        all_validated = (
            quality.evidence_count > 0
            and quality.validated_evidence_count == quality.evidence_count
        )
        independently_correlated = (
            quality.evidence_count >= 2
            and quality.independent_source_count >= 2
        )
        if (
            quality.score >= 80
            and all_validated
            and independently_correlated
            and quality.contradiction_count == 0
        ):
            return FindingStatus.VERIFIED
        if all_validated:
            return FindingStatus.VALIDATED
        if independently_correlated or quality.timestamp_correlated:
            return FindingStatus.CORRELATED
        return FindingStatus.HYPOTHESIS

    @classmethod
    def timestamps_correlate(
        cls,
        evidence_values: list[str],
        *,
        window_seconds: int = 300,
    ) -> bool:
        timestamps = [
            timestamp
            for value in evidence_values
            if (timestamp := cls._extract_timestamp(value)) is not None
        ]
        if len(timestamps) < 2:
            return False
        comparable = [
            value for kind, value in timestamps
            if kind == timestamps[0][0]
        ]
        return (
            len(comparable) >= 2
            and max(comparable) - min(comparable) <= window_seconds
        )

    @classmethod
    def _extract_timestamp(cls, value: str) -> tuple[str, float] | None:
        iso_match = cls._timestamp_patterns[0].search(value)
        if iso_match:
            normalized = iso_match.group(0).replace("Z", "+00:00")
            try:
                return "datetime", datetime.fromisoformat(normalized).timestamp()
            except ValueError:
                return None
        time_match = cls._timestamp_patterns[1].search(value)
        if not time_match:
            return None
        hours, minutes, seconds = time_match.group(0).split(":")
        return (
            "time",
            int(hours) * 3600 + int(minutes) * 60 + float(seconds),
        )
