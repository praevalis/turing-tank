-- Prevents evidence from relating a session to a claim from another pitch.

CREATE OR REPLACE FUNCTION turing_app.assert_evidence_claim_pitch_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM turing_app.evidence_items AS evidence_item
        JOIN turing_app.sessions AS session_record
            ON session_record.id = evidence_item.session_id
        JOIN turing_app.claims AS claim
            ON claim.id = NEW.claim_id
        WHERE evidence_item.id = NEW.evidence_item_id
          AND session_record.pitch_id = claim.pitch_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'evidence_claims_session_pitch_match',
            MESSAGE = 'The evidence claim must belong to the evidence session pitch.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER evidence_claims_session_pitch_match
AFTER INSERT OR UPDATE OF evidence_item_id, claim_id ON turing_app.evidence_claims
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION turing_app.assert_evidence_claim_pitch_scope();

CREATE OR REPLACE FUNCTION turing_app.assert_session_evidence_claim_pitch_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM turing_app.evidence_items AS evidence_item
        JOIN turing_app.evidence_claims AS evidence_claim
            ON evidence_claim.evidence_item_id = evidence_item.id
        JOIN turing_app.claims AS claim
            ON claim.id = evidence_claim.claim_id
        WHERE evidence_item.session_id = NEW.id
          AND claim.pitch_id IS DISTINCT FROM NEW.pitch_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'evidence_claims_session_pitch_match',
            MESSAGE = 'The evidence claim must belong to the evidence session pitch.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER sessions_evidence_claim_pitch_match
AFTER UPDATE OF pitch_id ON turing_app.sessions
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION turing_app.assert_session_evidence_claim_pitch_scope();

CREATE OR REPLACE FUNCTION turing_app.assert_claim_evidence_session_pitch_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM turing_app.evidence_claims AS evidence_claim
        JOIN turing_app.evidence_items AS evidence_item
            ON evidence_item.id = evidence_claim.evidence_item_id
        JOIN turing_app.sessions AS session_record
            ON session_record.id = evidence_item.session_id
        WHERE evidence_claim.claim_id = NEW.id
          AND session_record.pitch_id IS DISTINCT FROM NEW.pitch_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '23514',
            CONSTRAINT = 'evidence_claims_session_pitch_match',
            MESSAGE = 'The evidence claim must belong to the evidence session pitch.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER claims_evidence_session_pitch_match
AFTER UPDATE OF pitch_id ON turing_app.claims
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION turing_app.assert_claim_evidence_session_pitch_scope();
