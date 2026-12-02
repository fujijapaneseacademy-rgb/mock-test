-- ============================================================================
-- Migration 0004: Email Reminders, Exam Preferences & Email Delivery Log
-- ============================================================================

ALTER TABLE users ADD COLUMN exam_date TEXT;
ALTER TABLE users ADD COLUMN reminder_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (reminder_opt_in IN (0, 1));
ALTER TABLE users ADD COLUMN reminder_time TEXT DEFAULT '09:00';
ALTER TABLE users ADD COLUMN consent_at TEXT;
ALTER TABLE users ADD COLUMN unsubscribed_at TEXT;

CREATE INDEX IF NOT EXISTS idx_users_reminder_opt_in
  ON users(reminder_opt_in, unsubscribed_at);

CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  email_type TEXT NOT NULL,
  sent_date TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_id TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, email_type, sent_date)
);

CREATE INDEX IF NOT EXISTS idx_email_log_user_date
  ON email_log(user_id, sent_date);
