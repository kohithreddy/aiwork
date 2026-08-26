using System.Text.Json;
using System.Text.Json.Serialization;
using AgentOrchestrator.Adapters.AzureDevOps;
using AgentOrchestrator.Contracts;
using AgentOrchestrator.Core;

var builder = WebApplication.CreateBuilder(args);
var streamJsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);
streamJsonOptions.Converters.Add(new JsonStringEnumConverter());

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ITaskStateRepository, InMemoryTaskStateRepository>();
builder.Services.AddAzureDevOpsAdapter();
builder.Services.AddSingleton(CreateSkillCatalog());
builder.Services.AddSingleton<ISkillCatalog>(serviceProvider =>
    serviceProvider.GetRequiredService<SkillCatalog>());
builder.Services.AddSingleton(CreateCapabilityCatalog());
builder.Services.AddSingleton<ICapabilityCatalog>(serviceProvider =>
    serviceProvider.GetRequiredService<CapabilityCatalog>());
builder.Services.AddSingleton<
    IOrchestrationArchitectureCatalog,
    OrchestrationArchitectureCatalog>();
builder.Services.AddSingleton<ExecutionOrchestrator>();

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

app.Use(async (context, next) =>
{
    if (!context.Request.Headers.TryGetValue("x-correlation-id", out var correlationId) ||
        string.IsNullOrWhiteSpace(correlationId))
    {
        correlationId = Guid.NewGuid().ToString("N");
    }

    context.Response.Headers["x-correlation-id"] = correlationId.ToString();
    await next();
});

app.MapGet("/health/live", () => Results.Ok(new { status = "healthy" }));
app.MapGet("/health/ready", (
    ICapabilityCatalog capabilities,
    ISkillCatalog skills) =>
    Results.Ok(new
    {
        status = "ready",
        capabilityCount = capabilities.GetAll().Count,
        skillCount = skills.GetSkills().Count,
        profileCount = skills.GetProfiles().Count
    }));
app.MapGet("/v1/capabilities", (ICapabilityCatalog catalog) => catalog.GetAll());
app.MapGet("/v1/skills", (ISkillCatalog catalog) => new
{
    skills = catalog.GetSkills(),
    profiles = catalog.GetProfiles()
});
app.MapGet(
    "/v1/architecture",
    (IOrchestrationArchitectureCatalog catalog) => catalog.GetArchitecture());
app.MapPost("/v1/tasks/stream", async (
    TaskContractV1 task,
    HttpContext context,
    ExecutionOrchestrator orchestrator,
    CancellationToken cancellationToken) =>
{
    context.Response.ContentType = "application/x-ndjson";
    context.Response.Headers.CacheControl = "no-store";
    context.Response.Headers["x-accel-buffering"] = "no";
    await context.Response.StartAsync(cancellationToken);

    async ValueTask PublishAsync(
        ExecutionEventV1 executionEvent,
        CancellationToken publishCancellationToken)
    {
        await JsonSerializer.SerializeAsync(
            context.Response.Body,
            executionEvent,
            streamJsonOptions,
            publishCancellationToken);
        await context.Response.WriteAsync("\n", publishCancellationToken);
        await context.Response.Body.FlushAsync(publishCancellationToken);
    }

    await orchestrator.ExecuteAsync(task, cancellationToken, PublishAsync);
});
app.MapPost("/v1/tasks/execute", async (
    TaskContractV1 task,
    ExecutionOrchestrator orchestrator,
    CancellationToken cancellationToken) =>
{
    var result = await orchestrator.ExecuteAsync(task, cancellationToken);
    return result.Status switch
    {
        ExecutionStatus.Succeeded => Results.Ok(result),
        ExecutionStatus.Rejected => Results.Json(result, statusCode: StatusCodes.Status400BadRequest),
        _ => Results.Json(result, statusCode: StatusCodes.Status502BadGateway)
    };
});

app.Run();

static CapabilityCatalog CreateCapabilityCatalog() =>
    new(
    [
        new CapabilityRegistrationV1
        {
            CapabilityId = AzureDevOpsProjectReadHandler.RegisteredCapabilityId,
            AdapterId = "azure-devops",
            AdapterVersion = "1.0.0",
            OperationClassification = OperationClassification.ReadOnly,
            AccessBehavior = AccessBehavior.Read,
            RequiredPermissions = ["Project and Team: Read"],
            ApprovalPolicy = new ApprovalPolicyV1(
                false,
                [
                    OperationClassification.Write,
                    OperationClassification.Destructive,
                    OperationClassification.Privileged,
                    OperationClassification.Bulk,
                    OperationClassification.Structural
                ],
                "approval.default.v1"),
            SupportedTargets =
                [TargetProduct.AzureDevOpsServices, TargetProduct.AzureDevOpsServer],
            HealthStatus = CapabilityAvailability.Supported,
            Timeout = TimeSpan.FromSeconds(20),
            RetryPolicy = new RetryPolicyV1(
                3,
                TimeSpan.FromMilliseconds(250),
                TimeSpan.FromSeconds(3),
                0.2,
                30),
            PaginationBehavior = new PaginationPolicyV1(false, 1, 1, null),
            CostMetadata = new CostMetadataV1(0, 2, 4, "low"),
            DataClassification = DataClassification.Internal,
            SupportsIdempotency = true,
            FeatureLimitations =
            [
                "The first slice reads one project only.",
                "Windows Integrated authentication requires a domain-capable host."
            ],
            ExecutionProfileId = "specialist.azuredevops.reader",
            RequiredSkills =
                [new SkillReferenceV1("skill.azuredevops.project-read", "1.0.0")]
        }
    ]);

