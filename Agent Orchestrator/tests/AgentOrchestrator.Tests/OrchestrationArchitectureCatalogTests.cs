using AgentOrchestrator.Contracts;
using AgentOrchestrator.Core;

namespace AgentOrchestrator.Tests;

public sealed class OrchestrationArchitectureCatalogTests
{
    [Fact]
    public void BuildsAdaptiveTopologyFromRegisteredProfilesAndCapabilities()
    {
        var skill = new SkillManifestV1
        {
            SkillId = "skill.test",
            Version = "1.0.0",
            DisplayName = "Test skill",
            Purpose = "Exercise the topology catalog.",
            CapabilityIds = ["test.read"],
            MinimumRuntimeVersion = "1.0.0",
            EvaluationSuiteId = "test.eval",
            ContentDigest = "ABC"
        };
        var profile = new SpecialistProfileV1
        {
            ProfileId = "specialist.test",
            Version = "1.0.0",
            DisplayName = "Test specialist",
            Role = "executor",
            Purpose = "Executes a registered test capability.",
            ExecutionOrder = 20,
            Skills = [new SkillReferenceV1(skill.SkillId, skill.Version)],
            AllowedCapabilities = ["test.read"],
            AllowedOperations = [OperationClassification.ReadOnly],
            MaximumDataClassification = DataClassification.Internal
        };
        var capability = new CapabilityRegistrationV1
        {
            CapabilityId = "test.read",
            AdapterId = "test",
            AdapterVersion = "1.0.0",
            OperationClassification = OperationClassification.ReadOnly,
            AccessBehavior = AccessBehavior.Read,
            ApprovalPolicy = new ApprovalPolicyV1(false, [], "test"),
            SupportedTargets = [TargetProduct.Unknown],
            HealthStatus = CapabilityAvailability.Supported,
            Timeout = TimeSpan.FromSeconds(5),
            RetryPolicy = new RetryPolicyV1(1, TimeSpan.Zero, TimeSpan.Zero, 0, 1),
            PaginationBehavior = new PaginationPolicyV1(false, 1, 1, null),
            CostMetadata = new CostMetadataV1(0, 1, 1, "low"),
            DataClassification = DataClassification.Internal,
            SupportsIdempotency = true,
            ExecutionProfileId = profile.ProfileId,
            RequiredSkills = profile.Skills
        };
        var catalog = new OrchestrationArchitectureCatalog(
            new CapabilityCatalog([capability]),
            new SkillCatalog([skill], [profile]));

        var architecture = catalog.GetArchitecture();

        Assert.Equal(SwarmTopology.Adaptive, architecture.Topology);
        Assert.Contains(
            architecture.Nodes,
            node => node.NodeId == profile.ProfileId &&
                    node.Kind == RuntimeNodeKind.Specialist);
        Assert.Contains(
            architecture.Nodes,
            node => node.Kind == RuntimeNodeKind.Adapter &&
                    node.Capabilities.Contains(capability.CapabilityId));
        Assert.Contains(
            architecture.Edges,
            edge => edge.FromNodeId == "runtime.swarm" &&
                    edge.ToNodeId == profile.ProfileId);
        Assert.Contains(
            architecture.Edges,
            edge => edge.FromNodeId == "runtime.learning" &&
                    edge.ToNodeId == "runtime.router");
    }
}
