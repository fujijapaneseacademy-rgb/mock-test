import { D1DatabaseLike, KVNamespaceLike } from './security';

export type UserRole = 'student' | 'teacher' | 'admin';

export interface DbUser {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: UserRole;
}

function normalizeRole(raw: unknown): UserRole {
  if (raw === 'admin' || raw === 'teacher') return raw;
  return 'student';
}

export async function upsertGoogleUser(
  db: D1DatabaseLike | undefined,
  input: {
    googleSub: string;
    email: string;
    name: string;
    avatarUrl?: string;
  }
): Promise<DbUser> {
  const nowIso = new Date().toISOString();
  const fallbackUser: DbUser = {
    id: input.googleSub,
    googleSub: input.googleSub,
    email: input.email,
    name: input.name,
    avatarUrl: input.avatarUrl || '',
    role: 'student',
  };

  if (!db) {
    return fallbackUser;
  }

  const existing = await db
    .prepare('SELECT id, role FROM users WHERE google_sub = ? OR email = ? LIMIT 1')
    .bind(input.googleSub, input.email)
    .first<{ id?: string; role?: string }>();

  const userId = existing?.id || input.googleSub;
  const role = normalizeRole(existing?.role);

  if (existing?.id) {
    await db
      .prepare(
        `UPDATE users
         SET google_sub = ?, email = ?, name = ?, avatar_url = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        input.googleSub,
        input.email,
        input.name,
        input.avatarUrl || '',
        nowIso,
        userId
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO users (id, google_sub, email, name, avatar_url, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        userId,
        input.googleSub,
        input.email,
        input.name,
        input.avatarUrl || '',
        role,
        nowIso,
        nowIso
      )
      .run();
  }

  return {
    id: userId,
    googleSub: input.googleSub,
    email: input.email,
    name: input.name,
    avatarUrl: input.avatarUrl || '',
    role,
  };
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
