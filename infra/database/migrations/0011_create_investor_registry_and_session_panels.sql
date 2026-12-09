-- Creates revisioned investor definitions and immutable session panel membership.

CREATE TABLE turing_app.investor_definitions (
    id uuid PRIMARY KEY,
    investor_key text NOT NULL,
    revision integer NOT NULL,
    display_name text NOT NULL,
    public_focus text NOT NULL,
    profile_description text NOT NULL,
    lifecycle_status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT investor_definitions_key_present CHECK (btrim(investor_key) <> ''),
    CONSTRAINT investor_definitions_revision_positive CHECK (revision > 0),
    CONSTRAINT investor_definitions_display_name_present CHECK (btrim(display_name) <> ''),
    CONSTRAINT investor_definitions_public_focus_present CHECK (btrim(public_focus) <> ''),
    CONSTRAINT investor_definitions_profile_description_present CHECK (
        btrim(profile_description) <> ''
    ),
    CONSTRAINT investor_definitions_lifecycle_status_values CHECK (
        lifecycle_status IN ('active', 'retired')
    ),
    CONSTRAINT investor_definitions_key_revision_unique UNIQUE (investor_key, revision)
);

CREATE UNIQUE INDEX investor_definitions_active_key
    ON turing_app.investor_definitions (investor_key)
    WHERE lifecycle_status = 'active';

CREATE INDEX investor_definitions_active_idx
    ON turing_app.investor_definitions (lifecycle_status, investor_key);

CREATE TABLE turing_app.session_investor_definitions (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES turing_app.sessions (id) ON DELETE CASCADE,
    investor_definition_id uuid NOT NULL REFERENCES turing_app.investor_definitions (id),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT session_investor_definitions_unique
        UNIQUE (session_id, investor_definition_id)
);

CREATE INDEX session_investor_definitions_session_idx
    ON turing_app.session_investor_definitions (session_id, investor_definition_id);

REVOKE ALL ON TABLE turing_app.investor_definitions,
    turing_app.session_investor_definitions FROM PUBLIC;

GRANT SELECT ON TABLE turing_app.investor_definitions TO turing_app;
GRANT SELECT, INSERT ON TABLE turing_app.session_investor_definitions TO turing_app;

ALTER TABLE turing_app.session_investor_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY session_investor_definitions_owner_access
    ON turing_app.session_investor_definitions
    USING (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_investor_definitions.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM turing_app.sessions
            WHERE sessions.id = session_investor_definitions.session_id
              AND sessions.user_id = NULLIF(current_setting('turing_app.user_id', true), '')::uuid
        )
    );

INSERT INTO turing_app.investor_definitions (
    id,
    investor_key,
    revision,
    display_name,
    public_focus,
    profile_description
)
VALUES
    (
        '9b2e9a5b-3a0f-4d65-9ec9-9f8c8c0b2d11',
        'market-and-growth',
        1,
        'Market & Growth',
        'Customer demand, positioning, distribution, and scale.',
        'Examines whether the business can earn durable demand and grow beyond its first customers.'
    ),
    (
        '4c1f0f8d-9f2e-4a31-81ab-3d7e6cc2f4a8',
        'product-technology-and-defensibility',
        1,
        'Product, Technology & Defensibility',
        'Feasibility, differentiation, technology, and replaceability.',
        'Examines whether the product works, matters to customers, and can remain difficult to replace.'
    ),
    (
        'd7b6e2c4-5a8f-4e19-b3d2-7c4a9f1e6b55',
        'capital-and-execution',
        1,
        'Capital & Execution',
        'Traction, economics, capital needs, and operating discipline.',
        'Examines whether the company can execute responsibly and turn capital into continued progress.'
    );

INSERT INTO turing_app.session_investor_definitions (
    id,
    session_id,
    investor_definition_id
)
SELECT
    md5(session_record.id::text || ':' || investor_definition.id::text)::uuid,
    session_record.id,
    investor_definition.id
FROM turing_app.sessions AS session_record
CROSS JOIN turing_app.investor_definitions AS investor_definition
WHERE investor_definition.lifecycle_status = 'active'
  AND NOT EXISTS (
      SELECT 1
      FROM turing_app.session_investor_definitions AS existing_panel_member
      WHERE existing_panel_member.session_id = session_record.id
        AND existing_panel_member.investor_definition_id = investor_definition.id
  );
