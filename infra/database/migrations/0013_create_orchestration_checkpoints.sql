-- Creates the isolated PostgreSQL schema used by LangGraph checkpoint persistence.

CREATE SCHEMA turing_checkpoints AUTHORIZATION turing_migrate;

CREATE TABLE turing_checkpoints.checkpoint_migrations (
    v integer PRIMARY KEY
);

CREATE TABLE turing_checkpoints.checkpoints (
    thread_id text NOT NULL,
    checkpoint_ns text NOT NULL DEFAULT '',
    checkpoint_id text NOT NULL,
    parent_checkpoint_id text,
    type text,
    checkpoint jsonb NOT NULL,
    metadata jsonb NOT NULL DEFAULT '{}',
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
);

CREATE TABLE turing_checkpoints.checkpoint_blobs (
    thread_id text NOT NULL,
    checkpoint_ns text NOT NULL DEFAULT '',
    channel text NOT NULL,
    version text NOT NULL,
    type text NOT NULL,
    blob bytea,
    PRIMARY KEY (thread_id, checkpoint_ns, channel, version)
);

CREATE TABLE turing_checkpoints.checkpoint_writes (
    thread_id text NOT NULL,
    checkpoint_ns text NOT NULL DEFAULT '',
    checkpoint_id text NOT NULL,
    task_id text NOT NULL,
    idx integer NOT NULL,
    channel text NOT NULL,
    type text,
    blob bytea NOT NULL,
    task_path text NOT NULL DEFAULT '',
    PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
);

INSERT INTO turing_checkpoints.checkpoint_migrations (v)
VALUES (0), (1), (2), (3), (4), (5);

REVOKE ALL ON SCHEMA turing_checkpoints FROM PUBLIC;
REVOKE ALL ON TABLE turing_checkpoints.checkpoint_migrations,
    turing_checkpoints.checkpoints,
    turing_checkpoints.checkpoint_blobs,
    turing_checkpoints.checkpoint_writes
    FROM PUBLIC;

GRANT USAGE ON SCHEMA turing_checkpoints TO turing_app;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE turing_checkpoints.checkpoints,
        turing_checkpoints.checkpoint_blobs,
        turing_checkpoints.checkpoint_writes
    TO turing_app;
