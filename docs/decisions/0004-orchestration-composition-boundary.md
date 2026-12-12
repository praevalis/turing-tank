# ADR 0004: Use Orchestration as the Cross-Module Composition Boundary

## Context

Turing Tank has separate session, investor, and evidence modules. A live interaction combines all three: it reads persisted session state, resolves the pinned investor panel, supplies evidence capabilities to investor execution, runs a checkpointed graph, and commits accepted results through the application transaction boundary.

Putting that workflow in the session module would make sessions depend on orchestration. Making orchestration call back into session-specific orchestration services would create a cyclic dependency between the modules and make ownership of composition unclear. The same risk applies if investor or evidence modules begin importing orchestration to participate in a workflow.

The system also needs to distinguish session lifecycle operations from graph execution. Pitch approval activates a session, but starting the graph is a separate command with its own execution, checkpoint, idempotency, and commit handling.

## Decisions

The orchestration module is the cross-module composition boundary. It may depend on session, investor, and evidence contracts and compose their application capabilities, repositories, and execution components. Those modules must not import orchestration.

Graph-backed session interaction commands belong to the orchestration application layer. That layer builds orchestration snapshots from authorized, persisted session data, invokes the session graph and investor subgraphs, validates graph output, and coordinates short transactional commits through the session unit of work.

Session modules remain responsible for session entities, lifecycle transitions, entity-specific repositories, and session application operations. Investor and evidence modules remain responsible for their own domain and execution contracts. Cross-entity persistence is composed by the application layer and unit of work; entity repositories do not expose cross-entity workflow operations.

Session activation remains independent from graph startup. Ordinary session commands continue to enter through session application services, while graph-backed interaction commands enter through the orchestration application service.

## Consequences

The dependency direction is explicit and acyclic: orchestration composes sessions, investors, and evidence, while the composed modules remain independent of orchestration. Domain invariants stay with their owning modules, and graph/checkpoint validation stays with orchestration.

Cross-module workflows require explicit mapping and unit-of-work contracts, which makes their transaction and commit boundaries visible. New graph-backed workflows should be added to orchestration; domain-only behavior should remain in the owning module. The orchestration layer carries more composition responsibility, but session, investor, and evidence code can be tested without importing or starting the complete workflow.
