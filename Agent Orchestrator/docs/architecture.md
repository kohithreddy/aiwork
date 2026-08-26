# Architecture

## System context

```mermaid
flowchart LR
    Caller --> API[API and identity boundary]
    API --> Router[Capability router]
    Router --> Swarm[Adaptive swarm coordinator]
    Swarm --> Planner[Planning specialist]
    Swarm --> Executor[Execution specialists]
    Swarm --> Validator[Evidence validator]
    Swarm --> Composer[Grounded composer]
    Planner & Executor & Validator & Composer --> Adapters[Capability adapter boundary]
    Adapters --> Evidence[(Evidence memory)]
    Planner & Executor & Validator & Composer --> Evidence
    Evidence --> Learning[Policy learning loop]
    Learning --> Router
    Policy[Policy and approval engine] --> Router
    State[(Task and replay state)] --> Router
```

The topology borrows the useful meta-harness shape from Ruflo—router, swarm,
specialists, memory, and a feedback loop—while retaining deterministic capability
routing and explicit production approval gates. The runtime does not permit
specialists to discover or invoke adapters by name.

The live topology is exposed by `GET /v1/architecture`. Nodes are generated from
the registered capability and skill catalogs so the visual workspace cannot drift
from the backend configuration.

Live execution telemetry is exposed as newline-delimited `ExecutionEventV1`
records from `POST /v1/tasks/stream`. Events are emitted by the real orchestrator
path for lifecycle, validation, routing, specialist activation, capability
invocation, evidence recording, result delivery, and failures. The UI maps each
event to its source and destination runtime nodes.

## Vertical-slice data flow

```mermaid
sequenceDiagram
    participant C as Caller
    participant A as API
    participant O as Orchestrator
    participant S as Task state
    participant K as Capability/skill catalogs
    participant W as Azure DevOps worker
    participant D as Azure DevOps target

    C->>A: TaskContract v1
    A->>O: Validated request
    O->>S: Reserve idempotency key
    O->>K: Resolve capability and specialist skill pins
    O->>W: Activate authorized specialist through adaptive swarm
    W->>D: Discover product/version/auth/availability
    W->>D: Read project
    D-->>W: Untrusted API responses
    W-->>O: ResultContract v1 + evidence digests
    O->>S: Persist terminal result
    O-->>A: Normalized result
    A-->>C: Evidence-grounded response
```

## Specialist skills

Specialists are execution profiles, not conversational message buses. Each profile pins versioned skill manifests and allowed capabilities. A skill can be upgraded, evaluated, disabled, or rolled back independently; routing remains capability-based and tasks continue to use durable contracts.

Initial profiles:

| Profile | Role | Skill |
|---|---|---|
| `specialist.planner` | planning | capability routing |
| `specialist.azuredevops.reader` | deterministic execution | Azure DevOps project read |
| `specialist.validator` | evidence validation | evidence quality |
| `specialist.composer` | grounded response | grounded composition |

## Deployment

Deploy API, coordinator, and each adapter independently. Start with synchronous execution plus persisted state; introduce Service Bus when execution duration, retry behavior, or SLA requires durable messaging. Delivery remains at-least-once and handlers must be idempotent.
