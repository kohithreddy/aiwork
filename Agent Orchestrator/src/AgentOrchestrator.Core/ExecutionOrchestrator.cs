using System.Globalization;
using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public sealed class ExecutionOrchestrator(
    ICapabilityCatalog capabilityCatalog,
    ISkillCatalog skillCatalog,
    IEnumerable<ICapabilityHandler> handlers,
    ITaskStateRepository taskStateRepository,
    TimeProvider timeProvider)
{
    private readonly Dictionary<string, ICapabilityHandler> _handlers =
        handlers.ToDictionary(x => x.CapabilityId, StringComparer.OrdinalIgnoreCase);

    public async Task<ResultContractV1> ExecuteAsync(
        TaskContractV1 task,
        CancellationToken cancellationToken,
        ExecutionEventPublisher? publish = null)
    {
        var trace = new ExecutionTrace(task, timeProvider, publish);
        await trace.EmitAsync(
            ExecutionEventKind.Lifecycle,
            ExecutionEventStatus.Started,
            "runtime.gateway",
            "runtime.router",
            "Task accepted",
            "The gateway accepted a versioned task contract.",
            new Dictionary<string, string?>
            {
                ["capabilityId"] = task.CapabilityId,
                ["idempotencyKey"] = task.IdempotencyKey
            },
            cancellationToken);

        var result = await taskStateRepository.ExecuteOnceAsync(
            task.IdempotencyKey,
            () => ExecuteCoreAsync(task, trace, cancellationToken));

        await trace.EmitAsync(
            ExecutionEventKind.Result,
            result.Status switch
            {
                ExecutionStatus.Succeeded => ExecutionEventStatus.Succeeded,
                ExecutionStatus.Rejected => ExecutionEventStatus.Rejected,
                _ => ExecutionEventStatus.Failed
            },
            "runtime.router",
            "runtime.gateway",
            "Result contract returned",
            "The orchestrator returned a normalized result contract to the caller.",
            new Dictionary<string, string?>
            {
                ["status"] = result.Status.ToString(),
                ["operationPerformed"] = result.OperationPerformed,
                ["retryable"] = result.Retryable.ToString()
            },
            cancellationToken);

        return result;
    }

    private async Task<ResultContractV1> ExecuteCoreAsync(
        TaskContractV1 task,
        ExecutionTrace trace,
        CancellationToken cancellationToken)
    {
        var startedAt = timeProvider.GetUtcNow();
        await trace.EmitAsync(
            ExecutionEventKind.Validation,
            ExecutionEventStatus.Started,
            "runtime.router",
            "runtime.router",
            "Contract validation started",
            "Schema, deadline, requester, target, and approval context are being validated.",
            cancellationToken: cancellationToken);

        var validationErrors = TaskContractValidator.Validate(task, startedAt);
        if (validationErrors.Count > 0)
        {
            return await FailAsync(
                task,
                startedAt,
                validationErrors,
                ExecutionStatus.Rejected,
                trace,
                cancellationToken: cancellationToken);
        }

        await trace.EmitAsync(
            ExecutionEventKind.Validation,
            ExecutionEventStatus.Succeeded,
            "runtime.router",
            "runtime.router",
            "Contract validated",
            "The task contract passed deterministic validation.",
            cancellationToken: cancellationToken);

        if (!capabilityCatalog.TryGet(task.CapabilityId, out var capability))
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("unsupported_capability", "The requested capability is not registered.", false,
                    CapabilityAvailability.Unsupported)],
                ExecutionStatus.Rejected,
                trace,
                cancellationToken: cancellationToken);
        }

        if (capability.HealthStatus != CapabilityAvailability.Supported)
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("capability_unavailable", "The capability is not currently available.",
                    capability.HealthStatus == CapabilityAvailability.TemporarilyUnavailable,
                    capability.HealthStatus)],
                ExecutionStatus.Failed,
                trace,
                capability,
                cancellationToken);
        }

        if (task.Target.Product != TargetProduct.Unknown &&
            !capability.SupportedTargets.Contains(task.Target.Product))
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("unsupported_target", "The capability does not support the requested target.",
                    false, CapabilityAvailability.Unsupported)],
                ExecutionStatus.Rejected,
                trace,
                capability,
                cancellationToken);
        }

        if (capability.ApprovalPolicy.Required && !task.ApprovalContext.IsApproved)
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("approval_required", "The operation requires explicit approval.", false)],
                ExecutionStatus.Rejected,
                trace,
                capability,
                cancellationToken);
        }

        await trace.EmitAsync(
            ExecutionEventKind.Routing,
            ExecutionEventStatus.Succeeded,
            "runtime.router",
            "runtime.swarm",
            "Capability resolved",
            $"The router selected '{capability.CapabilityId}' and its pinned execution profile.",
            new Dictionary<string, string?>
            {
                ["adapterId"] = capability.AdapterId,
                ["executionProfileId"] = capability.ExecutionProfileId,
                ["operationClassification"] = capability.OperationClassification.ToString()
            },
            cancellationToken);

        var skillError = ValidateSkills(capability);
        if (skillError is not null)
        {
            return await FailAsync(
                task,
                startedAt,
                [skillError],
                ExecutionStatus.Failed,
                trace,
                capability,
                cancellationToken);
        }

        if (!_handlers.TryGetValue(task.CapabilityId, out var handler))
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("handler_unavailable", "No execution handler is registered.", false,
                    CapabilityAvailability.ConfigurationRequired)],
                ExecutionStatus.Failed,
                trace,
                capability,
                cancellationToken);
        }

        await trace.EmitAsync(
            ExecutionEventKind.Specialist,
            ExecutionEventStatus.Started,
            "runtime.swarm",
            capability.ExecutionProfileId,
            "Specialist activated",
            "The adaptive swarm activated the authorized specialist profile.",
            new Dictionary<string, string?>
            {
                ["profileId"] = capability.ExecutionProfileId,
                ["skillPins"] = string.Join(
                    ", ",
                    capability.RequiredSkills.Select(skill => $"{skill.SkillId}@{skill.Version}"))
            },
            cancellationToken);

        var remaining = task.Deadline - startedAt;
        var timeout = remaining < capability.Timeout ? remaining : capability.Timeout;
        using var timeoutSource = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutSource.CancelAfter(timeout);

        try
        {
            await trace.EmitAsync(
                ExecutionEventKind.Capability,
                ExecutionEventStatus.Started,
                capability.ExecutionProfileId,
                "runtime.adapters",
                "Capability invocation started",
                $"The specialist invoked '{capability.CapabilityId}' through the adapter boundary.",
                new Dictionary<string, string?>
                {
                    ["adapterId"] = capability.AdapterId,
                    ["timeoutMs"] = timeout.TotalMilliseconds.ToString(
                        "0",
                        CultureInfo.InvariantCulture)
                },
                cancellationToken);

            var result = await handler.ExecuteAsync(task, timeoutSource.Token).ConfigureAwait(false);

            await trace.EmitAsync(
                ExecutionEventKind.Capability,
                result.Status == ExecutionStatus.Succeeded
                    ? ExecutionEventStatus.Succeeded
                    : ExecutionEventStatus.Failed,
                "runtime.adapters",
                capability.ExecutionProfileId,
                "Capability invocation completed",
                $"The adapter returned '{result.Status}'.",
                new Dictionary<string, string?>
                {
                    ["normalizedRecordCount"] = result.NormalizedRecords.Count.ToString(
                        CultureInfo.InvariantCulture),
                    ["evidenceReferenceCount"] = result.EvidenceReferences.Count.ToString(
                        CultureInfo.InvariantCulture),
                    ["validationStatus"] = result.ValidationStatus.ToString()
                },
                cancellationToken);

            foreach (var evidence in result.EvidenceReferences)
            {
                await trace.EmitAsync(
                    ExecutionEventKind.Evidence,
                    ExecutionEventStatus.Information,
                    capability.ExecutionProfileId,
                    "runtime.memory",
                    "Evidence recorded",
                    $"{evidence.Kind} evidence was attached to the task result.",
                    new Dictionary<string, string?>
                    {
                        ["evidenceId"] = evidence.EvidenceId,
                        ["source"] = evidence.Source,
                        ["target"] = evidence.Target,
                        ["contentDigest"] = evidence.ContentDigest,
                        ["location"] = evidence.Location
                    },
                    cancellationToken);
            }

            return result;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("deadline_exceeded", "The operation exceeded its deadline.", true,
                    CapabilityAvailability.TemporarilyUnavailable)],
                ExecutionStatus.Failed,
                trace,
                capability,
                cancellationToken);
        }
        catch (Exception exception)
        {
            return await FailAsync(
                task,
                startedAt,
                [Error("adapter_failure", "The adapter failed without returning a result contract.",
                    true, CapabilityAvailability.TemporarilyUnavailable,
                    new Dictionary<string, string?> { ["exceptionType"] = exception.GetType().Name })],
                ExecutionStatus.Failed,
                trace,
                capability,
                cancellationToken);
        }
    }

    private async Task<ResultContractV1> FailAsync(
        TaskContractV1 task,
        DateTimeOffset startedAt,
        IReadOnlyList<ErrorContractV1> errors,
        ExecutionStatus status,
        ExecutionTrace trace,
        CapabilityRegistrationV1? capability = null,
        CancellationToken cancellationToken = default)
    {
        var result = Failure(task, startedAt, errors, status, capability);
        await trace.EmitAsync(
            ExecutionEventKind.Error,
            status == ExecutionStatus.Rejected
                ? ExecutionEventStatus.Rejected
                : ExecutionEventStatus.Failed,
            capability?.ExecutionProfileId ?? "runtime.router",
            "runtime.gateway",
            status == ExecutionStatus.Rejected ? "Task rejected" : "Execution failed",
            string.Join(" ", errors.Select(error => error.Message)),
            new Dictionary<string, string?>
            {
                ["errorCodes"] = string.Join(", ", errors.Select(error => error.Code)),
                ["retryable"] = result.Retryable.ToString()
            },
            cancellationToken);
        return result;
    }

    private ErrorContractV1? ValidateSkills(CapabilityRegistrationV1 capability)
    {
        if (!skillCatalog.TryGetProfile(capability.ExecutionProfileId, out var profile))
        {
            return Error(
                "specialist_profile_missing",
                $"Execution profile '{capability.ExecutionProfileId}' is not registered.",
                false,
                CapabilityAvailability.ConfigurationRequired);
        }

        if (!profile.AllowedCapabilities.Contains(
                capability.CapabilityId,
                StringComparer.OrdinalIgnoreCase))
        {
            return Error(
                "specialist_capability_denied",
                "The execution profile is not authorized for this capability.",
                false,
                CapabilityAvailability.PermissionRequired);
        }

        foreach (var requiredSkill in capability.RequiredSkills)
        {
            if (!profile.Skills.Contains(requiredSkill) ||
                !skillCatalog.TryGetSkill(requiredSkill, out var skill) ||
                skill.Health != SkillHealth.Healthy)
            {
                return Error(
                    "required_skill_unavailable",
                    $"Required skill '{requiredSkill.SkillId}@{requiredSkill.Version}' is unavailable.",
                    false,
                    CapabilityAvailability.ConfigurationRequired);
            }
        }

        return null;
    }

    private ResultContractV1 Failure(
        TaskContractV1 task,
        DateTimeOffset startedAt,
        IReadOnlyList<ErrorContractV1> errors,
        ExecutionStatus status,
        CapabilityRegistrationV1? capability = null) =>
        new()
        {
            RequestId = task.RequestId,
            CorrelationId = task.CorrelationId,
            TaskId = task.TaskId,
            Source = "orchestrator",
            AdapterId = capability?.AdapterId ?? "none",
            AdapterVersion = capability?.AdapterVersion ?? "none",
            Status = status,
            OperationPerformed = "validation_and_routing",
            StartedAt = startedAt,
            CompletedAt = timeProvider.GetUtcNow(),
            Errors = errors,
            Retryable = errors.Any(x => x.Retryable),
            ValidationStatus = ValidationStatus.Invalid
        };

    private static ErrorContractV1 Error(
        string code,
        string message,
        bool retryable,
        CapabilityAvailability? availability = null,
        IReadOnlyDictionary<string, string?>? details = null) =>
        new(ContractVersions.V1, code, message, retryable, availability, details);

    private sealed class ExecutionTrace(
        TaskContractV1 task,
        TimeProvider timeProvider,
        ExecutionEventPublisher? publish)
    {
        private int _sequence;

        public ValueTask EmitAsync(
            ExecutionEventKind kind,
            ExecutionEventStatus status,
            string fromNodeId,
            string toNodeId,
            string title,
            string summary,
            IReadOnlyDictionary<string, string?>? payload = null,
            CancellationToken cancellationToken = default)
        {
            if (publish is null)
            {
                return ValueTask.CompletedTask;
            }

            var sequence = Interlocked.Increment(ref _sequence);
            return publish(
                new ExecutionEventV1
                {
                    EventId = $"{task.TaskId}:{sequence}",
                    RequestId = task.RequestId,
                    CorrelationId = task.CorrelationId,
                    TaskId = task.TaskId,
                    Sequence = sequence,
                    OccurredAt = timeProvider.GetUtcNow(),
                    Kind = kind,
                    Status = status,
                    FromNodeId = fromNodeId,
                    ToNodeId = toNodeId,
                    Title = title,
                    Summary = summary,
                    Payload = payload ?? new Dictionary<string, string?>()
                },
                cancellationToken);
        }
    }
}
