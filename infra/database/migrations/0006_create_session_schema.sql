-- Creates user-owned rehearsal sessions that begin before a pitch is confirmed.

CREATE TABLE turing_app.sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES turing_app.users (id) ON DELETE CASCADE,
    pitch_id uuid REFERENCES turing_app.pitches (id),
    status text NOT NULL DEFAULT 'intake',
    started_at timestamptz,
    completed_at timestamptz,
    active_duration_ms bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT sessions_status_values CHECK (status IN ('intake', 'active')),
    CONSTRAINT sessions_active_requires_pitch CHECK (
        status = 'intake' OR pitch_id IS NOT NULL
    ),
    CONSTRAINT sessions_active_duration_non_negative CHECK (active_duration_ms >= 0)
);

CREATE INDEX sessions_user_created_at_idx
    ON turing_app.sessions (user_id, created_at DESC);

REVOKE ALL ON TABLE turing_app.sessions FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE
    ON TABLE turing_app.sessions
    TO turing_app;

ALTER TABLE turing_app.sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY sessions_owner_access ON turing_app.sessions
    USING (user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid);
