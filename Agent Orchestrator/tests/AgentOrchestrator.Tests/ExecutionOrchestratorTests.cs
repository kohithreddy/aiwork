using AgentOrchestrator.Contracts;
using AgentOrchestrator.Core;

namespace AgentOrchestrator.Tests;

public sealed class ExecutionOrchestratorTests
{
    [Fact]
    public async Task ExecutesSameIdempotencyKeyOnlyOnce()
    {
        var handler = new CountingHandler();
        var orchestrator = CreateOrchestrator(handler);
        var task = TaskContractValidatorTests.TestTask();

        var first = orchestrator.ExecuteAsync(task, CancellationToken.None);
        var second = orchestrator.ExecuteAsync(task, CancellationToken.None);
        var results = await Task.WhenAll(first, second);

        Assert.Equal(1, handler.ExecutionCount);
        Assert.Same(results[0], results[1]);
    }

    [Fact]
    public async Task RejectsMissingRequiredSkill()
    {
        var capability = Registration() with
        {
            RequiredSkills = [new SkillReferenceV1("skill.missing", "1.0.0")]
        };
        var orchestrator = new ExecutionOrchestrator(
            new CapabilityCatalog([capability]),
            new SkillCatalog([], [Profile()]),
            [new CountingHandler()],
            new InMemoryTaskStateRepository(),
            new FixedTimeProvider());

        var result = await orchestrator.ExecuteAsync(
            TaskContractValidatorTests.TestTask(),
            CancellationToken.None);

        Assert.Equal(ExecutionStatus.Failed, result.Status);
        Assert.Contains(result.Errors, x => x.Code == "required_skill_unavailable");
    }

    [Fact]
    public async Task PublishesOrderedEventsFromTheRealExecutionPath()
    {
        var events = new List<ExecutionEventV1>();
        var orchestrator = CreateOrchestrator(new CountingHandler());

        var result = await orchestrator.ExecuteAsync(
            TaskContractValidatorTests.TestTask(),
            CancellationToken.None,
            (executionEvent, _) =>
            {
                events.Add(executionEvent);
                return ValueTask.CompletedTask;
            });

        Assert.Equal(ExecutionStatus.Succeeded, result.Status);
        Assert.NotEmpty(events);
        Assert.Equal(
            Enumerable.Range(1, events.Count),
            events.Select(executionEvent => executionEvent.Sequence));
        Assert.Contains(
            events,
            executionEvent => executionEvent.Kind == ExecutionEventKind.Routing &&
                              executionEvent.ToNodeId == "runtime.swarm");
        Assert.Contains(
            events,
            executionEvent => executionEvent.Kind == ExecutionEventKind.Specialist &&
                              executionEvent.ToNodeId == "specialist.azuredevops.reader");
        Assert.Contains(
            events,
            executionEvent => executionEvent.Kind == ExecutionEventKind.Capability &&
                              executionEvent.ToNodeId == "runtime.adapters");
        Assert.Equal(ExecutionEventKind.Result, events[^1].Kind);
        Assert.Equal(ExecutionEventStatus.Succeeded, events[^1].Status);
    }

    [Fact]
    public async Task PublishesAResultEventForAnIdempotentReplay()
    {
        var handler = new CountingHandler();
        var orchestrator = CreateOrchestrator(handler);
        var task = TaskContractValidatorTests.TestTask();
        await orchestrator.ExecuteAsync(task, CancellationToken.None);
        var replayEvents = new List<ExecutionEventV1>();

        var result = await orchestrator.ExecuteAsync(
            task,
            CancellationToken.None,
            (executionEvent, _) =>
            {
                replayEvents.Add(executionEvent);
                return ValueTask.CompletedTask;
            });

        Assert.Equal(ExecutionStatus.Succeeded, result.Status);
        Assert.Equal(1, handler.ExecutionCount);
        Assert.Equal(
            [ExecutionEventKind.Lifecycle, ExecutionEventKind.Result],
            replayEvents.Select(executionEvent => executionEvent.Kind));
    }

    private static ExecutionOrchestrator CreateOrchestrator(CountingHandler handler)
    {
        var skill = new SkillManifestV1
        {
            SkillId = "skill.azuredevops.project-read",
            Version = "1.0.0",
            DisplayName = "Reader",
            Purpose = "Read project",
            MinimumRuntimeVersion = "1.0.0",
            EvaluationSuiteId = "eval",
            ContentDigest = "ABC"
        };

        return new ExecutionOrchestrator(
            new CapabilityCatalog([Registration()]),
            new SkillCatalog([skill], [Profile()]),
            [handler],
            new InMemoryTaskStateRepository(),
            new FixedTimeProvider());
    }

    private static CapabilityRegistrationV1 Registration() =>
        new()
        {
            CapabilityId = "azuredevops.projects.get",
            AdapterId = "test",
            AdapterVersion = "1.0.0",
            OperationClassification = OperationClassification.ReadOnly,
            AccessBehavior = AccessBehavior.Read,
            ApprovalPolicy = new ApprovalPolicyV1(false, [], "test"),
            SupportedTargets = [TargetProduct.AzureDevOpsServices],
            HealthStatus = CapabilityAvailability.Supported,
            Timeout = TimeSpan.FromSeconds(5),
            RetryPolicy = new RetryPolicyV1(1, TimeSpan.Zero, TimeSpan.Zero, 0, 1),
            PaginationBehavior = new PaginationPolicyV1(false, 1, 1, null),
            CostMetadata = new CostMetadataV1(0, 1, 1, "low"),
            DataClassification = DataClassification.Internal,
            SupportsIdempotency = true,
            ExecutionProfileId = "specialist.azuredevops.reader",
            RequiredSkills =
                [new SkillReferenceV1("skill.azuredevops.project-read", "1.0.0")]
        };

    private static SpecialistProfileV1 Profile() =>
        new()
        {
            ProfileId = "specialist.azuredevops.reader",
            Version = "1.0.0",
            Role = "executor",
            Skills = [new SkillReferenceV1("skill.azuredevops.project-read", "1.0.0")],
            AllowedCapabilities = ["azuredevops.projects.get"],
            AllowedOperations = [OperationClassification.ReadOnly],
            MaximumDataClassification = DataClassification.Internal
        };

    private sealed class CountingHandler : ICapabilityHandler
    {
        public int ExecutionCount { get; private set; }
        public string CapabilityId => "azuredevops.projects.get";

        public async Task<ResultContractV1> ExecuteAsync(
            TaskContractV1 task,
            CancellationToken cancellationToken)
        {
            ExecutionCount++;
            await Task.Delay(10, cancellationToken);
            return new ResultContractV1
            {
                RequestId = task.RequestId,
                CorrelationId = task.CorrelationId,
                TaskId = task.TaskId,
                Source = "test",
                AdapterId = "test",
                AdapterVersion = "1.0.0",
                Status = ExecutionStatus.Succeeded,
                OperationPerformed = "test",
                StartedAt = TaskContractValidatorTests.At("2026-08-11T00:00:00Z"),
                CompletedAt = TaskContractValidatorTests.At("2026-08-11T00:00:01Z"),
                ValidationStatus = ValidationStatus.Valid
            };
        }
    }

    private sealed class FixedTimeProvider : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() =>
            TaskContractValidatorTests.At("2026-08-11T00:00:00Z");
    }
}
