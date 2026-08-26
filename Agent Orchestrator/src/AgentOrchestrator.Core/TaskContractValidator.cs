using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public static class TaskContractValidator
{
    public static IReadOnlyList<ErrorContractV1> Validate(TaskContractV1 task, DateTimeOffset now)
    {
        var errors = new List<ErrorContractV1>();

        Required(task.SchemaVersion, nameof(task.SchemaVersion), errors);
        Required(task.RequestId, nameof(task.RequestId), errors);
        Required(task.CorrelationId, nameof(task.CorrelationId), errors);
        Required(task.TaskId, nameof(task.TaskId), errors);
        Required(task.CapabilityId, nameof(task.CapabilityId), errors);
        Required(task.IdempotencyKey, nameof(task.IdempotencyKey), errors);
        Required(task.RequesterContext?.SubjectId, "RequesterContext.SubjectId", errors);

        if (!string.Equals(task.SchemaVersion, ContractVersions.V1, StringComparison.Ordinal))
        {
            errors.Add(Error(
                "unsupported_schema_version",
                $"Task schema '{task.SchemaVersion}' is not supported."));
        }

        if (task.Target is null)
        {
            errors.Add(Error("target_required", "Target is required."));
        }
        else
        {
            Required(task.Target.OrganizationOrCollection, "Target.OrganizationOrCollection", errors);
            Required(task.Target.Project, "Target.Project", errors);

            if (task.Target.BaseUri.Scheme != Uri.UriSchemeHttps)
            {
                errors.Add(Error("https_required", "Target.BaseUri must use HTTPS."));
            }
        }

        if (task.Deadline <= now)
        {
            errors.Add(Error("deadline_expired", "Task deadline has expired."));
        }

        return errors;
    }

    private static void Required(
        string? value,
        string field,
        List<ErrorContractV1> errors)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add(Error("required_field_missing", $"{field} is required."));
        }
    }

    private static ErrorContractV1 Error(string code, string message) =>
        new(ContractVersions.V1, code, message, false);
}
