# Turing Tank Data Model

## Purpose

This document defines the relational domain model for Turing Tank. It describes the records the application keeps, the relationships between them, and the rules that protect their meaning.

The model separates founder input, sourced evidence, investor reasoning, negotiation, and reporting. It keeps durable application data independent from workflow checkpoints and agent implementation details.

The field names below use PostgreSQL's lowercase `snake_case` convention. Each table has a UUID `id` primary key and a `created_at` timestamp. Mutable tables also have an `updated_at` timestamp. Relationship fields use UUIDs rather than display names, registry keys, or other text values.

## Relational Model

The diagram shows the domain tables and the physical join tables needed to represent many-to-many relationships. The join tables are persistence records, not additional domain concepts.

```mermaid
erDiagram
    USER {
        uuid id PK
        text email UK
        text display_name
        timestamptz created_at
        timestamptz updated_at
    }
    CREDENTIAL {
        uuid id PK
        uuid user_id FK
        text credential_type
        text provider_key
        text provider_subject
        text password_hash
        text status
        timestamptz last_used_at
        timestamptz created_at
        timestamptz updated_at
    }
    USER ||--o{ CREDENTIAL : has

    PITCH {
        uuid id PK
        uuid user_id FK
        uuid deck_asset_id FK
        text text_input
        numeric fundraising_amount
        text fundraising_currency
        text fundraising_use
        numeric equity_percentage
        text valuation_terms
        text status
        timestamptz created_at
        timestamptz updated_at
    }
    ASSET {
        uuid id PK
        text storage_provider
        text storage_key
        text original_filename
        text media_type
        bigint byte_size
        text checksum
        text upload_status
        timestamptz created_at
        timestamptz updated_at
    }
    CLAIM {
        uuid id PK
        uuid pitch_id FK
        uuid superseded_by_claim_id FK
        text claim_text
        text claim_kind
        text confirmation_status
        timestamptz created_at
        timestamptz updated_at
    }
    USER ||--o{ PITCH : owns
    PITCH o|--|| ASSET : uses_as_deck
    PITCH ||--o{ CLAIM : states
    CLAIM ||--o| CLAIM : supersedes

    SESSION {
        uuid id PK
        uuid user_id FK
        uuid pitch_id FK
        text status
        timestamptz started_at
        timestamptz completed_at
        bigint active_duration_ms
        bigint active_budget_ms
        timestamptz active_timer_started_at
        bigint revision
        timestamptz created_at
        timestamptz updated_at
    }
    SESSION_INVESTOR_DEFINITION {
        uuid id PK
        uuid session_id FK
        uuid investor_definition_id FK
        timestamptz created_at
    }
    USER ||--o{ SESSION : owns
    PITCH ||--o{ SESSION : selected_for
    SESSION ||--o{ SESSION_INVESTOR_DEFINITION : includes

    SESSION_EXECUTION {
        uuid id PK
        uuid session_id FK
        text request_kind
        text idempotency_key
        text request_digest
        text status
        text completion_reason
        text error_code
        uuid last_event_id FK
        bigint revision
        text claim_token
        timestamptz claim_expires_at
        timestamptz started_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }
    SESSION ||--o{ SESSION_EXECUTION : runs

    INVESTOR_DEFINITION {
        uuid id PK
        text investor_key
        integer revision
        text display_name
        text public_focus
        text profile_description
        text lifecycle_status
        timestamptz created_at
        timestamptz updated_at
    }
    INVESTOR_DEFINITION ||--o{ SESSION_INVESTOR_DEFINITION : referenced_by

    SOURCE {
        uuid id PK
        text source_url
        text title
        text publisher
        timestamptz retrieved_at
        text content_checksum
        timestamptz created_at
    }
    EVIDENCE_ITEM {
        uuid id PK
        uuid session_id FK
        uuid source_id FK
        text statement
        text evidence_kind
        timestamptz created_at
    }
    EVIDENCE_CLAIM {
        uuid id PK
        uuid evidence_item_id FK
        uuid claim_id FK
        text relationship_kind
        timestamptz created_at
    }
    SESSION ||--o{ EVIDENCE_ITEM : accepts
    SOURCE ||--o{ EVIDENCE_ITEM : documents
    EVIDENCE_ITEM ||--o{ EVIDENCE_CLAIM : relates
    CLAIM ||--o{ EVIDENCE_CLAIM : supported_by

    SESSION_EVENT {
        uuid id PK
        uuid session_id FK
        text actor_type
        uuid actor_id
        text content
        timestamptz created_at
    }
    POSITION_CHANGE {
        uuid id PK
        uuid session_event_id FK
        text previous_position
        text new_position
        text change_reason
        timestamptz created_at
    }
    DECISION {
        uuid id PK
        uuid session_event_id FK
        text outcome
        text rationale
        timestamptz created_at
    }
    SESSION ||--o{ SESSION_EVENT : contains
    SESSION_EVENT ||--o| POSITION_CHANGE : carries
    SESSION_EVENT ||--o| DECISION : carries

    OFFER {
        uuid id PK
        uuid session_event_id FK
        uuid investor_definition_id FK
        uuid preceding_offer_id FK
        text proposer_type
        numeric investment_amount
        text currency_code
        numeric equity_percentage
        text valuation_terms
        text conditions
        text rationale
        text resolution
        timestamptz resolved_at
        timestamptz created_at
        timestamptz updated_at
    }
    SESSION_EVENT ||--o| OFFER : carries
    INVESTOR_DEFINITION ||--o{ OFFER : contextualizes
    OFFER ||--o{ OFFER : precedes

    REPORT {
        uuid id PK
        uuid session_id FK
        text status
        timestamptz created_at
        timestamptz updated_at
    }
    REPORT_SECTION {
        uuid id PK
        uuid report_id FK
        text section_type
        integer display_order
        text title
        text body
        timestamptz created_at
        timestamptz updated_at
    }
    REPORT_FINDING {
        uuid id PK
        uuid report_section_id FK
        text summary
        text impact
        text recommendation
        timestamptz created_at
        timestamptz updated_at
    }
    REPORT_FINDING_CLAIM {
        uuid id PK
        uuid report_finding_id FK
        uuid claim_id FK
        timestamptz created_at
    }
    REPORT_FINDING_EVIDENCE {
        uuid id PK
        uuid report_finding_id FK
        uuid evidence_item_id FK
        integer citation_order
        timestamptz created_at
    }
    REPORT_FINDING_EVENT {
        uuid id PK
        uuid report_finding_id FK
        uuid session_event_id FK
        timestamptz created_at
    }
    REPORT_FINDING_INVESTOR {
        uuid id PK
        uuid report_finding_id FK
        uuid investor_definition_id FK
        timestamptz created_at
    }
    SESSION ||--o| REPORT : produces
    REPORT ||--|{ REPORT_SECTION : contains
    REPORT_SECTION o|--o| REPORT_FINDING : presents
    REPORT_FINDING ||--o{ REPORT_FINDING_CLAIM : addresses
    CLAIM ||--o{ REPORT_FINDING_CLAIM : addressed_by
    REPORT_FINDING ||--o{ REPORT_FINDING_EVIDENCE : cites
    EVIDENCE_ITEM ||--o{ REPORT_FINDING_EVIDENCE : cited_by
    REPORT_FINDING ||--o{ REPORT_FINDING_EVENT : explains
    SESSION_EVENT ||--o{ REPORT_FINDING_EVENT : explained_by
    REPORT_FINDING ||--o{ REPORT_FINDING_INVESTOR : concerns
    INVESTOR_DEFINITION ||--o{ REPORT_FINDING_INVESTOR : reviewed_by
```

