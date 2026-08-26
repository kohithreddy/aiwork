using System.Globalization;
using System.Text.Json;
using AgentOrchestrator.Contracts;
using AgentOrchestrator.Core;

namespace AgentOrchestrator.Tests;

public sealed class TaskContractValidatorTests
{
    [Fact]
    public void RejectsNonHttpsTarget()
    {
        var task = TestTask() with
        {
            Target = TestTask().Target with
            {
                BaseUri = new Uri("http://server/collection")
            }
        };

        var errors = TaskContractValidator.Validate(
            task,
            At("2026-08-11T00:00:00Z"));

        Assert.Contains(errors, x => x.Code == "https_required");
    }

    [Fact]
    public void AcceptsCompleteVersionOneTask()
    {
        var errors = TaskContractValidator.Validate(
            TestTask(),
            At("2026-08-11T00:00:00Z"));

        Assert.Empty(errors);
    }

    internal static TaskContractV1 TestTask() =>
        new()
        {
            RequestId = "request-1",
            CorrelationId = "correlation-1",
            TaskId = "task-1",
            CapabilityId = "azuredevops.projects.get",
            Target = new TargetDescriptorV1(
                new Uri("https://dev.azure.com/example/"),
                "example",
                "project",
                TargetProduct.AzureDevOpsServices,
                AuthenticationMethod.ManagedIdentity),
            Parameters = JsonSerializer.SerializeToElement(new { }),
            Deadline = At("2026-08-12T00:00:00Z"),
            IdempotencyKey = "idempotency-1",
            ApprovalContext = new ApprovalContextV1(false),
            RequesterContext = new RequesterContextV1("subject-1", "Test", ["reader"])
        };

    internal static DateTimeOffset At(string value) =>
        DateTimeOffset.Parse(value, CultureInfo.InvariantCulture);
}
