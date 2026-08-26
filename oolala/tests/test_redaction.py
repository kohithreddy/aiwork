from __future__ import annotations

import pytest
from pydantic import ValidationError

from ado_voice_copilot.config import PrivacyConfig
from ado_voice_copilot.redaction import Redactor


@pytest.mark.parametrize(
    ("value", "secret", "category"),
    [
        ("Authorization: Bearer abcdefghijklmnop.qrstuv", "abcdefghijkl", "BEARER_TOKEN"),
        ("pat=ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890abcd", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "PAT"),
        ("https://x.blob.core.windows.net/c?a=1&sig=verySecretSignature&sv=2023", "verySecretSignature", "SAS_VALUE"),
        ("client_secret=hunter2-secret", "hunter2-secret", "SECRET"),
        ("connection_string=Server=db;Password=unsafe;User Id=u", "Password=unsafe", "CONNECTION_STRING"),
        ("contact jane.doe@example.com", "jane.doe@example.com", "EMAIL"),
        ("tenant_id=12345678-1234-1234-1234-123456789abc", "12345678-1234-1234-1234-123456789abc", "TENANT_ID"),
    ],
)
def test_redacts_required_sensitive_patterns(value, secret, category):
    result = Redactor().redact(value)

    assert secret not in result.text
    assert f"<REDACTED:{category}>" in result.text
    assert result.count >= 1


def test_redacts_sensitive_mapping_keys_recursively():
    result = Redactor().redact_value(
        {
            "token": "plain-value",
            "nested": {"api_key": "also-plain"},
            "message": "email is person@example.com",
        }
    )

    assert result["token"] == "<REDACTED:SECRET>"
    assert result["nested"]["api_key"] == "<REDACTED:SECRET>"
    assert "person@example.com" not in result["message"]


def test_redaction_policies_cannot_be_disabled():
    with pytest.raises(ValidationError):
        PrivacyConfig(redact_outputs=False)