## Identity

`User` represents the person using the product. Every user has one required email address, and email is unique across users. The user owns pitches and sessions. Profile metadata belongs on the user record rather than in a separate profile entity.

`Credential` represents one way for a user to authenticate. A password credential stores a one-way password hash. An external provider credential stores its provider key and provider subject. These authentication variants use separate credential rows when one user supports more than one method. A credential does not duplicate the user's email.

The credential type determines which authentication fields are valid. A password credential has a `password_hash` and no provider subject. An external provider credential has both `provider_key` and `provider_subject` and no password hash. The pair of provider fields is unique.

## Pitches, Assets, and Claims

`Pitch` is a reusable input package for one idea. During `draft`, it can be progressively populated and may temporarily omit fundraising information, but it must contain at least one of `text_input` or `deck_asset_id`. Before confirmation, the fundraising fields must also be complete. `text_input` is founder-provided short-pitch content; it does not hold a copy of extracted deck text. Founder-provided equity and valuation expectations are optional pitch terms and remain nullable when the founder does not provide them. A session can begin its intake without a pitch, create and attach a draft pitch on its first input, and resume updates until the pitch is ready for claim confirmation. The same confirmed pitch can be selected by independent sessions.

A pitch starts as a `draft` while the system proposes claims from transient source text and the founder reviews the intake. Founder confirmation moves it to `verified`; verified pitch content cannot be changed. A revised pitch is represented by another pitch record without a predecessor link. This keeps each session tied to the exact confirmed input without creating a pitch revision model.

