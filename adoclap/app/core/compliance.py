from __future__ import annotations

TRIP_WARNING = "Verify current TRiP approval requirements before use."


class ComplianceGuardrail:
    """Central policy checks for optional integrations."""

    def mcp_customer_data_warning(self) -> str:
        return TRIP_WARNING

    def assert_mcp_use_allowed(
        self,
        *,
        globally_enabled: bool,
        provider_enabled: bool,
        provider_approved: bool,
        contains_customer_data: bool,
        warning_acknowledged: bool,
    ) -> None:
        if not globally_enabled:
            raise PermissionError("MCP support is disabled")
        if not provider_enabled or not provider_approved:
            raise PermissionError("MCP provider is not explicitly enabled and approved")
        if contains_customer_data and not warning_acknowledged:
            raise PermissionError(TRIP_WARNING)

