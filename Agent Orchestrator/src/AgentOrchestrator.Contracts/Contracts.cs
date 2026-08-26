using System.Text.Json;

namespace AgentOrchestrator.Contracts;

public static class ContractVersions
{
    public const string V1 = "1.0";
}

public enum OperationClassification
{
    ReadOnly,
    Write,
    Destructive,
    Privileged,
    Bulk,
    Structural
}

public enum AccessBehavior
{
    Read,
    Write
}

public enum DataClassification
{
    Public,
    Internal,
    Confidential,
    HighlyConfidential
}

public enum TargetProduct
{
    Unknown,
    AzureDevOpsServices,
    AzureDevOpsServer
}

public enum AuthenticationMethod
{
    ManagedIdentity,
    WorkloadIdentity,
    PersonalAccessToken,
    WindowsIntegrated
}

public enum CapabilityAvailability
{
    Supported,
    Unsupported,
    PermissionRequired,
    ConfigurationRequired,
    RequiresUpgrade,
    TemporarilyUnavailable
}

public enum ExecutionStatus
{
    Succeeded,
    PartiallySucceeded,
    Failed,
    Rejected
}

public enum ValidationStatus
{
    NotValidated,
    Valid,
    Invalid,
    Incomplete,
    Contradictory,
    Stale
}

public enum EvidenceKind
{
    AuthoritativeRecord,
    ApiResponse,
    Log,
    Configuration,
    DerivedArtifact
}

public enum SkillHealth
{
    Healthy,
    Degraded,
    Disabled
}

public enum RuntimeNodeKind
{
    Gateway,
    Router,
    Swarm,
    Specialist,
    Adapter,
    Memory,
    Learning
}

public enum SwarmTopology
{
    Hierarchical,
    Mesh,
    Adaptive
}

public enum RuntimeHealth
{
    Healthy,
    Degraded,
    Unavailable
}

public enum RuntimeFlowKind
{
    Intent,
    TaskContract,
    CapabilityInvocation,
    Evidence,
    Memory,
    Feedback,
    Policy
}

public enum ExecutionEventKind
{
    Lifecycle,
    Validation,
    Routing,
    Specialist,
    Capability,
    Evidence,
    Result,
    Error
}

public enum ExecutionEventStatus
{
    Started,
    Succeeded,
    Failed,
    Rejected,
    Information
}

public sealed record TargetDescriptorV1(
    Uri BaseUri,
    string OrganizationOrCollection,
    string Project,
    TargetProduct Product,
    AuthenticationMethod AuthenticationMethod,
    string? ProductVersion = null);

public sealed record ApprovalContextV1(
    bool IsApproved,
    string? ApprovalId = null,
    string? ApprovedBy = null,
    DateTimeOffset? ApprovedAt = null,
    string? Scope = null);

public sealed record RequesterContextV1(
    string SubjectId,
    string DisplayName,
    IReadOnlyList<string> Roles);

public sealed record TaskContractV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string RequestId { get; init; }
    public required string CorrelationId { get; init; }
    public required string TaskId { get; init; }
    public string? ParentTaskId { get; init; }
    public required string CapabilityId { get; init; }
    public required TargetDescriptorV1 Target { get; init; }
    public JsonElement Parameters { get; init; }
    public IReadOnlyList<string> Dependencies { get; init; } = [];
    public required DateTimeOffset Deadline { get; init; }
    public required string IdempotencyKey { get; init; }
    public required ApprovalContextV1 ApprovalContext { get; init; }
    public required RequesterContextV1 RequesterContext { get; init; }
    public DataClassification DataClassification { get; init; } = DataClassification.Internal;
}

public sealed record EvidenceReferenceV1(
    string EvidenceId,
    EvidenceKind Kind,
    string Source,
    string Target,
    DateTimeOffset RetrievedAt,
    string ContentDigest,
    string? Location = null);

public sealed record NormalizedRecordV1(
    string RecordType,
    IReadOnlyDictionary<string, string?> Fields);

public sealed record ErrorContractV1(
    string SchemaVersion,
    string Code,
    string Message,
    bool Retryable,
    CapabilityAvailability? Availability = null,
    IReadOnlyDictionary<string, string?>? Details = null);

public sealed record ResultContractV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string RequestId { get; init; }
    public required string CorrelationId { get; init; }
    public required string TaskId { get; init; }
    public required string Source { get; init; }
    public required string AdapterId { get; init; }
    public required string AdapterVersion { get; init; }
    public required ExecutionStatus Status { get; init; }
    public IReadOnlyList<NormalizedRecordV1> NormalizedRecords { get; init; } = [];
    public IReadOnlyList<EvidenceReferenceV1> EvidenceReferences { get; init; } = [];
    public required string OperationPerformed { get; init; }
    public required DateTimeOffset StartedAt { get; init; }
    public required DateTimeOffset CompletedAt { get; init; }
    public IReadOnlyList<string> Assumptions { get; init; } = [];
    public IReadOnlyList<string> Warnings { get; init; } = [];
    public IReadOnlyList<ErrorContractV1> Errors { get; init; } = [];
    public bool Retryable { get; init; }
    public ValidationStatus ValidationStatus { get; init; } = ValidationStatus.NotValidated;
}

public sealed record RetryPolicyV1(
    int MaximumAttempts,
    TimeSpan InitialDelay,
    TimeSpan MaximumDelay,
    double JitterFactor,
    int RetryBudgetPerMinute);

public sealed record PaginationPolicyV1(
    bool IsSupported,
    int DefaultPageSize,
    int MaximumPageSize,
    string? ContinuationTokenField);

