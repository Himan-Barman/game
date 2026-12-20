ALTER TABLE chat_messages ADD COLUMN recipients text[];
CREATE INDEX chat_messages_recipients ON chat_messages USING gin(recipients);
