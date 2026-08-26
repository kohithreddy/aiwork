using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public interface ICapabilityCatalog
{
    IReadOnlyCollection<CapabilityRegistrationV1> GetAll();
    bool TryGet(string capabilityId, out CapabilityRegistrationV1 registration);
}

public interface ISkillCatalog
{
    IReadOnlyCollection<SkillManifestV1> GetSkills();
    IReadOnlyCollection<SpecialistProfileV1> GetProfiles();
    bool TryGetSkill(SkillReferenceV1 reference, out SkillManifestV1 skill);
    bool TryGetProfile(string profileId, out SpecialistProfileV1 profile);
}

public interface ICapabilityHandler
{
    string CapabilityId { get; }
    Task<ResultContractV1> ExecuteAsync(TaskContractV1 task, CancellationToken cancellationToken);
}

public interface ITaskStateRepository
{
    Task<ResultContractV1> ExecuteOnceAsync(
        string idempotencyKey,
        Func<Task<ResultContractV1>> operation);
}

public delegate ValueTask ExecutionEventPublisher(
    ExecutionEventV1 executionEvent,
    CancellationToken cancellationToken);
