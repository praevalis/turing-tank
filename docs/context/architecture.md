# Turing Tank Architecture

## Purpose

This document describes the boundaries that keep Turing Tank understandable and testable. It explains who owns a decision, how the web application reaches the session workflow, and how workflow execution relates to durable application data.

It does not define a source tree, a coding style, or an exact database schema. Domain entities, table names, enums, and relationships belong to the domain model and persistence design.

## Overall Shape

Turing Tank is a Next.js application with a clear server boundary. The browser-facing code handles the interface, browser sessions, HTTP requests, and progress streams. Its server routes are a thin backend-for-frontend layer that translates requests and responses. They do not decide business rules or investor behavior. The server-side application runs on Node.js and handles authentication, application use cases, domain rules, workflow coordination, tool execution, persistence, and recovery. These are logical boundaries inside one application, not a demand for separate deployments or repositories.

The application must run in a hosted Next.js deployment or a containerized Node.js deployment without changing its core behavior. It must not depend on provider-specific APIs for the parts that matter to the product.

## Web Requests and Application Work

The browser uses REST-style commands and queries. A live session also has a reconnectable server-sent event stream for progress and investor responses. The stream is only a delivery channel and does not invoke graph work or write application state directly. Progress reads use the authenticated orchestration application, which can reconcile an expired founder timer through the same command and commit boundary. The application records enough execution and checkpoint identity for the browser to reconnect after a dropped connection. A client can ask for the latest safe progress projection and continue from the durable record instead of treating the original stream as the only copy of the work.

Route handlers translate transport data into application calls. They do not perform deal arithmetic, choose investor positions, accept evidence, enforce session limits, or write persistence records directly. Those responsibilities stay behind the server boundary and can be tested without an HTTP request.

## Application State and Domain Rules

The application owns the accepted facts and decisions that make up a session. It also owns the rules that must hold when a model response, tool call, stream, or provider fails. This includes offer validity, financial arithmetic, session limits, authorization-sensitive changes, negotiation rules, and concurrency checks.

LangGraph checkpoints and nested investor graph state serve a different purpose. They describe work being executed and support recovery, but they are not the source of business truth. The application validates a workflow result before accepting it and stores meaningful changes at clear boundaries.

The persistence model follows the domain model. Graph checkpoints can refer to domain records and contain append-only observations, but a checkpoint does not define the application's entities or relationships.

## Orchestration and Investor Workflows

LangGraph.js runs as a library inside the Node.js server. It provides the graph runtime, state handling, and composition features used by the rehearsal workflow. It does not own the product domain or the investor implementations. The session orchestration graph coordinates the rehearsal by selecting the next phase, starting independent work in parallel, gathering results, and choosing the next workflow step. Investigation can invoke all three investors together, while questioning and negotiation can invoke them in an order that reflects session context and investor confidence.

Each investor runs through a reusable graph template. The template receives one concrete implementation of the investor contract, so the workflow shape is shared while the thesis and behavior remain distinct. An investor implementation can use LangGraph features inside its own workflow when those features help it reason or use tools.

Each investor has an independent module that owns its prompts, policy, evidence standards, interaction style, and tools that only that investor uses. A tool shared by multiple investors belongs in a neutral tool module instead. The shared investor graph composes an explicit tool set for each investor so ownership is decided by application composition rather than inferred by a generic runtime.

Investor objects do not keep mutable session state in their instances. The workflow passes them the context they need and receives a typed proposal. An investor owns its policy and reasoning resources, but it does not own the session's accepted facts or the overall sequence of the rehearsal.

An investor subgraph can write to its own nested graph state and append execution observations. It cannot write directly to application domain state, change another investor's state, or call another investor. The orchestration graph passes proposals, evidence references, and requested actions to the application layer, which validates what becomes durable application state.

## Models, Tools, and Evidence

Pitch and investor modules use the application-owned `ModelGateway` port and own their prompts, output schemas, and interpretation of validated results. Claims recognition currently uses one grounded structured extraction call; a later quality evaluation can justify adding a multi-stage graph without changing the application commit boundary. A separate `ModelClient` port defines one provider request. Provider adapters implement that client port, keeping SDKs, credentials, and response envelopes outside application policies. Each configured client binds one provider, credential, and model and has a non-secret identifier. The initial implemented operation is structured generation; streaming and tool calling require their own request and response contracts.

