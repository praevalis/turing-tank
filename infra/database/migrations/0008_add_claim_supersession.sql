-- Preserves claim history when a founder corrects a proposed claim.

ALTER TABLE turing_app.claims
    ADD COLUMN superseded_by_claim_id uuid NULL,
    ADD CONSTRAINT claims_superseded_by_not_self
        CHECK (superseded_by_claim_id IS NULL OR superseded_by_claim_id <> id),
    ADD CONSTRAINT claims_pitch_id_id_unique UNIQUE (pitch_id, id),
    ADD CONSTRAINT claims_superseded_by_same_pitch_fk
        FOREIGN KEY (pitch_id, superseded_by_claim_id)
        REFERENCES turing_app.claims (pitch_id, id);
