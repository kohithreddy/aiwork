using System.Text.Json;
using AgentOrchestrator.Adapters.AzureDevOps;
using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Tests;

public sealed class AzureDevOpsProjectReadHandlerTests
{
    [Fact]
    public async Task ProducesNormalizedRecordAndEvidence()
    {
        var gateway = new FakeGateway();
        var handler = new AzureDevOpsProjectReadHandler(gateway, new FixedTimeProvider());

        var result = await handler.ExecuteAsync(
            TaskContractValidatorTests.TestTask(),
            CancellationToken.None);

        Assert.Equal(ExecutionStatus.Succeeded, result.Status);
        Assert.Equal(2, result.EvidenceReferences.Count);
        Assert.Equal("project", result.NormalizedRecords.Single().Fields["name"]);
        Assert.Equal(ValidationStatus.Valid, result.ValidationStatus);
    }

    private sealed class FakeGateway : IAzureDevOpsGateway
    {
        public Task<TargetProbeResult> DiscoverTargetAsync(
            TargetDescriptorV1 target,
            CancellationToken cancellationToken) =>
            Task.FromResult(
                new TargetProbeResult(
                    CapabilityAvailability.Supported,
                    TargetProduct.AzureDevOpsServices,
                    "Services",
                    "instance-1",
                    Evidence("probe"),
                    null));

        public Task<AzureDevOpsApiResponse> GetProjectAsync(
            TargetDescriptorV1 target,
            CancellationToken cancellationToken) =>
            Task.FromResult(
                new AzureDevOpsApiResponse(
                    JsonDocument.Parse(
                        """
                        {"id":"project-1","name":"project","state":"wellFormed","revision":2,"visibility":"private"}
                        """),
                    Evidence("project")));

        private static EvidenceReferenceV1 Evidence(string id) =>
            new(
                id,
                EvidenceKind.ApiResponse,
                "test",
                "target",
                TaskContractValidatorTests.At("2026-08-11T00:00:00Z"),
                "ABC");
    }

    private sealed class FixedTimeProvider : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() =>
            TaskContractValidatorTests.At("2026-08-11T00:00:00Z");
    }
}
