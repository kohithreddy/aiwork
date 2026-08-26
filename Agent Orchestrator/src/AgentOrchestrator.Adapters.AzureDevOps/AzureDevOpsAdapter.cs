using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AgentOrchestrator.Contracts;
using AgentOrchestrator.Core;
using Azure.Core;
using Azure.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace AgentOrchestrator.Adapters.AzureDevOps;

public interface IAzureDevOpsGateway
{
    Task<TargetProbeResult> DiscoverTargetAsync(
        TargetDescriptorV1 target,
        CancellationToken cancellationToken);

    Task<AzureDevOpsApiResponse> GetProjectAsync(
        TargetDescriptorV1 target,
        CancellationToken cancellationToken);
}

public sealed record TargetProbeResult(
    CapabilityAvailability Availability,
    TargetProduct Product,
    string? ProductVersion,
    string? InstanceId,
    EvidenceReferenceV1? Evidence,
    ErrorContractV1? Error);

public sealed record AzureDevOpsApiResponse(
    JsonDocument Document,
    EvidenceReferenceV1 Evidence) : IDisposable
{
    public void Dispose() => Document.Dispose();
}

public sealed class AzureDevOpsProjectReadHandler(
    IAzureDevOpsGateway gateway,
    TimeProvider timeProvider) : ICapabilityHandler
{
    public const string RegisteredCapabilityId = "azuredevops.projects.get";

    public string CapabilityId => RegisteredCapabilityId;

    public async Task<ResultContractV1> ExecuteAsync(
        TaskContractV1 task,
        CancellationToken cancellationToken)
    {
        var startedAt = timeProvider.GetUtcNow();
        var probe = await gateway.DiscoverTargetAsync(task.Target, cancellationToken)
            .ConfigureAwait(false);

        if (probe.Availability != CapabilityAvailability.Supported)
        {
            return new ResultContractV1
            {
                RequestId = task.RequestId,
                CorrelationId = task.CorrelationId,
                TaskId = task.TaskId,
                Source = "azure-devops",
                AdapterId = "azure-devops",
                AdapterVersion = "1.0.0",
                Status = ExecutionStatus.Failed,
                OperationPerformed = "discover_target",
                StartedAt = startedAt,
                CompletedAt = timeProvider.GetUtcNow(),
                EvidenceReferences = probe.Evidence is null ? [] : [probe.Evidence],
                Errors = probe.Error is null ? [] : [probe.Error],
                Retryable = probe.Error?.Retryable ?? false,
                ValidationStatus = ValidationStatus.Incomplete
            };
        }

        using var response = await gateway.GetProjectAsync(task.Target, cancellationToken)
            .ConfigureAwait(false);
        var root = response.Document.RootElement;

        var record = new NormalizedRecordV1(
            "azuredevops.project",
            new Dictionary<string, string?>
            {
                ["id"] = GetString(root, "id"),
                ["name"] = GetString(root, "name"),
                ["state"] = GetString(root, "state"),
                ["visibility"] = GetString(root, "visibility"),
                ["revision"] = GetRaw(root, "revision"),
                ["product"] = probe.Product.ToString(),
                ["productVersion"] = probe.ProductVersion,
                ["instanceId"] = probe.InstanceId
            });

        var evidence = probe.Evidence is null
            ? new[] { response.Evidence }
            : new[] { probe.Evidence, response.Evidence };

        return new ResultContractV1
        {
            RequestId = task.RequestId,
            CorrelationId = task.CorrelationId,
            TaskId = task.TaskId,
            Source = "azure-devops",
            AdapterId = "azure-devops",
            AdapterVersion = "1.0.0",
            Status = ExecutionStatus.Succeeded,
            NormalizedRecords = [record],
            EvidenceReferences = evidence,
            OperationPerformed = "get_project",
            StartedAt = startedAt,
            CompletedAt = timeProvider.GetUtcNow(),
            ValidationStatus = ValidationStatus.Valid
        };
    }

    private static string? GetString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string? GetRaw(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) ? value.GetRawText() : null;
}

