import 'dotenv/config';

export interface CloudflareKvConfig {
  accountId: string;
  namespaceId: string;
  apiToken: string;
}

export interface CloudflareD1Config {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export interface D1Statement {
  sql: string;
  params?: unknown[];
}

export interface D1StatementResult {
  results?: Array<Record<string, any>>;
  success: boolean;
  meta?: Record<string, any>;
}

export interface D1QueryResponse {
  success: boolean;
  result?: D1StatementResult[];
  errors?: Array<{ code?: number; message?: string }>;
}

const MAX_STATEMENTS_PER_BATCH = 20;
const MAX_BATCH_BYTES = 75_000;

export function getCloudflareKvConfig(): CloudflareKvConfig | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const namespaceId = process.env.CLOUDFLARE_KV_NAMESPACE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !namespaceId || !apiToken) return null;
  return { accountId, namespaceId, apiToken };
}

export function getCloudflareD1Config(): CloudflareD1Config | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !databaseId || !apiToken) return null;
  return { accountId, databaseId, apiToken };
}

export function isCloudflareD1Configured(): boolean {
  return Boolean(getCloudflareD1Config());
}

export function isCloudflareKvConfigured(): boolean {
  return Boolean(getCloudflareKvConfig());
}

function sanitizeParams(params: unknown[] = []): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

async function postD1Query(
  d1: CloudflareD1Config,
  payload: { sql: string; params: unknown[] } | { batch: Array<{ sql: string; params: unknown[] }> }
): Promise<D1QueryResponse> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${d1.accountId}/d1/database/${d1.databaseId}/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${d1.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  const rawText = await res.text();
  let parsed: D1QueryResponse | null = null;
  try {
    parsed = JSON.parse(rawText) as D1QueryResponse;
  } catch {
    parsed = null;
  }

  if (!res.ok || (parsed && parsed.success === false)) {
    const errDetail =
      parsed?.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      rawText.slice(0, 300) ||
      `HTTP ${res.status}`;
    throw new Error(`Cloudflare D1 query failed (${res.status}): ${errDetail}`);
  }

  if (!parsed) {
    throw new Error(`Cloudflare D1 returned invalid JSON (${res.status})`);
  }

  return parsed;
}

export async function queryCloudflareD1(sql: string, params: unknown[] = []): Promise<D1QueryResponse | null> {
  const d1 = getCloudflareD1Config();
  if (!d1) return null;
  return postD1Query(d1, { sql, params: sanitizeParams(params) });
}

export async function batchCloudflareD1(statements: D1Statement[]): Promise<D1StatementResult[]> {
  const d1 = getCloudflareD1Config();
  if (!d1 || statements.length === 0) return [];

  const allResults: D1StatementResult[] = [];
  let chunk: Array<{ sql: string; params: unknown[] }> = [];
  let chunkBytes = 16;

  const flushChunk = async () => {
    if (chunk.length === 0) return;
    if (chunk.length === 1) {
      const res = await postD1Query(d1, chunk[0]);
      if (res.result) allResults.push(...res.result);
    } else {
      const res = await postD1Query(d1, { batch: chunk });
      if (res.result) allResults.push(...res.result);
    }
    chunk = [];
    chunkBytes = 16;
  };

  for (const stmt of statements) {
    const clean = { sql: stmt.sql, params: sanitizeParams(stmt.params || []) };
    const stmtBytes = Buffer.byteLength(JSON.stringify(clean), 'utf8') + 2;

    if (
      chunk.length >= MAX_STATEMENTS_PER_BATCH ||
      (chunk.length > 0 && chunkBytes + stmtBytes > MAX_BATCH_BYTES)
    ) {
      await flushChunk();
    }

    chunk.push(clean);
    chunkBytes += stmtBytes;
  }

  await flushChunk();
  return allResults;
}

export async function kvGetText(key: string): Promise<string | null> {
  const kv = getCloudflareKvConfig();
  if (!kv) return null;

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
    {
      headers: {
        Authorization: `Bearer ${kv.apiToken}`,
      },
    }
  );

  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudflare KV GET failed (${res.status}): ${text.slice(0, 200)}`);
  }

  return res.text();
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const raw = await kvGetText(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[CloudflareKV] Failed to parse JSON for key ${key}:`, err);
    return null;
  }
}

export async function kvPutJson(key: string, value: unknown): Promise<boolean> {
  const kv = getCloudflareKvConfig();
  if (!kv) return false;

  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${kv.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: serialized,
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudflare KV PUT failed (${res.status}): ${text.slice(0, 200)}`);
  }

  return true;
}
