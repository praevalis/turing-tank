-- Creates user-owned pitches, their private deck metadata, and founder claims.

CREATE TABLE turing_app.assets (
    id uuid PRIMARY KEY,
    storage_provider text NOT NULL,
    storage_key text NOT NULL,
    original_filename text NOT NULL,
    media_type text NOT NULL,
    byte_size bigint NOT NULL,
    checksum text NOT NULL,
    upload_status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assets_storage_key_unique UNIQUE (storage_provider, storage_key),
    CONSTRAINT assets_byte_size_positive CHECK (byte_size > 0),
    CONSTRAINT assets_upload_status_values CHECK (upload_status IN ('pending', 'ready', 'failed'))
);

CREATE TABLE turing_app.pitches (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES turing_app.users (id) ON DELETE CASCADE,
    deck_asset_id uuid REFERENCES turing_app.assets (id) DEFERRABLE INITIALLY DEFERRED,
    text_input text,
    fundraising_amount numeric NOT NULL,
    fundraising_currency text NOT NULL,
    fundraising_use text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pitches_fundraising_amount_positive CHECK (fundraising_amount > 0),
    CONSTRAINT pitches_fundraising_currency_present CHECK (btrim(fundraising_currency) <> ''),
    CONSTRAINT pitches_fundraising_use_present CHECK (btrim(fundraising_use) <> ''),
    CONSTRAINT pitches_source_present CHECK (btrim(COALESCE(text_input, '')) <> '' OR deck_asset_id IS NOT NULL)
);

CREATE UNIQUE INDEX pitches_deck_asset_key
    ON turing_app.pitches (deck_asset_id)
    WHERE deck_asset_id IS NOT NULL;

CREATE INDEX pitches_user_created_at_idx
    ON turing_app.pitches (user_id, created_at DESC);

CREATE TABLE turing_app.claims (
    id uuid PRIMARY KEY,
    pitch_id uuid NOT NULL REFERENCES turing_app.pitches (id) ON DELETE CASCADE,
    claim_text text NOT NULL,
    claim_kind text NOT NULL,
    verification_status text NOT NULL DEFAULT 'unverified',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT claims_text_present CHECK (btrim(claim_text) <> ''),
    CONSTRAINT claims_kind_present CHECK (btrim(claim_kind) <> ''),
    CONSTRAINT claims_verification_status_values CHECK (verification_status = 'unverified')
);

CREATE INDEX claims_pitch_created_at_idx
    ON turing_app.claims (pitch_id, created_at);

REVOKE ALL ON TABLE turing_app.assets, turing_app.pitches, turing_app.claims FROM PUBLIC;

GRANT SELECT, INSERT
    ON TABLE turing_app.pitches
    TO turing_app;

GRANT SELECT, INSERT, UPDATE
    ON TABLE turing_app.assets, turing_app.claims
    TO turing_app;

ALTER TABLE turing_app.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.pitches ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY pitches_owner_access ON turing_app.pitches
    USING (user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid);

CREATE POLICY assets_pitch_owner_access ON turing_app.assets
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.pitches
            WHERE pitches.deck_asset_id = assets.id
              AND pitches.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.pitches
            WHERE pitches.deck_asset_id = assets.id
              AND pitches.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

CREATE POLICY claims_pitch_owner_access ON turing_app.claims
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.pitches
            WHERE pitches.id = claims.pitch_id
              AND pitches.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.pitches
            WHERE pitches.id = claims.pitch_id
              AND pitches.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );
