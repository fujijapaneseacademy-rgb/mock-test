import { D1DatabaseLike, KVNamespaceLike } from './security';

export type UserRole = 'student' | 'teacher' | 'admin';

export interface DbUser {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: UserRole;
  targetLevel: string;
  examDate: string | null;
  reminderOptIn: boolean;
  reminderTime: string;
  consentAt: string | null;
  unsubscribedAt: string | null;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  targetLevel: string;
  reminderOptIn: boolean;
  reminderTime: string;
  examDate: string | null;
  consentAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

export interface OptedInReminderCandidate {
  id: string;
  email: string;
  name: string;
  targetLevel: string;
  examDate: string | null;
  reminderTime: string;
  payloadJson: string | null;
}

interface RawUserRow {
  id?: string;
  google_sub?: string;
  email?: string;
  name?: string;
  avatar_url?: string;
  role?: string;
  target_level?: string;
  exam_date?: string | null;
  reminder_opt_in?: number;
  reminder_time?: string | null;
  consent_at?: string | null;
  unsubscribed_at?: string | null;
  created_at?: string;
}

const VALID_LEVELS = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);

function normalizeRole(raw: unknown): UserRole {
  if (raw === 'admin' || raw === 'teacher') return raw;
  return 'student';
}

function normalizeLevel(raw: unknown): string {
  if (typeof raw === 'string' && VALID_LEVELS.has(raw.toUpperCase())) {
    return raw.toUpperCase();
  }
  return 'N5';
}

function mapRawUser(row: RawUserRow): DbUser {
  return {
    id: row.id || row.google_sub || '',
    googleSub: row.google_sub || row.id || '',
    email: row.email || '',
    name: row.name || '',
    avatarUrl: row.avatar_url || '',
    role: normalizeRole(row.role),
    targetLevel: normalizeLevel(row.target_level),
    examDate: row.exam_date || null,
    reminderOptIn: Number(row.reminder_opt_in) === 1 && !row.unsubscribed_at,
    reminderTime: row.reminder_time || '09:00',
    consentAt: row.consent_at || null,
    unsubscribedAt: row.unsubscribed_at || null,
  };
}

export async function upsertGoogleUser(
  db: D1DatabaseLike | undefined,
  input: {
    googleSub: string;
    email: string;
    name: string;
    avatarUrl?: string;
    targetLevel?: string;
  }
): Promise<DbUser> {
  const nowIso = new Date().toISOString();
  const initialLevel = normalizeLevel(input.targetLevel);
  const fallbackUser: DbUser = {
    id: input.googleSub,
    googleSub: input.googleSub,
    email: input.email,
    name: input.name,
    avatarUrl: input.avatarUrl || '',
    role: 'student',
    targetLevel: initialLevel,
    examDate: null,
    reminderOptIn: false,
    reminderTime: '09:00',
    consentAt: null,
    unsubscribedAt: null,
  };

  if (!db) {
    return fallbackUser;
  }

  const existing = await db
    .prepare(
      `SELECT id, role, target_level, exam_date, reminder_opt_in, reminder_time, consent_at, unsubscribed_at
       FROM users WHERE google_sub = ? OR email = ? LIMIT 1`
    )
    .bind(input.googleSub, input.email)
    .first<RawUserRow>();

  const userId = existing?.id || input.googleSub;
  const role = normalizeRole(existing?.role);
  const targetLevel = existing?.target_level ? normalizeLevel(existing.target_level) : initialLevel;

  if (existing?.id) {
    await db
      .prepare(
        `UPDATE users
         SET google_sub = ?, email = ?, name = ?, avatar_url = ?, target_level = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        input.googleSub,
        input.email,
        input.name,
        input.avatarUrl || '',
        targetLevel,
        nowIso,
        userId
      )
      .run();

    return mapRawUser({
      ...existing,
      id: userId,
      google_sub: input.googleSub,
      email: input.email,
      name: input.name,
      avatar_url: input.avatarUrl || '',
      role,
      target_level: targetLevel,
    });
  } else {
    await db
      .prepare(
        `INSERT INTO users (id, google_sub, email, name, avatar_url, role, target_level, reminder_opt_in, reminder_time, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, '09:00', ?, ?)`
      )
      .bind(
        userId,
        input.googleSub,
        input.email,
        input.name,
        input.avatarUrl || '',
        role,
        targetLevel,
        nowIso,
        nowIso
      )
      .run();

    return {
      ...fallbackUser,
      id: userId,
      role,
      targetLevel,
    };
  }
}

export async function getUserById(
  db: D1DatabaseLike | undefined,
  userId: string
): Promise<DbUser | null> {
  if (!db || !userId) return null;
  const row = await db
    .prepare(
      `SELECT id, google_sub, email, name, avatar_url, role, target_level, exam_date, reminder_opt_in, reminder_time, consent_at, unsubscribed_at
       FROM users WHERE id = ? LIMIT 1`
    )
    .bind(userId)
    .first<RawUserRow>();
  if (!row || !row.id) return null;
  return mapRawUser(row);
}

export async function updateUserPreferences(
  db: D1DatabaseLike | undefined,
  userId: string,
  input: {
    targetLevel?: unknown;
    examDate?: unknown;
    reminderOptIn?: unknown;
    reminderTime?: unknown;
  }
): Promise<{
  ok: boolean;
  error?: string;
  preferences?: {
    targetLevel: string;
    examDate: string | null;
    reminderOptIn: boolean;
    reminderTime: string;
    consentAt: string | null;
    unsubscribedAt: string | null;
  };
}> {
  if (!db) {
    return { ok: false, error: 'Database not configured.' };
  }

  const existing = await getUserById(db, userId);
  if (!existing) {
    return { ok: false, error: 'User record not found.' };
  }

  let nextLevel = existing.targetLevel;
  if (input.targetLevel !== undefined) {
    if (typeof input.targetLevel !== 'string' || !VALID_LEVELS.has(input.targetLevel.toUpperCase())) {
      return { ok: false, error: 'Invalid targetLevel. Must be N5, N4, N3, N2, or N1.' };
    }
    nextLevel = input.targetLevel.toUpperCase();
  }

  let nextExamDate = existing.examDate;
  if (input.examDate !== undefined) {
    if (input.examDate === null || input.examDate === '') {
      nextExamDate = null;
    } else if (typeof input.examDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.examDate)) {
      nextExamDate = input.examDate;
    } else {
      return { ok: false, error: 'Invalid examDate format. Expected YYYY-MM-DD.' };
    }
  }

  let nextReminderTime = existing.reminderTime || '09:00';
  if (input.reminderTime !== undefined) {
    if (typeof input.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.reminderTime)) {
      nextReminderTime = input.reminderTime;
    } else {
      return { ok: false, error: 'Invalid reminderTime format. Expected HH:MM.' };
    }
  }

  const nowIso = new Date().toISOString();
  let nextOptIn = existing.reminderOptIn;
  let nextConsentAt = existing.consentAt;
  let nextUnsubscribedAt = existing.unsubscribedAt;

  if (input.reminderOptIn !== undefined) {
    if (typeof input.reminderOptIn !== 'boolean') {
      return { ok: false, error: 'Invalid reminderOptIn value. Expected boolean.' };
    }
    nextOptIn = input.reminderOptIn;
    if (nextOptIn) {
      nextConsentAt = existing.consentAt || nowIso;
      nextUnsubscribedAt = null;
    } else {
      nextUnsubscribedAt = nowIso;
    }
  }

  await db
    .prepare(
      `UPDATE users
       SET target_level = ?, exam_date = ?, reminder_opt_in = ?, reminder_time = ?, consent_at = ?, unsubscribed_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      nextLevel,
      nextExamDate,
      nextOptIn ? 1 : 0,
      nextReminderTime,
      nextConsentAt,
      nextUnsubscribedAt,
      nowIso,
      userId
    )
    .run();

  return {
    ok: true,
    preferences: {
      targetLevel: nextLevel,
      examDate: nextExamDate,
      reminderOptIn: nextOptIn,
      reminderTime: nextReminderTime,
      consentAt: nextConsentAt,
      unsubscribedAt: nextUnsubscribedAt,
    },
  };
}

export async function unsubscribeUserByIdAndEmail(
  db: D1DatabaseLike | undefined,
  userId: string,
  email: string
): Promise<boolean> {
  if (!db) return false;
  const nowIso = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE users
       SET reminder_opt_in = 0, unsubscribed_at = ?, updated_at = ?
       WHERE id = ? AND LOWER(email) = LOWER(?)`
    )
    .bind(nowIso, nowIso, userId, email)
    .run();
  return Boolean(res?.success);
}

export async function listAdminUsers(db: D1DatabaseLike | undefined): Promise<AdminUserRow[]> {
  if (!db) return [];
  const res = await db
    .prepare(
      `SELECT id, email, name, role, target_level, reminder_opt_in, reminder_time, exam_date, consent_at, unsubscribed_at, created_at
       FROM users
       ORDER BY created_at DESC
       LIMIT 200`
    )
    .bind()
    .all<RawUserRow>();

  return (res.results || []).map((row) => ({
    id: row.id || '',
    email: row.email || '',
    name: row.name || '',
    role: normalizeRole(row.role),
    targetLevel: normalizeLevel(row.target_level),
    reminderOptIn: Number(row.reminder_opt_in) === 1 && !row.unsubscribed_at,
    reminderTime: row.reminder_time || '09:00',
    examDate: row.exam_date || null,
    consentAt: row.consent_at || null,
    unsubscribedAt: row.unsubscribed_at || null,
    createdAt: row.created_at || '',
  }));
}

export async function listOptedInReminderCandidates(
  db: D1DatabaseLike | undefined
): Promise<OptedInReminderCandidate[]> {
  if (!db) return [];
  const res = await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.target_level, u.exam_date, u.reminder_time, p.payload_json
       FROM users u
       LEFT JOIN user_progress p ON p.user_id = u.id
       WHERE u.reminder_opt_in = 1
         AND u.unsubscribed_at IS NULL
         AND u.email IS NOT NULL
         AND u.email != ''`
    )
    .bind()
    .all<{
      id: string;
      email: string;
      name: string;
      target_level?: string;
      exam_date?: string | null;
      reminder_time?: string | null;
      payload_json?: string | null;
    }>();

  return (res.results || []).map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    targetLevel: normalizeLevel(row.target_level),
    examDate: row.exam_date || null,
    reminderTime: row.reminder_time || '09:00',
    payloadJson: row.payload_json || null,
  }));
}

export async function hasEmailBeenSentToday(
  db: D1DatabaseLike | undefined,
  userId: string,
  emailType: string,
  sentDate: string
): Promise<boolean> {
  if (!db) return false;
  const row = await db
    .prepare(
      `SELECT id FROM email_log
       WHERE user_id = ? AND email_type = ? AND sent_date = ? AND status = 'sent'
       LIMIT 1`
    )
    .bind(userId, emailType, sentDate)
    .first<{ id?: string }>();
  return Boolean(row?.id);
}

export async function recordEmailLog(
  db: D1DatabaseLike | undefined,
  entry: {
    userId: string;
    email: string;
    emailType: string;
    sentDate: string;
    status: string;
    providerId?: string;
    errorMessage?: string;
  }
): Promise<void> {
  if (!db) return;
  const id = `eml_${crypto.randomUUID()}`;
  await db
    .prepare(
      `INSERT INTO email_log (id, user_id, email, email_type, sent_date, status, provider_id, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, email_type, sent_date) DO UPDATE SET
         status = excluded.status,
         provider_id = excluded.provider_id,
         error_message = excluded.error_message`
    )
    .bind(
      id,
      entry.userId,
      entry.email,
      entry.emailType,
      entry.sentDate,
      entry.status,
      entry.providerId || null,
      entry.errorMessage || null
    )
    .run();
}

export async function loadUserProgress(
  db: D1DatabaseLike | undefined,
  kv: KVNamespaceLike | undefined,
  sessionUserId: string
): Promise<{ found: boolean; source?: 'd1' | 'kv'; data?: unknown }> {
  if (db) {
    const row = await db
      .prepare('SELECT payload_json FROM user_progress WHERE user_id = ? LIMIT 1')
      .bind(sessionUserId)
      .first<{ payload_json?: string }>();
    if (row?.payload_json) {
      return {
        found: true,
        source: 'd1',
        data: JSON.parse(row.payload_json),
      };
    }
  }

  if (kv) {
    const raw = await kv.get(`fuji_user_${sessionUserId}`);
    if (raw) {
      return {
        found: true,
        source: 'kv',
        data: JSON.parse(raw),
      };
    }
  }

  return { found: false };
}

export async function saveUserProgress(
  db: D1DatabaseLike | undefined,
  kv: KVNamespaceLike | undefined,
  sessionUserId: string,
  serializedPayload: string
): Promise<{ d1Synced: boolean; kvSynced: boolean }> {
  const nowIso = new Date().toISOString();
  let d1Synced = false;
  let kvSynced = false;

  if (db) {
    const res = await db
      .prepare(
        `INSERT INTO user_progress (user_id, payload_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .bind(sessionUserId, serializedPayload, nowIso)
      .run();
    d1Synced = Boolean(res?.success);
  }

  if (kv) {
    await kv.put(`fuji_user_${sessionUserId}`, serializedPayload);
    kvSynced = true;
  }

  return { d1Synced, kvSynced };
}
