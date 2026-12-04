-- Email verification and invitations.

-- Accounts that already exist are treated as verified; new sign-ups start unverified.
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
UPDATE users SET email_verified = true;

-- Many people have a single name.
ALTER TABLE users ALTER COLUMN last_name DROP NOT NULL;

-- An admin invites a colleague by email; the colleague sets their own name and password.
-- Only a SHA-256 hash of the invitation token is stored.
CREATE TABLE invitations (
    id          varchar(36)  PRIMARY KEY,
    email       varchar(255) NOT NULL,
    tenant_id   varchar(255) NOT NULL,
    org_id      varchar(255),
    role        varchar(32)  NOT NULL,
    token_hash  varchar(64)  NOT NULL,
    invited_by  varchar(255) NOT NULL,
    created_at  timestamp(6) NOT NULL,
    expires_at  timestamp(6) NOT NULL,
    accepted_at timestamp(6),
    CONSTRAINT uk_invitations_token_hash UNIQUE (token_hash)
);

CREATE INDEX idx_invitations_tenant ON invitations (tenant_id);
CREATE INDEX idx_invitations_org ON invitations (org_id);
CREATE INDEX idx_invitations_email ON invitations (lower(email));
