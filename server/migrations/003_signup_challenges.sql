CREATE TABLE signup_challenges (
  token_hash text PRIMARY KEY,
  username text NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  code_expires_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz
);
CREATE INDEX signup_challenges_expiry ON signup_challenges(expires_at);
