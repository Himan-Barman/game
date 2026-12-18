CREATE TABLE direct_messages (
  id uuid PRIMARY KEY,
  sender uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  recipient uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(sender <> recipient)
);
CREATE INDEX direct_messages_sender ON direct_messages(sender,created_at DESC);
CREATE INDEX direct_messages_recipient ON direct_messages(recipient,created_at DESC);