`Asset` represents a file stored outside the database. It keeps the object-storage location and file metadata needed to retrieve and validate the file. It does not store the file contents or a permanent access URL. The pitch owns the asset relationship, so the asset does not repeat `user_id`.

`Claim` represents a meaningful assertion proposed from the pitch's transient source text and reviewed as part of intake confirmation. Claims belong to the pitch and give research a focused subject. The intake workflow recognizes and persists original claims as a batch; arbitrary standalone claim creation is not supported. `confirmation_status` records whether the proposal is pending, confirmed, or rejected by the founder. A correction creates a new claim and sets the old claim's `superseded_by_claim_id`; the old claim is also rejected, preserving the review history while making the successor current. An explicit rejection leaves that field null. A supersession must remain within the same pitch and cannot branch. Evidence is represented through the `evidence_claims` relationship rather than a duplicate claim-level evidence flag. The extracted source body is not stored as a second durable record.

## Sessions and Investors

`Session` is the durable record of one rehearsal. It belongs to one user and stores lifecycle, concurrency, and active-time information for the rehearsal. `active_budget_ms` is copied from configuration when the session is created, so later configuration changes do not alter an existing rehearsal. `active_duration_ms` records consumed interaction time, while `active_timer_started_at` is set only while founder and investor interaction is active. Timer timestamps and elapsed-time calculations use PostgreSQL's clock so multiple application instances share one authority. Preparation, provider work, recovery, and retries leave that timer paused. `revision` is incremented by state-changing application commits for optimistic concurrency.

A session may begin in `intake` with a null `pitch_id`, remain in `intake` while its draft pitch is progressively populated, move to `review` after claim recognition completes, and become `active` only after founder confirmation.

The session panel is represented by `session_investor_definitions`. This is a physical join table rather than a separate domain entity. It contains three distinct UUID references to `InvestorDefinition`. It stores membership only. Runtime questioning and negotiation order are not persisted in the panel membership record.

`InvestorDefinition` is a registry record for an investor implementation. It has a UUID identity, an `investor_key`, a revision, public display metadata, and lifecycle status. The pair of `investor_key` and `revision` is unique. A new definition revision is a new row, and a retired definition remains addressable by sessions that used it.

Prompts, behavior rules, internal thresholds, and investor-owned tools do not belong in the persistence model. The registry and investor modules own those details.

## Evidence and Sources

`Source` records the provenance of an external reference. `EvidenceItem` records a source-backed statement accepted into a session. Its `evidence_kind` is one of `fact`, `estimate`, or `opinion`: a fact includes directly observed or reported measurements and benchmarks, an estimate includes sourced ranges or forecasts, and an opinion is an attributed expert or analyst judgment. Evidence is shared across the panel, even when one investor initiated the research. Assumptions and investor interpretations remain separate from evidence items.

`evidence_claims` links evidence to claims. The relationship is many-to-many because one source statement can support or challenge several claims, and a claim can have several supporting or contradictory evidence items. `relationship_kind` describes whether the evidence supports, challenges, or otherwise relates to the claim.

