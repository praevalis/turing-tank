-- Adds session review state, claim confirmation state, and progressive draft pitch fields.

ALTER TABLE turing_app.sessions
    DROP CONSTRAINT sessions_status_values,
    ADD CONSTRAINT sessions_status_values CHECK (status IN ('intake', 'review', 'active'));

ALTER TABLE turing_app.sessions
    DROP CONSTRAINT sessions_active_requires_pitch,
    ADD CONSTRAINT sessions_active_requires_pitch CHECK (
        status = 'intake' OR pitch_id IS NOT NULL
    );

ALTER TABLE turing_app.claims
    DROP CONSTRAINT claims_verification_status_values;

ALTER TABLE turing_app.claims
    RENAME COLUMN verification_status TO confirmation_status;

ALTER TABLE turing_app.claims
    ALTER COLUMN confirmation_status SET DEFAULT 'pending',
    ADD CONSTRAINT claims_confirmation_status_values CHECK (
        confirmation_status IN ('pending', 'confirmed', 'rejected')
    );

ALTER TABLE turing_app.pitches
    ALTER COLUMN fundraising_amount DROP NOT NULL,
    ALTER COLUMN fundraising_currency DROP NOT NULL,
    ALTER COLUMN fundraising_use DROP NOT NULL;
