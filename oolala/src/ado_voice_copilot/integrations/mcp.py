from __future__ import annotations

from enum import Enum
from typing import Any, Callable, Protocol

from pydantic import BaseModel, ConfigDict, Field

from ..config import MCPConfig
from ..redaction import Redactor


class MCPService(str, Enum):
    AZURE_DEVOPS = "azure_devops"
    BLUEBIRD = "bluebird"
    KUSTO = "kusto"
    ICM = "icm"
    MICROSOFT_LEARN = "microsoft_learn"


class MCPRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service: MCPService
    tool: str = Field(min_length=1)
    arguments: dict[str, Any] = Field(default_factory=dict)
    justification: str = Field(min_length=1)


class MCPResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service: MCPService
    tool: str
    content: Any


class MCPTransport(Protocol):
    def invoke(self, request: MCPRequest) -> MCPResponse:
        ...


ApprovalCallback = Callable[[MCPRequest], bool]


class DisabledMCPTransport:
    def invoke(self, request: MCPRequest) -> MCPResponse:
        raise RuntimeError(
            "No MCP transport is configured. Add an application-owned adapter."
        )


class MCPGateway:
    """Feature-flagged boundary; it never discovers or calls services itself."""

    def __init__(
        self,
        config: MCPConfig,
        transport: MCPTransport | None = None,
        approval_callback: ApprovalCallback | None = None,
        redactor: Redactor | None = None,
    ) -> None:
        self.config = config
        self.transport = transport or DisabledMCPTransport()
        self.approval_callback = approval_callback
        self.redactor = redactor or Redactor()

    def invoke(self, request: MCPRequest) -> MCPResponse:
        if not self.config.enabled:
            raise PermissionError("MCP integration is disabled.")
        service_config = self.config.services.get(request.service.value)
        if service_config is None or not service_config.enabled:
            raise PermissionError(
                f"MCP service '{request.service.value}' is disabled."
            )
        safe_request = request.model_copy(
            update={
                "arguments": self.redactor.redact_value(request.arguments),
                "justification": self.redactor.redact(
                    request.justification
                ).text,
            }
        )
        if self.approval_callback is None:
            raise PermissionError("MCP invocation requires an approval callback.")
        if not self.approval_callback(safe_request):
            raise PermissionError("MCP invocation was not approved.")
        response = self.transport.invoke(safe_request)
        return response.model_copy(
            update={"content": self.redactor.redact_value(response.content)}
        )
