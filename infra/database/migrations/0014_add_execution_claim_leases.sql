-- Adds durable execution ownership and an explicit stale terminal state.

ALTER TABLE turing_app.session_executions
    ADD COLUMN claim_token text,
    ADD COLUMN claim_expires_at timestamptz;

ALTER TABLE turing_app.session_executions
    DROP CONSTRAINT session_executions_status_values,
    ADD CONSTRAINT session_executions_status_values CHECK (
        status IN ('queued', 'running', 'awaiting_input', 'paused', 'completed', 'failed', 'stale')
    );

ALTER TABLE turing_app.session_executions
    ADD CONSTRAINT session_executions_claim_pair CHECK (
        (claim_token IS NULL AND claim_expires_at IS NULL)
        OR (claim_token IS NOT NULL AND claim_expires_at IS NOT NULL)
    );

CREATE INDEX session_executions_claim_expiry_idx
    ON turing_app.session_executions (status, claim_expires_at);