`FailoverModelGateway` invokes compatible clients in configured order within attempt and invocation budgets. A rate limit cools down only the affected client using the provider's retry hint or a configured default, and the gateway tries the next available client. The process-scoped gateway preserves cooldowns across requests on that server instance. Time budgets cover accepting the validated output as well as provider work; a late result is rejected even when synchronous validation delays a timer callback. Authentication failures and refusals stop invocation, while transient failures and invalid output can fall back within the remaining budget.

Clients normalize transport and protocol failures. The gateway owns deadline and output-validation failures, records safe attempt metadata once, and stops on unexpected internal faults instead of treating them as temporary provider failures. Attribution and valid usage remain available when a response fails. Environment configuration, provider responses, and model-generated output are validated at their external boundaries; typed internal calls are not parsed again. Prompts, raw response bodies, credentials, and private exception details are excluded from errors and logs. An internal provider change must preserve investor identity, accepted session state, and deterministic deal rules.

Investor modules and neutral tool modules define typed tools. The reusable investor subgraph uses LangGraph's tool-routing and tool-execution nodes to coordinate model steps and tool calls. Application-owned tool handlers and gateways validate inputs, enforce research scope, apply safe retry policy, and return source-backed results; the application still owns authorization, domain budgets, proposal validation, and accepted state.

The runtime boundary does not make the application the owner of every tool. It supplies the cross-cutting controls that protect the session and the founder's data. Tool-specific behavior, prompts, schemas, and provider integrations remain with the module that owns the tool.

Claim-scoped research is an evidence-owned capability exposed through provider-neutral `ResearchProvider` and `ResearchGateway` ports. Its initial external lookup adapter is Tavily Search, configured through the server-only platform configuration boundary. The adapter receives only a confirmed claim and bounded research scope, returns transient source-backed candidates with safe metadata, and does not decide what becomes accepted evidence. Raw provider responses remain outside application state, and the evidence acceptance service owns durable source and evidence records.

An evidence service decides which results become shared session evidence and records the sources connected to those findings. Investors can interpret the same evidence differently, but they do not receive different versions of the factual record. Financial calculations, offer checks, session limits, and state transitions remain application or domain services that an agent cannot bypass by choosing a tool.

## PostgreSQL and Workflow Checkpoints

PostgreSQL stores application data, session history, evidence, reports, and the records required by the domain model. The `pgvector` extension can support semantic evidence retrieval when that search improves the experience. An embedding remains linked to its source record and does not replace the fact or the relational rule it represents. LangGraph uses the official PostgreSQL checkpointer for execution state. Checkpoint data stays separate from the application domain model. A custom checkpointer would need to solve a concrete gap before replacing the official one.

The local Compose database listens on PostgreSQL's internal port `5432` and is exposed to host processes on `DATABASE_HOST_PORT` (default `5433`) to avoid colliding with a host PostgreSQL installation. Compose services connect to `postgres:5432` over the internal network; a host-run Next.js process connects to `localhost:DATABASE_PORT`.

The application persists accepted evidence and domain changes at meaningful boundaries. It does not wait for an entire graph invocation to finish before saving everything. A recovered workflow can therefore refer back to durable application records without treating partial graph work as accepted business truth.

## Recovery and Concurrent Work

A graph can resume after a failure or a disconnected stream. The end of a stream does not decide whether a domain change was committed. The application checks the workflow result during a short commit step after model or research work returns.

State-changing commands use idempotency keys. Graph workers claim executions with a short durable lease so concurrent resume requests cannot run the same execution at once, while an expired lease permits recovery after a process failure. Domain commits use optimistic concurrency against the relevant application revision and the worker claim token. When a proposal was built from stale state, the application rejects it and records a stale execution rather than accepting an obsolete result.

The system does not hold a database lock while waiting for a model or research provider. A long-running workflow and a short durable commit are separate concerns.
