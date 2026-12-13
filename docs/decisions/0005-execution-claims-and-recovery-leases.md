# ADR 0005: Use Durable Execution Claims and Recovery Leases

## Context

Graph-backed session interaction runs outside the database transaction because it can wait on model and research providers. The application records a `SessionExecution` before starting that work and uses the execution revision and session revision to protect the later commit.

An idempotency key prevents the same command from creating multiple executions, but it does not identify which server process currently owns graph work. A request can lose its connection while the graph continues, or the process can crash after an execution becomes `running`. A reconnect must distinguish an active worker from an abandoned worker before resuming a checkpoint. Two workers must not be allowed to resume the same execution concurrently.

The application also needs to distinguish a graph failure that is safe to retry from a result that can no longer be accepted because its application snapshot is obsolete. A worker attempt that loses its lease is not itself an obsolete execution: another worker may recover the same execution and commit a valid result.

## Decisions

`SessionExecution` uses a durable claim token and expiry to coordinate graph workers. A command or recovery operation atomically claims the execution before graph work begins. The claim token is private to the server and is required for lease renewal and application commit. A valid lease prevents another worker from resuming the same execution. If the lease expires, a recovery operation may replace the claim and resume the existing checkpoint.

Lease coordination never holds a database lock while graph, model, or research work runs. Lease renewal is a short entity-repository update. A worker that returns after losing its claim cannot commit because its token no longer matches, but the execution remains eligible for the replacement worker to complete.

An execution is marked `stale` only when the application rejects a graph result because its session revision, checkpoint identity, or other authoritative application invariant is obsolete. A lost worker claim is an invalid attempt, not a stale execution. Stale executions are terminal and are not automatically retried as provider failures.

Application state remains authoritative over graph state. Idempotency, execution claims, optimistic session revisions, checkpoint validation, and the short orchestration unit-of-work commit remain separate protections and are all required.

## Consequences

Reconnects can recover abandoned graph work without allowing concurrent resume operations, and a hard process failure does not permanently strand a running execution. The execution schema and repository contracts gain private claim and lease fields, and orchestration must renew leases during long graph work.

Lease expiry requires a conservative recovery window and tests for late workers. A late worker may still finish provider work, but it cannot commit after losing its claim. Stale execution results are visible to progress transport and cannot silently overwrite newer application state.