public sealed class AzureDevOpsGateway(
    HttpClient httpClient,
    TimeProvider timeProvider,
    TokenCredential credential) : IAzureDevOpsGateway
{
    private static readonly string[] AzureDevOpsScopes =
        ["499b84ac-1321-427f-aa17-267ca6975798/.default"];

    public async Task<TargetProbeResult> DiscoverTargetAsync(
        TargetDescriptorV1 target,
        CancellationToken cancellationToken)
    {
        var uri = BuildUri(
            target.BaseUri,
            "_apis/connectionData?connectOptions=1&lastChangeId=-1&lastChangeId64=-1");
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        await AuthorizeAsync(request, target, cancellationToken).ConfigureAwait(false);

        using var response = await httpClient.SendAsync(request, cancellationToken)
            .ConfigureAwait(false);
        var content = await response.Content.ReadAsByteArrayAsync(cancellationToken)
            .ConfigureAwait(false);
        var evidence = Evidence("target-discovery", uri, content);

        if (!response.IsSuccessStatusCode)
        {
            var availability = response.StatusCode switch
            {
                System.Net.HttpStatusCode.Unauthorized or
                System.Net.HttpStatusCode.Forbidden => CapabilityAvailability.PermissionRequired,
                System.Net.HttpStatusCode.NotFound => CapabilityAvailability.ConfigurationRequired,
                _ when (int)response.StatusCode >= 500 =>
                    CapabilityAvailability.TemporarilyUnavailable,
                _ => CapabilityAvailability.Unsupported
            };

            return new TargetProbeResult(
                availability,
                TargetProduct.Unknown,
                null,
                null,
                evidence,
                Error(
                    "target_discovery_failed",
                    $"Target discovery returned HTTP {(int)response.StatusCode}.",
                    availability == CapabilityAvailability.TemporarilyUnavailable,
                    availability));
        }

        using var document = JsonDocument.Parse(content);
        var root = document.RootElement;
        var deploymentType = FindString(root, "deploymentType");
        var product = deploymentType?.ToLowerInvariant() switch
        {
            "hosted" => TargetProduct.AzureDevOpsServices,
            "onpremises" or "onpremise" => TargetProduct.AzureDevOpsServer,
            _ => target.Product
        };

        if (product == TargetProduct.Unknown)
        {
            return new TargetProbeResult(
                CapabilityAvailability.ConfigurationRequired,
                TargetProduct.Unknown,
                FindString(root, "productVersion"),
                FindString(root, "instanceId"),
                evidence,
                Error(
                    "target_product_unknown",
                    "The target responded, but Services versus Server could not be verified.",
                    false,
                    CapabilityAvailability.ConfigurationRequired));
        }

        return new TargetProbeResult(
            CapabilityAvailability.Supported,
            product,
            FindString(root, "productVersion"),
            FindString(root, "instanceId"),
            evidence,
            null);
    }

    public async Task<AzureDevOpsApiResponse> GetProjectAsync(
        TargetDescriptorV1 target,
        CancellationToken cancellationToken)
    {
        var project = Uri.EscapeDataString(target.Project);
        var uri = BuildUri(target.BaseUri, $"_apis/projects/{project}?api-version=7.1");
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        await AuthorizeAsync(request, target, cancellationToken).ConfigureAwait(false);

        using var response = await httpClient.SendAsync(request, cancellationToken)
            .ConfigureAwait(false);
        var content = await response.Content.ReadAsByteArrayAsync(cancellationToken)
            .ConfigureAwait(false);
        response.EnsureSuccessStatusCode();

        return new AzureDevOpsApiResponse(
            JsonDocument.Parse(content),
            Evidence("project", uri, content));
    }

    private async Task AuthorizeAsync(
        HttpRequestMessage request,
        TargetDescriptorV1 target,
        CancellationToken cancellationToken)
    {
        switch (target.AuthenticationMethod)
        {
            case AuthenticationMethod.ManagedIdentity:
            case AuthenticationMethod.WorkloadIdentity:
                var token = await credential.GetTokenAsync(
                    new TokenRequestContext(AzureDevOpsScopes),
                    cancellationToken).ConfigureAwait(false);
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
                break;
            case AuthenticationMethod.PersonalAccessToken:
                var pat = Environment.GetEnvironmentVariable("AZDO_PAT");
                if (string.IsNullOrWhiteSpace(pat))
                {
                    throw new InvalidOperationException(
                        "AZDO_PAT must be provided by an approved secret injection mechanism.");
                }

                var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($":{pat}"));
                request.Headers.Authorization = new AuthenticationHeaderValue("Basic", basic);
                break;
            case AuthenticationMethod.WindowsIntegrated:
                break;
            default:
                throw new ArgumentOutOfRangeException(
                    nameof(target),
                    target.AuthenticationMethod,
                    "Unsupported authentication method.");
        }
    }

    private EvidenceReferenceV1 Evidence(string prefix, Uri uri, byte[] content) =>
        new(
            $"{prefix}-{Guid.NewGuid():N}",
            EvidenceKind.ApiResponse,
            "azure-devops-rest",
            uri.GetLeftPart(UriPartial.Path),
            timeProvider.GetUtcNow(),
            Convert.ToHexString(SHA256.HashData(content)),
            uri.ToString());

    private static Uri BuildUri(Uri baseUri, string relative)
    {
        var normalized = baseUri.AbsoluteUri.EndsWith('/')
            ? baseUri
            : new Uri($"{baseUri.AbsoluteUri}/");
        return new Uri(normalized, relative);
    }

    private static string? FindString(JsonElement element, string propertyName)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in element.EnumerateObject())
            {
                if (property.Name.Equals(propertyName, StringComparison.OrdinalIgnoreCase) &&
                    property.Value.ValueKind == JsonValueKind.String)
                {
                    return property.Value.GetString();
                }

                var nested = FindString(property.Value, propertyName);
                if (nested is not null)
                {
                    return nested;
                }
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in element.EnumerateArray())
            {
                var nested = FindString(item, propertyName);
                if (nested is not null)
                {
                    return nested;
                }
            }
        }

        return null;
    }

    private static ErrorContractV1 Error(
        string code,
        string message,
        bool retryable,
        CapabilityAvailability availability) =>
        new(ContractVersions.V1, code, message, retryable, availability);
}

public static class AzureDevOpsAdapterDefaults
{
    public static TokenCredential CreateCredential() =>
        new DefaultAzureCredential(
            new DefaultAzureCredentialOptions
            {
                ExcludeInteractiveBrowserCredential = true
            });
}

public static class AzureDevOpsServiceCollectionExtensions
{
    public static IServiceCollection AddAzureDevOpsAdapter(
        this IServiceCollection services)
    {
        services.AddSingleton<TokenCredential>(_ =>
            AzureDevOpsAdapterDefaults.CreateCredential());
        services.AddSingleton<ICapabilityHandler, AzureDevOpsProjectReadHandler>();
        services.AddSingleton<IAzureDevOpsGateway, AzureDevOpsGateway>();
        services.AddHttpClient<AzureDevOpsGateway>()
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
            {
                UseDefaultCredentials = true,
                CheckCertificateRevocationList = true
            });

        return services;
    }
}
