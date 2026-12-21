-- Deploy tet:utilisateur/user_deletion_log to pg
-- requires: utilisateur/schema

BEGIN;

CREATE TYPE utilisateur.user_deletion_origin AS ENUM ('self', 'support', 'inactivity');

CREATE TABLE utilisateur.user_deletion_log (
    id           integer                          PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id      uuid                             NOT NULL,
    origin       utilisateur.user_deletion_origin NOT NULL,
    requested_by uuid                             NULL,
    deleted_at   timestamptz                      NOT NULL DEFAULT now(),
    CONSTRAINT user_deletion_log_requester_matches_origin CHECK (
        CASE origin
            WHEN 'self' THEN requested_by IS NOT NULL AND requested_by = user_id
            WHEN 'support' THEN requested_by IS NOT NULL AND requested_by <> user_id
            WHEN 'inactivity' THEN requested_by IS NULL
        END
    )
);

CREATE INDEX user_deletion_log_user_id_idx ON utilisateur.user_deletion_log (user_id);

ALTER TABLE utilisateur.user_deletion_log ENABLE ROW LEVEL SECURITY;

COMMIT;
