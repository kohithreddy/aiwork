from __future__ import annotations

from dataclasses import dataclass

from app.config.settings import Settings
from app.core.compliance import ComplianceGuardrail, TRIP_WARNING
from app.models.schemas import McpProviderState


@dataclass(slots=True)
class _Provider:
    name: str
    available: bool = False
    enabled: bool = False
    approved: bool = False


class McpRegistry:
    """Feature-gated provider registry. Transport implementations are intentionally absent."""

    DEFAULT_PROVIDERS = ("azure-devops", "kusto", "incident-management")

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        approved = set(settings.mcp_approved_providers)
        self.guardrail = ComplianceGuardrail()
        self._providers = {
            name: _Provider(name=name, approved=name in approved)
            for name in self.DEFAULT_PROVIDERS
        }

    def list(self) -> list[McpProviderState]:
        return [
            McpProviderState(
                name=provider.name,
                enabled=self.settings.mcp_enabled and provider.enabled,
                approved=provider.approved,
                available=provider.available,
                warning=TRIP_WARNING,
            )
            for provider in self._providers.values()
        ]

    def set_enabled(
        self,
        name: str,
        *,
        enabled: bool,
        approved: bool,
        contains_customer_data: bool = False,
        warning_acknowledged: bool = False,
    ) -> McpProviderState:
        if name not in self._providers:
            raise KeyError(f"Unknown MCP provider: {name}")
        provider = self._providers[name]
        if enabled:
            self.guardrail.assert_mcp_use_allowed(
                globally_enabled=self.settings.mcp_enabled,
                provider_enabled=True,
                provider_approved=approved and provider.approved,
                contains_customer_data=contains_customer_data,
                warning_acknowledged=warning_acknowledged,
            )
        provider.enabled = enabled
        return next(item for item in self.list() if item.name == name)

    def invoke(self, name: str, *_: object, **__: object) -> None:
        raise NotImplementedError(
            f"MCP provider '{name}' is a registry stub; no external transmission is implemented."
        )

