-- Adds durable live-interaction state, optimistic session revisions, and active-time budgeting.

ALTER TABLE turing_app.sessions
    ADD COLUMN active_budget_ms bigint NOT NULL DEFAULT 600000,
    ADD COLUMN active_timer_started_at timestamptz,
    ADD COLUMN revision bigint NOT NULL DEFAULT 0,
    ADD CONSTRAINT sessions_active_budget_positive CHECK (active_budget_ms > 0),
    ADD CONSTRAINT sessions_active_duration_within_budget CHECK (
        active_duration_ms <= active_budget_ms
    ),
    ADD CONSTRAINT sessions_revision_non_negative CHECK (revision >= 0);

CREATE TABLE turing_app.session_events (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES turing_app.sessions (id) ON DELETE CASCADE,
    actor_type text NOT NULL,
    actor_id uuid NOT NULL,
    content text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT session_events_actor_type_values CHECK (actor_type IN ('founder', 'investor')),
    CONSTRAINT session_events_content_present CHECK (content IS NULL OR btrim(content) <> '')
);

CREATE TABLE turing_app.position_changes (
    id uuid PRIMARY KEY,
    session_event_id uuid NOT NULL REFERENCES turing_app.session_events (id) ON DELETE CASCADE,
    previous_position text NOT NULL,
    new_position text NOT NULL,
    change_reason text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT position_changes_previous_position_present CHECK (btrim(previous_position) <> ''),
    CONSTRAINT position_changes_new_position_present CHECK (btrim(new_position) <> ''),
    CONSTRAINT position_changes_reason_present CHECK (btrim(change_reason) <> ''),
    CONSTRAINT position_changes_event_unique UNIQUE (session_event_id)
);

CREATE TABLE turing_app.decisions (
    id uuid PRIMARY KEY,
    session_event_id uuid NOT NULL REFERENCES turing_app.session_events (id) ON DELETE CASCADE,
    outcome text NOT NULL,
    rationale text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT decisions_outcome_present CHECK (btrim(outcome) <> ''),
    CONSTRAINT decisions_rationale_present CHECK (btrim(rationale) <> ''),
    CONSTRAINT decisions_event_unique UNIQUE (session_event_id)
);

CREATE TABLE turing_app.session_executions (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES turing_app.sessions (id) ON DELETE CASCADE,
    request_kind text NOT NULL,
    idempotency_key text NOT NULL,
    request_digest text NOT NULL,
    status text NOT NULL DEFAULT 'queued',
    completion_reason text,
    error_code text,
    last_event_id uuid REFERENCES turing_app.session_events (id),
    revision bigint NOT NULL DEFAULT 0,
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT session_executions_request_kind_values CHECK (
        request_kind IN ('start_interaction', 'founder_response', 'retry')
    ),
    CONSTRAINT session_executions_idempotency_key_present CHECK (btrim(idempotency_key) <> ''),
    CONSTRAINT session_executions_request_digest_present CHECK (btrim(request_digest) <> ''),
    CONSTRAINT session_executions_status_values CHECK (
        status IN ('queued', 'running', 'awaiting_input', 'paused', 'completed', 'failed')
    ),
    CONSTRAINT session_executions_completion_reason_values CHECK (
        completion_reason IS NULL
        OR completion_reason IN ('decisions_reached', 'time_expired')
    ),
    CONSTRAINT session_executions_completed_reason_required CHECK (
        status <> 'completed' OR completion_reason IS NOT NULL
    ),
    CONSTRAINT session_executions_revision_non_negative CHECK (revision >= 0),
    CONSTRAINT session_executions_unique_idempotency UNIQUE (session_id, idempotency_key)
);

CREATE INDEX session_events_session_created_at_idx
    ON turing_app.session_events (session_id, created_at, id);

CREATE INDEX position_changes_event_idx
    ON turing_app.position_changes (session_event_id, created_at, id);

CREATE INDEX decisions_event_idx
    ON turing_app.decisions (session_event_id, created_at, id);

CREATE INDEX session_executions_session_created_at_idx
    ON turing_app.session_executions (session_id, created_at, id);

CREATE OR REPLACE FUNCTION turing_app.assert_session_event_actor_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.actor_type = 'founder' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = NEW.session_id
              AND sessions.user_id = NEW.actor_id
        ) THEN
            RAISE EXCEPTION USING
                ERRCODE = '23514',
                CONSTRAINT = 'session_events_actor_scope',
                MESSAGE = 'The founder event actor must own the session.';
        END IF;
    ELSIF NOT EXISTS (
        SELECT 1
        FROM turing_app.session_investor_definitions
        WHERE session_investor_definitions.session_id = NEW.session_id
          AND session_investor_definitions.investor_definition_id = NEW.actor_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'session_events_actor_scope',
            MESSAGE = 'The investor event actor must belong to the session panel.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER session_events_actor_scope
AFTER INSERT OR UPDATE OF session_id, actor_type, actor_id ON turing_app.session_events
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION turing_app.assert_session_event_actor_scope();

CREATE OR REPLACE FUNCTION turing_app.assert_session_execution_event_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.last_event_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM turing_app.session_events
        WHERE session_events.id = NEW.last_event_id
          AND session_events.session_id = NEW.session_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'session_executions_event_scope',
            MESSAGE = 'The execution event must belong to the execution session.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER session_executions_event_scope
AFTER INSERT OR UPDATE OF session_id, last_event_id ON turing_app.session_executions
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION turing_app.assert_session_execution_event_scope();

REVOKE ALL ON TABLE turing_app.session_events,
    turing_app.position_changes,
    turing_app.decisions,
    turing_app.session_executions
    FROM PUBLIC;

GRANT SELECT, INSERT
    ON TABLE turing_app.session_events,
    turing_app.position_changes,
    turing_app.decisions
    TO turing_app;

GRANT SELECT, INSERT, UPDATE
    ON TABLE turing_app.session_executions
    TO turing_app;

ALTER TABLE turing_app.session_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.position_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.session_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY session_events_owner_access
    ON turing_app.session_events
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_events.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_events.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

CREATE POLICY position_changes_owner_access
    ON turing_app.position_changes
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.session_events
            JOIN turing_app.sessions ON sessions.id = session_events.session_id
            WHERE session_events.id = position_changes.session_event_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.session_events
            JOIN turing_app.sessions ON sessions.id = session_events.session_id
            WHERE session_events.id = position_changes.session_event_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

CREATE POLICY decisions_owner_access
    ON turing_app.decisions
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.session_events
            JOIN turing_app.sessions ON sessions.id = session_events.session_id
            WHERE session_events.id = decisions.session_event_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.session_events
            JOIN turing_app.sessions ON sessions.id = session_events.session_id
            WHERE session_events.id = decisions.session_event_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

CREATE POLICY session_executions_owner_access
    ON turing_app.session_executions
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_executions.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_executions.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );
