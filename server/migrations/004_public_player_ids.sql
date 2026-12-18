CREATE SEQUENCE broplay_public_id_seq
  AS integer
  START WITH 10000000
  INCREMENT BY 1
  MINVALUE 10000000
  MAXVALUE 99999999
  NO CYCLE;

ALTER TABLE users ADD COLUMN public_id integer;
UPDATE users SET public_id=nextval('broplay_public_id_seq') WHERE public_id IS NULL;
ALTER TABLE users ALTER COLUMN public_id SET DEFAULT nextval('broplay_public_id_seq');
ALTER TABLE users ALTER COLUMN public_id SET NOT NULL;
ALTER SEQUENCE broplay_public_id_seq OWNED BY users.public_id;
ALTER TABLE users ADD CONSTRAINT users_public_id_unique UNIQUE (public_id);
ALTER TABLE users ADD CONSTRAINT users_public_id_range CHECK (public_id BETWEEN 10000000 AND 99999999);