public sealed record CostMetadataV1(
    decimal EstimatedModelTokens,
    decimal EstimatedApiCalls,
    decimal EstimatedStorageKilobytes,
    string CostTier);

public sealed record ApprovalPolicyV1(
    bool Required,
    IReadOnlyList<OperationClassification> RequiredFor,
    string PolicyId);

public sealed record CapabilityRegistrationV1
{
    public string SchemaVersion { get; init; } =
        AgentOrchestrator.Contracts.ContractVersions.V1;
    public required string CapabilityId { get; init; }
    public required string AdapterId { get; init; }
    public required string AdapterVersion { get; init; }
    public IReadOnlyList<string> ContractVersions { get; init; } =
        [AgentOrchestrator.Contracts.ContractVersions.V1];
    public required OperationClassification OperationClassification { get; init; }
    public required AccessBehavior AccessBehavior { get; init; }
    public IReadOnlyList<string> RequiredPermissions { get; init; } = [];
    public required ApprovalPolicyV1 ApprovalPolicy { get; init; }
    public IReadOnlyList<TargetProduct> SupportedTargets { get; init; } = [];
    public required CapabilityAvailability HealthStatus { get; init; }
    public required TimeSpan Timeout { get; init; }
    public required RetryPolicyV1 RetryPolicy { get; init; }
    public required PaginationPolicyV1 PaginationBehavior { get; init; }
    public required CostMetadataV1 CostMetadata { get; init; }
    public required DataClassification DataClassification { get; init; }
    public required bool SupportsIdempotency { get; init; }
    public IReadOnlyList<string> FeatureLimitations { get; init; } = [];
    public required string ExecutionProfileId { get; init; }
    public IReadOnlyList<SkillReferenceV1> RequiredSkills { get; init; } = [];
}

public sealed record SkillReferenceV1(string SkillId, string Version);

public sealed record SkillManifestV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string SkillId { get; init; }
    public required string Version { get; init; }
    public required string DisplayName { get; init; }
    public required string Purpose { get; init; }
    public IReadOnlyList<string> CapabilityIds { get; init; } = [];
    public IReadOnlyList<string> InputContractVersions { get; init; } =
        [AgentOrchestrator.Contracts.ContractVersions.V1];
    public IReadOnlyList<string> OutputContractVersions { get; init; } =
        [AgentOrchestrator.Contracts.ContractVersions.V1];
    public IReadOnlyList<string> PolicyLabels { get; init; } = [];
    public IReadOnlyList<string> ExecutionConstraints { get; init; } = [];
    public required string MinimumRuntimeVersion { get; init; }
    public required string EvaluationSuiteId { get; init; }
    public required string ContentDigest { get; init; }
    public SkillHealth Health { get; init; } = SkillHealth.Healthy;
}

public sealed record SpecialistProfileV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string ProfileId { get; init; }
    public required string Version { get; init; }
    public required string Role { get; init; }
    public string DisplayName { get; init; } = "";
    public string Purpose { get; init; } = "";
    public int ExecutionOrder { get; init; }
    public IReadOnlyList<SkillReferenceV1> Skills { get; init; } = [];
    public IReadOnlyList<string> AllowedCapabilities { get; init; } = [];
    public IReadOnlyList<OperationClassification> AllowedOperations { get; init; } = [];
    public IReadOnlyList<string> Boundaries { get; init; } = [];
    public required DataClassification MaximumDataClassification { get; init; }
}

public sealed record RuntimePositionV1(int X, int Y);

public sealed record RuntimeNodeV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string NodeId { get; init; }
    public required RuntimeNodeKind Kind { get; init; }
    public required string DisplayName { get; init; }
    public required string Role { get; init; }
    public required string Description { get; init; }
    public required string Layer { get; init; }
    public required RuntimePositionV1 Position { get; init; }
    public RuntimeHealth Health { get; init; } = RuntimeHealth.Healthy;
    public string? ProfileId { get; init; }
    public string? Version { get; init; }
    public IReadOnlyList<SkillReferenceV1> Skills { get; init; } = [];
    public IReadOnlyList<string> Capabilities { get; init; } = [];
    public IReadOnlyList<string> Boundaries { get; init; } = [];
    public DataClassification MaximumDataClassification { get; init; } =
        DataClassification.Internal;
}

public sealed record RuntimeEdgeV1(
    string EdgeId,
    string FromNodeId,
    string ToNodeId,
    RuntimeFlowKind Flow,
    string Label);

public sealed record OrchestrationArchitectureV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string ArchitectureId { get; init; }
    public required string Version { get; init; }
    public required SwarmTopology Topology { get; init; }
    public required string Name { get; init; }
    public required string Description { get; init; }
    public IReadOnlyList<string> Principles { get; init; } = [];
    public IReadOnlyList<RuntimeNodeV1> Nodes { get; init; } = [];
    public IReadOnlyList<RuntimeEdgeV1> Edges { get; init; } = [];
}

public sealed record ExecutionEventV1
{
    public string SchemaVersion { get; init; } = ContractVersions.V1;
    public required string EventId { get; init; }
    public required string RequestId { get; init; }
    public required string CorrelationId { get; init; }
    public required string TaskId { get; init; }
    public required int Sequence { get; init; }
    public required DateTimeOffset OccurredAt { get; init; }
    public required ExecutionEventKind Kind { get; init; }
    public required ExecutionEventStatus Status { get; init; }
    public required string FromNodeId { get; init; }
    public required string ToNodeId { get; init; }
    public required string Title { get; init; }
    public required string Summary { get; init; }
    public IReadOnlyDictionary<string, string?> Payload { get; init; } =
        new Dictionary<string, string?>();
}
