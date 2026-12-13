# Turing Tank Execution Plan

This is the active tracker for implementation and related operational work. Keep it concise. Each slice is one checkbox with a one-line description.

A work package is a major chunk of effort. A slice is a small, independently reviewable part of a work package and should normally stay within three or four primary commits. Smaller fix and chore commits caused by the slice do not count toward that reference limit.

## WP0: Documentation, Requirements, and Architecture Planning

- [x] WP0.1 Establish the documentation foundation and collaboration rules
- [x] WP0.2 Consolidate the accepted product requirements
- [x] WP0.3 Define the system boundaries, state model, and orchestration responsibilities
- [x] WP0.4 Record the accepted architecture decisions as ADRs

## WP1: Repository and Application Foundation

- [x] WP1.1 Establish the Next.js repository shell, pnpm toolchain, strict TypeScript, formatting, linting, and testing baseline.
- [x] WP1.2 Establish client/server boundaries, runtime configuration, stable errors, structured logging, and approved nested agent guidance.
- [x] WP1.3 Establish PostgreSQL, migration roles, local services, SQL migrations, Kysely access, and database guidance.
- [x] WP1.4 Establish shared UI tokens, typography, layout primitives, and accessibility conventions.
- [x] WP1.5 Establish public and protected route-group layouts, route composition, and shared navigation.
- [x] WP1.6 Build the public landing page with product positioning and without assuming navigation behavior.

## WP2: Identity, Persistence, and Domain Foundation

- [x] WP2.1 Establish typed Kysely database types, repository boundaries, transaction handling, and persistence integration tests.
- [x] WP2.2 Establish user accounts, password authentication, session handling, and an extensible credential model without provider adapters.
- [x] WP2.3 Establish transaction-scoped authenticated database context and runtime-role security, with verification that prepares the database boundary for user-owned RLS policies.
- [x] WP2.4 Build sign-up, sign-in, sign-out, and account UI against the completed authentication backend flows.

## WP3: Session-led Pitch Intake, Assets, and Claims

- [x] WP3.1 Establish pitch, asset, and claim domain records, PostgreSQL persistence, ownership enforcement, and repository integration tests.
- [x] WP3.2 Establish the private deck-asset boundary and transient extraction operation, including storage metadata/checksum validation and failure states without persisting the extracted deck body.
- [x] WP3.3 Build the session-led intake backend for short-pitch or deck input, required fundraising amount/use, optional terms, transient source text, and the handoff from founder-confirmed intake to questioning.
- [x] WP3.4 Build the LLM-backed claim recognition and founder-review API, persisting meaningful claims rather than extracted deck text, keeping claims separate from evidence, and leaving research verification to WP4.
- [x] WP3.5 Build the session-led pitch intake, deck review and founder-confirmation frontend against the completed backend contracts.
- [x] WP3.6 Build the in-session claim review and founder-approval frontend against the completed claims and session contracts.

## WP4: Research and Evidence

- [x] WP4.1 Establish source, evidence-item, and evidence-claim domain records, PostgreSQL persistence, session ownership, provenance constraints, and repository integration tests.
- [x] WP4.2 Define the provider-neutral claim-scoped research capability, research scope/budget/retry policy, safe source metadata contract, and the approved first external lookup adapter boundary.
- [x] WP4.3 Build the evidence acceptance service that validates lookup results, preserves support/challenge relationships to confirmed claims, exposes shared evidence to later session consumers, and leaves failed or insufficient research unverified.
- [x] WP4.4 Build authorized session-scoped evidence and research-status read contracts with deterministic recovery, idempotency, concurrency, and boundary tests for later investor and live-session workflows.

## WP5: Investor Definitions and Agent Capabilities

- [x] WP5.1 Establish the revisioned investor registry, extensible panel-selection contract, session panel persistence, initial panel selection, public-profile reads, and persistence invariants.
- [x] WP5.2 Establish the provider-native model tool-calling boundary, one-step model failover, deadlines, usage attribution, and safe provider failure handling for later LangGraph investor subgraphs.
- [x] WP5.3 Establish the shared investor execution kernel: typed investor contracts, execution context and proposal schemas, reusable investor subgraph template, bounded research/evidence tool, and common test fixtures.
- [x] WP5.4 Build the market-and-growth investor module with its private behavior contract, prompts, evidence standards, interaction policy, persona-specific tools, and differentiated subgraph behavior.
- [x] WP5.5 Build the product-technology-and-defensibility investor module with its private behavior contract, prompts, evidence standards, interaction policy, persona-specific tools, and differentiated subgraph behavior.
- [x] WP5.6 Build the fundamentals-capital-and-execution investor module with its private behavior contract, prompts, evidence standards, interaction policy, persona-specific tools, and differentiated subgraph behavior.

## WP6: Session Orchestration and Live Interaction

- [x] WP6.1 Establish live interaction state and persistence for session events, position changes, decisions, execution status, idempotency, concurrency, and active-duration accounting.
- [x] WP6.2 Establish the investor-to-session orchestration contract for position, confidence, anchor challenges, follow-ups, bounded research candidates, and validated execution outcomes.
- [x] WP6.3 Build the checkpointed session graph for parallel investigation, shared evidence per pass, deterministic anchor selection, confidence-ordered follow-ups after the first pass, and recoverable execution.
- [x] WP6.4 Build questioning commands and the application commit boundary for starting interaction, submitting founder responses, retrying work, and resuming interrupted execution.
- [x] WP6.5 Build reconnectable progress transport, durable execution claims and recovery leases, timeout resolution, and a configurable fixed active-time budget that runs while founder input is awaited and pauses during preparation, provider waits, recovery, and retries.
- [ ] WP6.6 Build the live questioning room with persisted conversation events, investor handoff, active timing, streaming status, reconnect, retry, and accessible failure states.

## Later Work Packages

The following work packages define the implementation scope. Their slices will be added when each package is prepared for execution. WP3 establishes only the session bootstrap and intake handoff needed for pitch preparation; WP5 establishes investor execution capabilities but leaves full live session orchestration to WP6.

- WP7: Negotiation and offers.
- WP8: Reports, replay, and founder review.
- WP9: Verification and deployment.
