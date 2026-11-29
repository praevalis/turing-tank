-- Adds the founder review lifecycle to pitches.

ALTER TABLE turing_app.pitches
    ADD COLUMN status text NOT NULL DEFAULT 'draft',
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD CONSTRAINT pitches_status_values CHECK (status IN ('draft', 'verified'));

GRANT UPDATE
    ON TABLE turing_app.pitches
    TO turing_app;

CREATE FUNCTION turing_app.prevent_verified_pitch_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status = 'verified' THEN
        RAISE EXCEPTION 'Verified pitches cannot be changed.'
            USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER pitches_verified_immutable
    BEFORE UPDATE ON turing_app.pitches
    FOR EACH ROW
    EXECUTE FUNCTION turing_app.prevent_verified_pitch_update();