Failed searches and raw provider responses are not durable domain records. Only accepted evidence with enough provenance for inspection and citation enters the session model.

## Session Events and Reasoning

`SessionEvent` is the chronological record of one meaningful exchange in a session. It stores the session, an actor reference, optional content, and its creation time. `actor_type` identifies whether `actor_id` refers to a user or an investor definition. The actor reference is a typed UUID reference. Events are ordered by their creation time rather than by a separate conversation or turn model.

`PositionChange` is a dependent detail of a session event. It records an investor's previous position, new position, and reason for changing. The reason can be a founder's argument, external evidence, or the investor's own assessment. A position change does not require an evidence record.

`Decision` is a dependent detail of a session event. It records an investor's final outcome and rationale. It is separate from a position change because an investor can change position during questioning without reaching a final decision.

The event content and dependent details together preserve the exchange. The model does not introduce separate question, answer, statement, message, or turn entities.

`SessionExecution` records an application-owned live-interaction command and its recoverable status. Its idempotency key and request digest make retrying the same command safe and reject reuse of a key for different input. A running execution has a private claim token and short lease so one graph worker owns external work at a time; an expired lease permits checkpoint recovery after a process failure. A stale execution means its graph result was rejected because the application snapshot was obsolete, not that a worker attempt merely lost its lease. A completed execution has a machine-readable completion reason such as `decisions_reached` or `time_expired`; the reason is set by application state transitions, not generated by an LLM. It is separate from LangGraph checkpoints, which contain workflow execution state but do not replace accepted application state. An execution may reference the latest committed session event for stream replay and recovery.

## Offers and Negotiation

`Offer` is a dependent detail of a session event. It records one proposed set of deal terms, the investor context, the proposer type, the rationale visible to the founder, and its resolution.

Every offer has an `investor_definition_id` because the negotiation remains associated with one investor even when the founder is the proposer. `proposer_type` distinguishes an investor proposal from a founder proposal. A founder proposal uses the user who owns the session as its proposer without adding a polymorphic proposer foreign key.

`preceding_offer_id` links a counteroffer to the offer it answers. A counteroffer is another offer record with its own terms. The negotiation rule that permits at most one investor to receive a second turn is enforced by session behavior rather than by adding response or counteroffer entities.

Offer terms do not change after creation. Resolution fields can change to record acceptance, rejection, or a countered state. A session can finish without any offer.

## Reports and Findings

`Report` belongs to one session. Each session has one report. A report can contain complete or partial debrief content, and its sections can be appended or updated in place.

`ReportSection` is an ordered presentation record. Its section type is one of `summary`, `finding`, `investor_review`, `negotiation`, or `practice_plan`. A finding section presents one `ReportFinding`, but other sections do not need a finding.

`ReportFinding` is an issue-focused conclusion for the founder. It can address multiple claims, cite selected evidence, reference the session events that explain the conclusion, and apply to one or more investors. A finding without investor links applies to the panel as a whole.

The report exposes only the facts and evidence that support its findings. It does not expose every research result, provider response, or internal reasoning record.

## Ownership and Data Access

User-owned records are protected by row-level security. Directly owned tables carry the user relationship needed to establish ownership. Descendant records enforce access through their pitch, session, report, or join-table relationships rather than copying `user_id` onto every table.

The main ownership paths are:

- `users` owns `pitches` and `sessions`.
- `pitches` owns `claims` and its deck `asset`.
- `sessions` owns evidence, session events, and the panel membership.
- `sessions` owns its `report`, which owns report sections and findings.

`investor_definitions` is registry-owned rather than user-owned. `sources` are provenance records used by session evidence. Access to user-specific evidence remains governed through the owning session.

## Model Boundaries

The domain model stores the accepted records that describe a pitch, a session, its reasoning, its negotiation, and its report. Workflow execution details remain separate. Graph checkpoints, nested investor state, prompts, behavior contracts, tool definitions, and model-provider details support execution without replacing those durable records.
