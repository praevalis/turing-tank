-- Creates provenance-backed evidence and its many-to-many claim relationships.

CREATE TABLE turing_app.sources (
    id uuid PRIMARY KEY,
    source_url text NOT NULL,
    title text NOT NULL,
    publisher text NOT NULL,
    retrieved_at timestamptz NOT NULL,
    content_checksum text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT sources_source_url_present CHECK (btrim(source_url) <> ''),
    CONSTRAINT sources_title_present CHECK (btrim(title) <> ''),
    CONSTRAINT sources_publisher_present CHECK (btrim(publisher) <> ''),
    CONSTRAINT sources_content_checksum_present CHECK (btrim(content_checksum) <> '')
);

CREATE TABLE turing_app.evidence_items (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES turing_app.sessions (id) ON DELETE CASCADE,
    source_id uuid NOT NULL REFERENCES turing_app.sources (id),
    statement text NOT NULL,
    evidence_kind text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT evidence_items_statement_present CHECK (btrim(statement) <> ''),
    CONSTRAINT evidence_items_kind_values CHECK (
        evidence_kind IN ('fact', 'estimate', 'opinion')
    )
);

CREATE TABLE turing_app.evidence_claims (
    id uuid PRIMARY KEY,
    evidence_item_id uuid NOT NULL REFERENCES turing_app.evidence_items (id) ON DELETE CASCADE,
    claim_id uuid NOT NULL REFERENCES turing_app.claims (id) ON DELETE CASCADE,
    relationship_kind text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT evidence_claims_relationship_values CHECK (
        relationship_kind IN ('supports', 'challenges', 'related')
    ),
    CONSTRAINT evidence_claims_item_claim_unique UNIQUE (evidence_item_id, claim_id)
);

CREATE INDEX evidence_items_session_created_at_idx
    ON turing_app.evidence_items (session_id, created_at, id);

CREATE INDEX evidence_items_source_idx
    ON turing_app.evidence_items (source_id);

CREATE INDEX evidence_claims_claim_idx
    ON turing_app.evidence_claims (claim_id, created_at, id);

REVOKE ALL ON TABLE turing_app.sources, turing_app.evidence_items, turing_app.evidence_claims FROM PUBLIC;

GRANT SELECT, INSERT
    ON TABLE turing_app.sources, turing_app.evidence_items, turing_app.evidence_claims
    TO turing_app;

ALTER TABLE turing_app.evidence_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE turing_app.evidence_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY evidence_items_session_owner_access ON turing_app.evidence_items
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = evidence_items.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = evidence_items.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

CREATE POLICY evidence_claims_session_owner_access ON turing_app.evidence_claims
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.evidence_items
            JOIN turing_app.sessions ON sessions.id = evidence_items.session_id
            WHERE evidence_items.id = evidence_claims.evidence_item_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.evidence_items
            JOIN turing_app.sessions ON sessions.id = evidence_items.session_id
            WHERE evidence_items.id = evidence_claims.evidence_item_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );
