CREATE TABLE private_room_codes (
  code char(6) PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
