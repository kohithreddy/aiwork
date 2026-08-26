using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public interface IOrchestrationArchitectureCatalog
{
    OrchestrationArchitectureV1 GetArchitecture();
}

public sealed class OrchestrationArchitectureCatalog(
    ICapabilityCatalog capabilityCatalog,
    ISkillCatalog skillCatalog) : IOrchestrationArchitectureCatalog
{
    private const string GatewayId = "runtime.gateway";
    private const string RouterId = "runtime.router";
    private const string SwarmId = "runtime.swarm";
    private const string AdapterId = "runtime.adapters";
    private const string MemoryId = "runtime.memory";
    private const string LearningId = "runtime.learning";

    public OrchestrationArchitectureV1 GetArchitecture()
    {
        var profiles = skillCatalog.GetProfiles()
            .OrderBy(profile => profile.ExecutionOrder)
            .ThenBy(profile => profile.ProfileId, StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var capabilities = capabilityCatalog.GetAll();
        var nodes = InfrastructureNodes(capabilities).Concat(
            profiles.Select((profile, index) => SpecialistNode(profile, index, profiles.Length)))
            .ToArray();
        var edges = InfrastructureEdges()
            .Concat(profiles.SelectMany(SpecialistEdges))
            .ToArray();

        return new OrchestrationArchitectureV1
        {
            ArchitectureId = "agent-orchestrator.runtime",
            Version = "2.0.0",
            Topology = SwarmTopology.Adaptive,
            Name = "Capability-routed adaptive swarm",
            Description =
                "A contract-first agent meta-harness with deterministic routing, adaptive specialist coordination, evidence memory, and a policy-governed learning loop.",
            Principles =
            [
                "Route by registered capability, never by adapter identity.",
                "Coordinate specialists through durable task contracts.",
                "Persist evidence and outcomes before learning from execution.",
                "Require approval for privileged or structural operations."
            ],
            Nodes = nodes,
            Edges = edges
        };
    }

    private static IEnumerable<RuntimeNodeV1> InfrastructureNodes(
        IReadOnlyCollection<CapabilityRegistrationV1> capabilities)
    {
        yield return Node(
            GatewayId,
            RuntimeNodeKind.Gateway,
            "Intent gateway",
            "Identity and contract boundary",
            "Authenticates callers, assigns correlation context, and accepts versioned task contracts.",
            "Ingress",
            70,
            330,
            ["Authenticated requests only", "Task Contract v1"]);
        yield return Node(
            RouterId,
            RuntimeNodeKind.Router,
            "Capability router",
            "Deterministic planning",
            "Resolves policy, target support, deadlines, approvals, skill pins, and idempotency.",
            "Control plane",
            360,
            180,
            ["Capability catalog is authoritative", "No hard-coded adapter routing"]);
        yield return Node(
            SwarmId,
            RuntimeNodeKind.Swarm,
            "Adaptive swarm",
            "Specialist coordination",
            "Builds an execution graph and activates the smallest set of authorized specialists.",
            "Coordination",
            660,
            400,
            ["Adaptive topology", "Bounded fan-out", "Contract-only handoffs"]);
        yield return new RuntimeNodeV1
        {
            NodeId = AdapterId,
            Kind = RuntimeNodeKind.Adapter,
            DisplayName = "Capability adapters",
            Role = "Tool and provider boundary",
            Description =
                "Executes typed operations against Azure DevOps and future MCP-backed systems.",
            Layer = "Execution",
            Position = new RuntimePositionV1(1560, 400),
            Version = "1.0.0",
            Capabilities = capabilities.Select(x => x.CapabilityId).ToArray(),
            Boundaries =
            [
                "Least-privileged credentials",
                "External responses are untrusted",
                "Idempotent handlers"
            ]
        };
        yield return Node(
            MemoryId,
            RuntimeNodeKind.Memory,
            "Evidence memory",
            "Durable execution context",
            "Stores normalized evidence, task outcomes, digests, and replay-safe state.",
            "Knowledge",
            1250,
            700,
            ["Evidence provenance required", "Sensitive payloads are not logged"]);
        yield return Node(
            LearningId,
            RuntimeNodeKind.Learning,
            "Policy learning loop",
            "Evaluation and optimization",
            "Uses validated outcomes to improve routing policy and skill versions through gated promotion.",
            "Optimization",
            660,
            700,
            ["No self-modification in production", "Evaluation and approval gates"]);
    }

    private static RuntimeNodeV1 SpecialistNode(
        SpecialistProfileV1 profile,
        int index,
        int count)
    {
        var columns = Math.Max(1, Math.Min(2, count));
        var row = index / columns;
        var column = index % columns;

        return new RuntimeNodeV1
        {
            NodeId = profile.ProfileId,
            Kind = RuntimeNodeKind.Specialist,
            DisplayName = string.IsNullOrWhiteSpace(profile.DisplayName)
                ? profile.ProfileId
                : profile.DisplayName,
            Role = profile.Role,
            Description = string.IsNullOrWhiteSpace(profile.Purpose)
                ? "Registered specialist execution profile."
                : profile.Purpose,
            Layer = "Specialists",
            Position = new RuntimePositionV1(940 + column * 300, 80 + row * 220),
            ProfileId = profile.ProfileId,
            Version = profile.Version,
            Skills = profile.Skills,
            Capabilities = profile.AllowedCapabilities,
            Boundaries = profile.Boundaries
                .Concat(
                [
                    $"{string.Join(", ", profile.AllowedOperations)} operations",
                    $"Data ceiling: {profile.MaximumDataClassification}"
                ])
                .ToArray(),
            MaximumDataClassification = profile.MaximumDataClassification
        };
    }

    private static IEnumerable<RuntimeEdgeV1> InfrastructureEdges()
    {
        yield return Edge("intent", GatewayId, RouterId, RuntimeFlowKind.Intent, "intent");
        yield return Edge(
            "routed-task",
            RouterId,
            SwarmId,
            RuntimeFlowKind.TaskContract,
            "routed task");
        yield return Edge(
            "adapter-evidence",
            AdapterId,
            MemoryId,
            RuntimeFlowKind.Evidence,
            "evidence");
        yield return Edge(
            "memory-learning",
            MemoryId,
            LearningId,
            RuntimeFlowKind.Memory,
            "validated outcomes");
        yield return Edge(
            "learning-router",
            LearningId,
            RouterId,
            RuntimeFlowKind.Policy,
            "gated policy");
    }

    private static IEnumerable<RuntimeEdgeV1> SpecialistEdges(SpecialistProfileV1 profile)
    {
        yield return Edge(
            $"swarm-{profile.ProfileId}",
            SwarmId,
            profile.ProfileId,
            RuntimeFlowKind.TaskContract,
            "task contract");
        yield return Edge(
            $"{profile.ProfileId}-adapter",
            profile.ProfileId,
            AdapterId,
            RuntimeFlowKind.CapabilityInvocation,
            "capability");
        yield return Edge(
            $"{profile.ProfileId}-memory",
            profile.ProfileId,
            MemoryId,
            RuntimeFlowKind.Evidence,
            "result + evidence");
    }

    private static RuntimeNodeV1 Node(
        string id,
        RuntimeNodeKind kind,
        string name,
        string role,
        string description,
        string layer,
        int x,
        int y,
        IReadOnlyList<string> boundaries) =>
        new()
        {
            NodeId = id,
            Kind = kind,
            DisplayName = name,
            Role = role,
            Description = description,
            Layer = layer,
            Position = new RuntimePositionV1(x, y),
            Version = "1.0.0",
            Boundaries = boundaries
        };

    private static RuntimeEdgeV1 Edge(
        string id,
        string from,
        string to,
        RuntimeFlowKind flow,
        string label) =>
        new(id, from, to, flow, label);
}
