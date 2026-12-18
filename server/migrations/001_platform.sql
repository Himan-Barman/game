CREATE TABLE users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  verified_at timestamptz,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player','admin')),
  suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE profiles (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 24),
  avatar text NOT NULL DEFAULT 'orbit',
  bio text NOT NULL DEFAULT '' CHECK (length(bio) <= 160)
);
CREATE TABLE preferences (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  sound boolean NOT NULL DEFAULT true,
  invitations boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE account_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify','reset')),
  expires_at timestamptz NOT NULL,
  UNIQUE(user_id,purpose)
);
CREATE TABLE friendships (
  sender uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  recipient uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  accepted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(sender,recipient), CHECK(sender <> recipient)
);
CREATE UNIQUE INDEX friendship_pair ON friendships(LEAST(sender,recipient),GREATEST(sender,recipient));
CREATE TABLE blocks (
  owner uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  target uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY(owner,target), CHECK(owner <> target)
);
CREATE TABLE games (id text PRIMARY KEY, name text NOT NULL);
INSERT INTO games VALUES ('ludo','Ludo');
CREATE TABLE rooms (
  code text PRIMARY KEY,
  game_id text NOT NULL REFERENCES games,
  snapshot jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE room_players (
  room_code text NOT NULL REFERENCES rooms ON DELETE CASCADE,
  player_id text NOT NULL,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  PRIMARY KEY(room_code,player_id)
);
CREATE TABLE matches (
  id uuid PRIMARY KEY,
  game_id text NOT NULL REFERENCES games,
  room_code text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE TABLE match_participants (
  match_id uuid NOT NULL REFERENCES matches ON DELETE CASCADE,
  player_id text NOT NULL,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  name text NOT NULL,
  bot boolean NOT NULL DEFAULT false,
  PRIMARY KEY(match_id,player_id)
);
CREATE INDEX participant_history ON match_participants(user_id,match_id);
CREATE TABLE game_states (
  match_id uuid PRIMARY KEY REFERENCES matches ON DELETE CASCADE,
  version integer NOT NULL,
  state jsonb NOT NULL
);
CREATE TABLE game_events (
  match_id uuid NOT NULL REFERENCES matches ON DELETE CASCADE,
  version integer NOT NULL,
  action_id text,
  event jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(match_id,version), UNIQUE(match_id,action_id)
);
CREATE TABLE match_results (
  match_id uuid NOT NULL,
  player_id text NOT NULL,
  place integer NOT NULL CHECK(place BETWEEN 1 AND 6),
  PRIMARY KEY(match_id,player_id),
  FOREIGN KEY(match_id,player_id) REFERENCES match_participants ON DELETE CASCADE
);
CREATE VIEW player_statistics AS
  SELECT p.user_id, count(*)::integer AS played,
    count(*) FILTER (WHERE r.place=1)::integer AS won
  FROM match_participants p JOIN match_results r USING(match_id,player_id)
  WHERE p.user_id IS NOT NULL GROUP BY p.user_id;
CREATE TABLE chat_messages (
  id uuid PRIMARY KEY,
  room_code text NOT NULL,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  player_id text NOT NULL,
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 160),
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_room ON chat_messages(room_code,created_at);
CREATE TABLE invitations (
  id uuid PRIMARY KEY,
  sender uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  recipient uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  room_code text NOT NULL REFERENCES rooms ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  UNIQUE(sender,recipient,room_code)
);
CREATE TABLE reports (
  id uuid PRIMARY KEY,
  reporter uuid REFERENCES users ON DELETE SET NULL,
  target uuid REFERENCES users ON DELETE SET NULL,
  message_id uuid REFERENCES chat_messages ON DELETE SET NULL,
  reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 500),
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY,
  actor uuid REFERENCES users ON DELETE SET NULL,
  target uuid REFERENCES users ON DELETE SET NULL,
  action text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE admin_audit (
  id uuid PRIMARY KEY,
  actor uuid REFERENCES users ON DELETE SET NULL,
  action text NOT NULL,
  detail jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE guest_identities (id text PRIMARY KEY, snapshot jsonb NOT NULL);
CREATE TABLE rate_limits (key text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL);
