import { Env } from './security';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl?: string;
  from?: string;
}

export interface EmailSendResult {
  sent: boolean;
  provider?: 'resend' | 'cloudflare';
  providerId?: string;
  reason?: string;
  error?: string;
}

interface UnsubscribeTokenPayload {
  userId: string;
  email: string;
  purpose: 'unsubscribe';
  iat: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(env: Env): Promise<CryptoKey | null> {
  const secret = env.SESSION_SECRET?.trim();
  if (!secret) return null;
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signUnsubscribeToken(
  userId: string,
  email: string,
  env: Env
): Promise<string | null> {
  const key = await getHmacKey(env);
  if (!key) return null;

  const payload: UnsubscribeTokenPayload = {
    userId,
    email: email.trim().toLowerCase(),
    purpose: 'unsubscribe',
    iat: Math.floor(Date.now() / 1000),
  };

  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyUnsubscribeToken(
  token: string,
  env: Env
): Promise<{ userId: string; email: string } | null> {
  const key = await getHmacKey(env);
  if (!key || !token) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(payloadB64);
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<UnsubscribeTokenPayload>;
    if (
      parsed.purpose !== 'unsubscribe' ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId ||
      typeof parsed.email !== 'string' ||
      !parsed.email
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      email: parsed.email,
    };
  } catch {
    return null;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail(env: Env, payload: EmailPayload): Promise<EmailSendResult> {
  const to = payload.to?.trim();
  if (!to || !payload.subject?.trim()) {
    return { sent: false, reason: 'Missing recipient or subject' };
  }

  const from =
    payload.from?.trim() ||
    env.EMAIL_FROM?.trim() ||
    'Fuji Japanese Academy <onboarding@resend.dev>';

  const headers: Record<string, string> = {};
  if (payload.unsubscribeUrl) {
    headers['List-Unsubscribe'] = `<${payload.unsubscribeUrl}>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          ...(Object.keys(headers).length > 0 ? { headers } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });

      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };

      if (!res.ok) {
        return {
          sent: false,
          provider: 'resend',
          reason: 'Resend API request failed',
          error: data.message || data.error?.message || `HTTP ${res.status}`,
        };
      }

      return {
        sent: true,
        provider: 'resend',
        providerId: data.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'resend',
        reason: 'Resend network error',
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }

  if (env.EMAIL_SEND && typeof env.EMAIL_SEND.send === 'function') {
    try {
      await env.EMAIL_SEND.send({
        from,
        to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        headers,
      });
      return {
        sent: true,
        provider: 'cloudflare',
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'cloudflare',
        reason: 'Cloudflare Email Sending failed',
        error: err instanceof Error ? err.message : 'Unknown error',
      };
    }
  }

  return {
    sent: false,
    reason: 'Email provider not configured',
  };
}

export function extractDueCardsCount(payloadJson: string | null | undefined, targetLevel: string): number {
  if (!payloadJson) return 0;
  try {
    const parsed = JSON.parse(payloadJson) as {
      cards?: Array<{ level?: string; dueDate?: string; state?: string }>;
    };
    if (!Array.isArray(parsed.cards)) return 0;
    const now = Date.now();
    return parsed.cards.filter((c) => {
      if (targetLevel && c.level && c.level !== targetLevel) return false;
      if (c.state === 'new') return true;
      if (!c.dueDate) return false;
      const dueMs = Date.parse(c.dueDate);
      return Number.isFinite(dueMs) && dueMs <= now;
    }).length;
  } catch {
    return 0;
  }
}

export function getExamCountdownDays(examDate: string | null | undefined, todayIsoDate: string): number | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const examMs = Date.parse(`${examDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIsoDate}T00:00:00Z`);
  if (!Number.isFinite(examMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((examMs - todayMs) / (1000 * 60 * 60 * 24));
}

export function buildStudyReminderEmail(params: {
  name: string;
  targetLevel: string;
  dueCardsCount: number;
  examDate?: string | null;
  daysUntilExam: number | null;
  appUrl: string;
  unsubscribeUrl?: string;
}): { subject: string; html: string; text: string; emailType: string } {
  const safeName = escapeHtml(params.name || 'Learner');
  const safeLevel = escapeHtml(params.targetLevel || 'N5');
  const isMilestone =
    params.daysUntilExam !== null && [14, 7, 3, 1].includes(params.daysUntilExam);

  const emailType = isMilestone
    ? `exam_countdown_${params.daysUntilExam}d`
    : 'daily_study_reminder';

  const subject = isMilestone
    ? `JLPT ${params.targetLevel} in ${params.daysUntilExam} day${params.daysUntilExam === 1 ? '' : 's'} — ${params.dueCardsCount} SRS cards due`
    : `Fuji Academy: ${params.dueCardsCount > 0 ? `${params.dueCardsCount} ${params.targetLevel} cards due` : `Your daily JLPT ${params.targetLevel} study reminder`}`;

  const countdownLine =
    params.daysUntilExam !== null && params.daysUntilExam >= 0
      ? `Your target JLPT ${params.targetLevel} exam (${params.examDate}) is in ${params.daysUntilExam} day${params.daysUntilExam === 1 ? '' : 's'}.`
      : `Stay consistent on your JLPT ${params.targetLevel} study track.`;

  const unsubBlockHtml = params.unsubscribeUrl
    ? `<p style="margin-top:24px;font-size:12px;color:#78716c;">Don't want these reminders? <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#4338ca;">One-click unsubscribe</a>.</p>`
    : '';

  const unsubBlockText = params.unsubscribeUrl
    ? `\n\nUnsubscribe: ${params.unsubscribeUrl}`
    : '';

  const html = `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#faf9f6;color:#1c1917;">
    <div style="background:#ffffff;border:1px solid #e7e5e4;border-radius:16px;padding:24px;">
      <p style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#4338ca;font-weight:700;margin:0 0 8px;">Fuji Japanese Academy</p>
      <h1 style="font-size:20px;margin:0 0 12px;color:#1c1917;">Konnichiwa, ${safeName}!</h1>
      <p style="font-size:14px;line-height:1.6;color:#44403c;margin:0 0 12px;">
        ${escapeHtml(countdownLine)}
      </p>
      <div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:14px 16px;margin:16px 0;">
        <div style="font-size:12px;color:#3730a3;font-weight:600;">JLPT ${safeLevel} Review Queue</div>
        <div style="font-size:22px;font-weight:800;color:#1e1b4b;margin-top:4px;">${params.dueCardsCount} cards due today</div>
      </div>
      <a href="${escapeHtml(params.appUrl)}" style="display:inline-block;background:#312e81;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px;">
        Open Study Dashboard
      </a>
      ${unsubBlockHtml}
    </div>
  </div>`.trim();

  const text = [
    `Fuji Japanese Academy — Study Reminder`,
    ``,
    `Konnichiwa, ${params.name || 'Learner'}!`,
    countdownLine,
    `JLPT ${params.targetLevel} Review Queue: ${params.dueCardsCount} cards due today.`,
    ``,
    `Open your dashboard: ${params.appUrl}`,
    unsubBlockText,
  ].join('\n');

  return { subject, html, text, emailType };
}
