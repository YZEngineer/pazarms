-- One-time links for sellers who forgot their password. The link holds the token; here is only its hash.
CREATE TABLE password_links (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, -- a new link replaces the old one
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);
