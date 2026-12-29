-- Stores server-wide runtime state (cloneBots, serverConfig, etc.) in MySQL mode alongside game_state_meta.
ALTER TABLE game_state_meta ADD COLUMN meta_json JSON NULL;
