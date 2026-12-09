PRAGMA foreign_keys = OFF;

ALTER TABLE users ADD COLUMN id TEXT;
UPDATE users SET id = google_sub WHERE id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_id_unique ON users(id);

ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student';
ALTER TABLE users ADD COLUMN target_level TEXT DEFAULT 'N5';
ALTER TABLE users ADD COLUMN created_at TEXT;
UPDATE users SET created_at = COALESCE(updated_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE created_at IS NULL;

ALTER TABLE user_progress ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
