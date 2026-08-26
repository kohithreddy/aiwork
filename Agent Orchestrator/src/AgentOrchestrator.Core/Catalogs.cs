using AgentOrchestrator.Contracts;

namespace AgentOrchestrator.Core;

public sealed class CapabilityCatalog(IEnumerable<CapabilityRegistrationV1> registrations)
    : ICapabilityCatalog
{
    private readonly IReadOnlyDictionary<string, CapabilityRegistrationV1> _registrations =
        registrations.ToDictionary(x => x.CapabilityId, StringComparer.OrdinalIgnoreCase);

    public IReadOnlyCollection<CapabilityRegistrationV1> GetAll() =>
        _registrations.Values.ToArray();

    public bool TryGet(string capabilityId, out CapabilityRegistrationV1 registration) =>
        _registrations.TryGetValue(capabilityId, out registration!);
}

public sealed class SkillCatalog(
    IEnumerable<SkillManifestV1> skills,
    IEnumerable<SpecialistProfileV1> profiles) : ISkillCatalog
{
    private readonly IReadOnlyDictionary<string, SkillManifestV1> _skills =
        skills.ToDictionary(Key, StringComparer.OrdinalIgnoreCase);

    private readonly IReadOnlyDictionary<string, SpecialistProfileV1> _profiles =
        profiles.ToDictionary(x => x.ProfileId, StringComparer.OrdinalIgnoreCase);

    public IReadOnlyCollection<SkillManifestV1> GetSkills() => _skills.Values.ToArray();

    public IReadOnlyCollection<SpecialistProfileV1> GetProfiles() => _profiles.Values.ToArray();

    public bool TryGetSkill(SkillReferenceV1 reference, out SkillManifestV1 skill) =>
        _skills.TryGetValue(Key(reference), out skill!);

    public bool TryGetProfile(string profileId, out SpecialistProfileV1 profile) =>
        _profiles.TryGetValue(profileId, out profile!);

    private static string Key(SkillManifestV1 skill) => $"{skill.SkillId}@{skill.Version}";

    private static string Key(SkillReferenceV1 skill) => $"{skill.SkillId}@{skill.Version}";
}
