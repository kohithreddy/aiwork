from __future__ import annotations

import pytest

from ado_voice_copilot.config import MCPConfig, MCPServiceConfig
from ado_voice_copilot.integrations import (
    MCPGateway,
    MCPRequest,
    MCPResponse,
    MCPService,
)


class RecordingTransport:
    def __init__(self) -> None:
        self.requests = []

    def invoke(self, request: MCPRequest) -> MCPResponse:
        self.requests.append(request)
        return MCPResponse(
            service=request.service,
            tool=request.tool,
            content={"owner": "person@example.com"},
        )


def request() -> MCPRequest:
    return MCPRequest(
        service=MCPService.AZURE_DEVOPS,
        tool="get_work_item",
        arguments={"id": 123, "token": "plain-secret-value"},
        justification="Validate approved case evidence",
    )


def enabled_config(service_enabled: bool = True) -> MCPConfig:
    return MCPConfig(
        enabled=True,
        require_approval=True,
        services={
            "azure_devops": MCPServiceConfig(enabled=service_enabled)
        },
    )


def test_mcp_is_disabled_by_default():
    with pytest.raises(PermissionError, match="disabled"):
        MCPGateway(MCPConfig()).invoke(request())


def test_mcp_requires_service_flag_and_approval_callback():
    with pytest.raises(PermissionError, match="service"):
        MCPGateway(enabled_config(False)).invoke(request())
    with pytest.raises(PermissionError, match="approval callback"):
        MCPGateway(enabled_config()).invoke(request())
    with pytest.raises(PermissionError, match="not approved"):
        MCPGateway(
            enabled_config(), approval_callback=lambda _: False
        ).invoke(request())


def test_mcp_invokes_only_after_approval_and_redacts_boundary():
    transport = RecordingTransport()
    response = MCPGateway(
        enabled_config(),
        transport=transport,
        approval_callback=lambda _: True,
    ).invoke(request())

    assert len(transport.requests) == 1
    assert transport.requests[0].arguments["token"] == "<REDACTED:SECRET>"
    assert response.content["owner"] == "<REDACTED:EMAIL>"