static SkillCatalog CreateSkillCatalog()
{
    var skills = new[]
    {
        Skill(
            "skill.planning.capability-routing",
            "Capability routing",
            "Build deterministic execution plans from registered capabilities.",
            ["orchestrator.plan"],
            ["read-only-default", "no-conversational-transport"]),
        Skill(
            "skill.azuredevops.project-read",
            "Azure DevOps project reader",
            "Discover an Azure DevOps target and normalize project metadata with evidence.",
            [AzureDevOpsProjectReadHandler.RegisteredCapabilityId],
            ["external-input-untrusted", "evidence-required", "read-only"]),
        Skill(
            "skill.validation.evidence",
            "Evidence validation",
            "Validate freshness, source authority, completeness, and contradictions.",
            ["evidence.validate"],
            ["deterministic-first", "no-root-cause-without-proof"]),
        Skill(
            "skill.composition.grounded-response",
            "Grounded response composition",
            "Compose responses that separate facts, conclusions, assumptions, and unavailable data.",
            ["response.compose"],
            ["citations-required", "no-fabrication"])
    };

    var profiles = new[]
    {
        Profile(
            "specialist.planner",
            "Orchestrator planner",
            "planner",
            "Transforms intent into a deterministic task graph with explicit policy, dependencies, deadlines, and approval boundaries.",
            10,
            [new SkillReferenceV1("skill.planning.capability-routing", "1.0.0")],
            ["orchestrator.plan"],
            ["Read-only by default", "Approval context required for elevated plans"]),
        Profile(
            "specialist.azuredevops.reader",
            "Azure DevOps reader",
            "executor",
            "Reads Azure DevOps targets with least-privileged access while preserving authoritative evidence.",
            20,
            [new SkillReferenceV1("skill.azuredevops.project-read", "1.0.0")],
            [AzureDevOpsProjectReadHandler.RegisteredCapabilityId],
            ["External responses are untrusted", "Evidence references required"]),
        Profile(
            "specialist.validator",
            "Evidence validator",
            "validator",
            "Tests evidence for authority, freshness, completeness, consistency, and support.",
            30,
            [new SkillReferenceV1("skill.validation.evidence", "1.0.0")],
            ["evidence.validate"],
            ["No root-cause conclusion without proof", "Contradictions remain explicit"]),
        Profile(
            "specialist.composer",
            "Grounded composer",
            "composer",
            "Creates concise answers from validated records while keeping facts and uncertainty distinct.",
            40,
            [new SkillReferenceV1("skill.composition.grounded-response", "1.0.0")],
            ["response.compose"],
            ["Citations required for material claims", "Unavailable data is never fabricated"])
    };

    return new SkillCatalog(skills, profiles);
}

static SkillManifestV1 Skill(
    string id,
    string name,
    string purpose,
    IReadOnlyList<string> capabilities,
    IReadOnlyList<string> labels) =>
    new()
    {
        SkillId = id,
        Version = "1.0.0",
        DisplayName = name,
        Purpose = purpose,
        CapabilityIds = capabilities,
        PolicyLabels = labels,
        ExecutionConstraints =
        [
            "Tasks and results use versioned contracts.",
            "Skills cannot directly transport tasks between specialists.",
            "Skill upgrades require compatibility and evaluation checks."
        ],
        MinimumRuntimeVersion = "1.0.0",
        EvaluationSuiteId = $"{id}.eval.v1",
        ContentDigest = Convert.ToHexString(
            System.Security.Cryptography.SHA256.HashData(
                System.Text.Encoding.UTF8.GetBytes($"{id}|1.0.0|{purpose}")))
    };

static SpecialistProfileV1 Profile(
    string id,
    string name,
    string role,
    string purpose,
    int executionOrder,
    IReadOnlyList<SkillReferenceV1> skills,
    IReadOnlyList<string> capabilities,
    IReadOnlyList<string> boundaries) =>
    new()
    {
        ProfileId = id,
        Version = "1.0.0",
        DisplayName = name,
        Role = role,
        Purpose = purpose,
        ExecutionOrder = executionOrder,
        Skills = skills,
        AllowedCapabilities = capabilities,
        AllowedOperations = [OperationClassification.ReadOnly],
        Boundaries = boundaries,
        MaximumDataClassification = DataClassification.Confidential
    };

public partial class Program;
