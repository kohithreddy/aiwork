# Requirements traceability

| Requirement | Implementation | Tests/evidence |
|---|---|---|
| Versioned task/result/error/capability contracts | `Contracts.cs` | `TaskContractValidatorTests` |
| Capability routing without MCP identity coupling | `CapabilityCatalog`, `ExecutionOrchestrator` | `ExecutionOrchestratorTests` |
| Individual specialist skills can evolve | `SkillManifestV1`, `SpecialistProfileV1`, `SkillCatalog` | missing-skill rejection test |
| Idempotent at-least-once execution | `InMemoryTaskStateRepository` | concurrent duplicate test |
| Services/Server discovery before operation | `AzureDevOpsGateway.DiscoverTargetAsync` | fake target discovery handler test |
| Evidence-grounded normalized result | `AzureDevOpsProjectReadHandler` | normalized record and evidence test |
| HTTPS and deadlines | `TaskContractValidator` | HTTPS validation test |
| Managed/workload identity and approved PAT injection | `AzureDevOpsGateway` | build/static review; live integration pending |
| Health and catalog visibility | API health, capability, and skill endpoints | API integration test pending |
| Durable recovery | interface and runbook | durable repository implementation pending phase 2 |

Known limitations are explicit: state is in-memory, retries/circuit breakers are cataloged but not yet executed, no durable queue or evidence store exists, and live Services/Server integration tests require approved target credentials and infrastructure.
