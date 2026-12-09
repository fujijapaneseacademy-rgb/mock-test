import { requireAuth } from './auth';
import { D1DatabaseLike, Env, jsonResponse, readJsonBodyWithLimit } from './security';

export type PlanId = 'monthly' | 'annual' | 'lifetime';
export type CurrencyCode = 'INR' | 'AED' | 'USD' | 'EUR' | 'GBP';

export const AUTHORITATIVE_PLAN_PRICES: Record<CurrencyCode, Record<PlanId, number>> = {
  INR: { monthly: 499, annual: 2999, lifetime: 7999 },
  AED: { monthly: 39, annual: 179, lifetime: 449 },
  USD: { monthly: 10, annual: 49, lifetime: 129 },
  EUR: { monthly: 9, annual: 45, lifetime: 119 },
  GBP: { monthly: 8, annual: 39, lifetime: 99 },
};

function isPlanId(val: unknown): val is PlanId {
  return val === 'monthly' || val === 'annual' || val === 'lifetime';
}

function isCurrencyCode(val: unknown): val is CurrencyCode {
  return val === 'INR' || val === 'AED' || val === 'USD' || val === 'EUR' || val === 'GBP';
}

function getCashfreeConfig(env: Env): {
  appId: string;
  secretKey: string;
  mode: 'production' | 'sandbox';
  baseUrl: string;
} | null {
  const appId = (env.CASHFREE_APP_ID || env.VITE_CASHFREE_APP_ID)?.trim();
  const secretKey = env.CASHFREE_SECRET_KEY?.trim();
  if (!appId || !secretKey) return null;
  const mode = env.CASHFREE_ENV?.trim() === 'production' ? 'production' : 'sandbox';
  const baseUrl =
    mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
  return { appId, secretKey, mode, baseUrl };
}

function computeSubscriptionExpiry(planId: PlanId, startsAtMs: number): string | null {
  if (planId === 'lifetime') return null;
  const days = planId === 'monthly' ? 30 : 365;
  return new Date(startsAtMs + days * 24 * 60 * 60 * 1000).toISOString();
}

function mapCashfreeStatusToOrderStatus(
  cfStatus: string | undefined
): 'CREATED' | 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUNDED' {
  switch ((cfStatus || '').toUpperCase()) {
    case 'PAID':
      return 'PAID';
    case 'ACTIVE':
    case 'PENDING':
      return 'PENDING';
    case 'EXPIRED':
    case 'CANCELLED':
    case 'TERMINATED':
      return 'CANCELLED';
    case 'FAILED':
      return 'FAILED';
    case 'REFUNDED':
      return 'REFUNDED';
    default:
      return 'PENDING';
  }
}

async function logPaymentAudit(
  db: D1DatabaseLike | undefined,
  params: {
    actorUserId: string | null;
    actorRole: string;
    action: string;
    targetId: string;
    metadata: Record<string, unknown>;
  }
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, ?, ?, ?, 'payment_order', ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        params.actorUserId,
        params.actorRole,
        params.action,
        params.targetId,
        JSON.stringify(params.metadata),
        new Date().toISOString()
      )
      .run();
  } catch {
    // Non-fatal audit log failure
  }
}

async function activateSubscriptionIdempotent(
  db: D1DatabaseLike | undefined,
  params: {
    userId: string;
    planId: PlanId;
    orderId: string;
  }
): Promise<{ expiresAt: string | null }> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = computeSubscriptionExpiry(params.planId, nowMs);

  if (!db) {
    return { expiresAt };
  }

  const existing = await db
    .prepare('SELECT id, expires_at FROM subscriptions WHERE order_id = ? LIMIT 1')
    .bind(params.orderId)
    .first<{ id?: string; expires_at?: string | null }>();

  if (existing?.id) {
    return { expiresAt: existing.expires_at ?? expiresAt };
  }

  await db
    .prepare(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, order_id, starts_at, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      params.userId,
      params.planId,
      params.orderId,
      nowIso,
      expiresAt,
      nowIso,
      nowIso
    )
    .run();

  return { expiresAt };
}

export async function handleCashfreeCreateOrder(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const cf = getCashfreeConfig(env);
  if (!cf) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        error: 'Payment gateway is not configured on the server (missing Cashfree credentials).',
      },
      503
    );
  }

  const parsedBody = await readJsonBodyWithLimit<{
    planId?: unknown;
    currency?: unknown;
    customerPhone?: unknown;
  }>(request);
  if (!parsedBody.ok) {
    return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
  }

  const { planId, currency = 'INR', customerPhone } = parsedBody.data;
  if (!isPlanId(planId)) {
    return jsonResponse(
      request,
      env,
      { success: false, error: 'Invalid planId. Must be monthly, annual, or lifetime.' },
      400
    );
  }
  if (!isCurrencyCode(currency)) {
    return jsonResponse(
      request,
      env,
      { success: false, error: 'Invalid currency. Supported: INR, AED, USD, EUR, GBP.' },
      400
    );
  }

  const authoritativeAmount = AUTHORITATIVE_PLAN_PRICES[currency][planId];
  const orderId = `FUJI_${Date.now()}_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const phone =
    typeof customerPhone === 'string' && /^\d{8,15}$/.test(customerPhone.trim())
      ? customerPhone.trim()
      : '9876543210';

  const origin = new URL(request.url).origin;
  const appBaseUrl = (env.APP_URL?.trim() || origin).replace(/\/+$/, '');

  try {
    const cfRes = await fetch(`${cf.baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': cf.appId,
        'x-client-secret': cf.secretKey,
        'x-api-version': '2023-08-01',
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: authoritativeAmount,
        order_currency: currency,
        customer_details: {
          customer_id: auth.session.userId,
          customer_email: auth.session.email,
          customer_name: auth.session.name,
          customer_phone: phone,
        },
        order_meta: {
          return_url: `${appBaseUrl}/?order_id={order_id}`,
          notify_url: `${appBaseUrl}/api/cashfree/webhook`,
        },
        order_note: `Fuji Japanese Academy - ${planId}`,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const cfData = (await cfRes.json()) as Record<string, unknown>;
    if (!cfRes.ok) {
      return jsonResponse(
        request,
        env,
        {
          success: false,
          error: (cfData.message as string) || 'Cashfree order creation failed.',
        },
        cfRes.status >= 400 && cfRes.status < 600 ? cfRes.status : 502
      );
    }

    const resolvedOrderId = (cfData.order_id as string) || orderId;
    const cashfreeOrderId = cfData.cf_order_id ? String(cfData.cf_order_id) : resolvedOrderId;
    const paymentSessionId =
      typeof cfData.payment_session_id === 'string' ? cfData.payment_session_id : null;
    const nowIso = new Date().toISOString();

    if (env.DB) {
      await env.DB.prepare(
        `INSERT INTO payment_orders (
           id, order_id, user_id, plan_id, amount, currency, status,
           cashfree_order_id, payment_session_id, raw_response_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'CREATED', ?, ?, ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          resolvedOrderId,
          auth.session.userId,
          planId,
          authoritativeAmount,
          currency,
          cashfreeOrderId,
          paymentSessionId,
          JSON.stringify(cfData),
          nowIso,
          nowIso
        )
        .run();
    }

    await logPaymentAudit(env.DB, {
      actorUserId: auth.session.userId,
      actorRole: auth.session.role,
      action: 'PAYMENT_ORDER_CREATED',
      targetId: resolvedOrderId,
      metadata: { planId, currency, amount: authoritativeAmount, mode: cf.mode },
    });

    return jsonResponse(request, env, {
      success: true,
      orderId: resolvedOrderId,
      paymentSessionId,
      orderAmount: authoritativeAmount,
      currency,
      planId,
      status: 'CREATED',
      sandboxMode: cf.mode !== 'production',
      gatewayProvider: 'Cashfree Payments',
    });
  } catch {
    return jsonResponse(
      request,
      env,
      { success: false, error: 'Failed to reach Cashfree API.' },
      502
    );
  }
}

export async function handleCashfreeVerify(request: Request, env: Env): Promise<Response> {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth.response;

  const cf = getCashfreeConfig(env);
  if (!cf) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        verified: false,
        error: 'Payment gateway is not configured on the server (missing Cashfree credentials).',
      },
      503
    );
  }

  const parsedBody = await readJsonBodyWithLimit<{ orderId?: unknown }>(request);
  if (!parsedBody.ok) {
    return jsonResponse(
      request,
      env,
      { success: false, verified: false, error: parsedBody.error },
      parsedBody.status
    );
  }

  const orderId = typeof parsedBody.data.orderId === 'string' ? parsedBody.data.orderId.trim() : '';
  if (!orderId) {
    return jsonResponse(
      request,
      env,
      { success: false, verified: false, error: 'orderId is required.' },
      400
    );
  }

  let dbOrder: {
    order_id?: string;
    user_id?: string;
    plan_id?: string;
    status?: string;
  } | null = null;

  if (env.DB) {
    dbOrder = await env.DB.prepare(
      'SELECT order_id, user_id, plan_id, status FROM payment_orders WHERE order_id = ? LIMIT 1'
    )
      .bind(orderId)
      .first();

    if (!dbOrder) {
      return jsonResponse(
        request,
        env,
        { success: false, verified: false, orderId, error: 'Payment order not found.' },
        404
      );
    }

    if (dbOrder.user_id !== auth.session.userId) {
      return jsonResponse(
        request,
        env,
        { success: false, verified: false, error: 'Forbidden: order belongs to another user.' },
        403
      );
    }

    if (dbOrder?.status === 'PAID') {
      const planId: PlanId = isPlanId(dbOrder.plan_id) ? dbOrder.plan_id : 'annual';
      const sub = await activateSubscriptionIdempotent(env.DB, {
        userId: auth.session.userId,
        planId,
        orderId,
      });
      return jsonResponse(request, env, {
        success: true,
        orderId,
        verified: true,
        alreadyVerified: true,
        status: 'PAID',
        subscriptionExpiresAt: sub.expiresAt,
        message: 'Subscription already verified and active.',
      });
    }
  }

  try {
    const cfRes = await fetch(`${cf.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: {
        'x-client-id': cf.appId,
        'x-client-secret': cf.secretKey,
        'x-api-version': '2023-08-01',
      },
      signal: AbortSignal.timeout(15_000),
    });

    const cfData = (await cfRes.json()) as {
      order_status?: string;
      order_amount?: number;
      order_currency?: string;
      message?: string;
    };

    if (!cfRes.ok) {
      return jsonResponse(
        request,
        env,
        {
          success: false,
          verified: false,
          orderId,
          error: cfData.message || 'Cashfree order lookup failed.',
        },
        cfRes.status >= 400 && cfRes.status < 600 ? cfRes.status : 502
      );
    }

    const cfStatus = (cfData.order_status || 'PENDING').toUpperCase();
    const isPaid = cfStatus === 'PAID';
    const mappedStatus = mapCashfreeStatusToOrderStatus(cfStatus);
    const nowIso = new Date().toISOString();

    if (env.DB) {
      await env.DB.prepare(
        `UPDATE payment_orders
         SET status = ?,
             verified_at = CASE WHEN ? = 'PAID' THEN ? ELSE verified_at END,
             raw_response_json = ?,
             updated_at = ?
         WHERE order_id = ?`
      )
        .bind(mappedStatus, mappedStatus, nowIso, JSON.stringify(cfData), nowIso, orderId)
        .run();
    }

    let subscriptionExpiresAt: string | null = null;
    if (isPaid) {
      const planId: PlanId = isPlanId(dbOrder?.plan_id) ? dbOrder.plan_id : 'annual';
      const sub = await activateSubscriptionIdempotent(env.DB, {
        userId: auth.session.userId,
        planId,
        orderId,
      });
      subscriptionExpiresAt = sub.expiresAt;

      await logPaymentAudit(env.DB, {
        actorUserId: auth.session.userId,
        actorRole: auth.session.role,
        action: 'PAYMENT_VERIFIED',
        targetId: orderId,
        metadata: {
          planId,
          orderStatus: cfStatus,
          orderAmount: cfData.order_amount,
          orderCurrency: cfData.order_currency,
        },
      });
    }

    return jsonResponse(request, env, {
      success: isPaid,
      orderId,
      verified: isPaid,
      status: cfStatus,
      subscriptionExpiresAt,
      message: isPaid
        ? 'Subscription successfully verified and activated via Cashfree.'
        : `Payment status is ${cfStatus}. Subscription will activate once Cashfree confirms payment.`,
    });
  } catch {
    return jsonResponse(
      request,
      env,
      { success: false, verified: false, error: 'Cashfree verification failed.' },
      502
    );
  }
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyCashfreeWebhookSignature(
  secretKey: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string
): Promise<boolean> {
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secretKey),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64ToBytes(signatureHeader.trim());
    return await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(`${timestamp}${rawBody}`));
  } catch {
    return false;
  }
}

export async function handleCashfreeWebhook(request: Request, env: Env): Promise<Response> {
  const webhookSecret = env.CASHFREE_SECRET_KEY?.trim();
  if (!webhookSecret) {
    return jsonResponse(
      request,
      env,
      { received: false, error: 'Cashfree webhook secret is not configured.' },
      503
    );
  }

  const signature = request.headers.get('x-webhook-signature') || '';
  const timestamp = request.headers.get('x-webhook-timestamp') || '';
  if (!signature || !timestamp) {
    return jsonResponse(
      request,
      env,
      { received: false, error: 'Missing Cashfree webhook signature headers.' },
      400
    );
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 1_048_576) {
    return jsonResponse(request, env, { received: false, error: 'Payload too large.' }, 413);
  }

  const signatureValid = await verifyCashfreeWebhookSignature(
    webhookSecret,
    timestamp,
    rawBody,
    signature
  );

  const nowIso = new Date().toISOString();

  if (!signatureValid) {
    if (env.DB) {
      try {
        await env.DB.prepare(
          `INSERT INTO payment_webhook_events (id, event_id, order_id, event_type, signature_valid, payload_json, processed_at)
           VALUES (?, ?, NULL, 'INVALID_SIGNATURE', 0, ?, ?)`
        )
          .bind(crypto.randomUUID(), `invalid:${crypto.randomUUID()}`, rawBody, nowIso)
          .run();
      } catch {
        // ignore
      }
    }
    return jsonResponse(
      request,
      env,
      { received: false, error: 'Invalid webhook signature.' },
      401
    );
  }

  let payload: Record<string, any> = {};
  try {
    payload = JSON.parse(rawBody || '{}');
  } catch {
    return jsonResponse(request, env, { received: false, error: 'Invalid JSON payload.' }, 400);
  }

  const eventType = String(payload?.type || 'UNKNOWN');
  const orderId =
    typeof payload?.data?.order?.order_id === 'string' ? payload.data.order.order_id : null;
  const cfPaymentId = payload?.data?.payment?.cf_payment_id
    ? String(payload.data.payment.cf_payment_id)
    : null;
  const eventId = cfPaymentId ? `${eventType}:${cfPaymentId}` : `${eventType}:${orderId || 'none'}:${timestamp}`;

  if (env.DB) {
    const existingEvent = await env.DB.prepare(
      'SELECT id FROM payment_webhook_events WHERE event_id = ? LIMIT 1'
    )
      .bind(eventId)
      .first<{ id?: string }>();

    if (existingEvent?.id) {
      return jsonResponse(request, env, { received: true, duplicate: true });
    }

    await env.DB.prepare(
      `INSERT INTO payment_webhook_events (id, event_id, order_id, event_type, signature_valid, payload_json, processed_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    )
      .bind(crypto.randomUUID(), eventId, orderId, eventType, rawBody, nowIso)
      .run();
  }

  if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' && orderId && env.DB) {
    const dbOrder = await env.DB.prepare(
      'SELECT user_id, plan_id, status FROM payment_orders WHERE order_id = ? LIMIT 1'
    )
      .bind(orderId)
      .first<{ user_id?: string; plan_id?: string; status?: string }>();

    await env.DB.prepare(
      `UPDATE payment_orders
       SET status = 'PAID', verified_at = COALESCE(verified_at, ?), updated_at = ?
       WHERE order_id = ?`
    )
      .bind(nowIso, nowIso, orderId)
      .run();

    if (dbOrder?.user_id) {
      const planId: PlanId = isPlanId(dbOrder.plan_id) ? dbOrder.plan_id : 'annual';
      await activateSubscriptionIdempotent(env.DB, {
        userId: dbOrder.user_id,
        planId,
        orderId,
      });

      await logPaymentAudit(env.DB, {
        actorUserId: dbOrder.user_id,
        actorRole: 'system',
        action: 'PAYMENT_WEBHOOK_ACTIVATED',
        targetId: orderId,
        metadata: { eventType, eventId, planId },
      });
    }
  } else if (
    (eventType === 'PAYMENT_FAILED_WEBHOOK' || eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') &&
    orderId &&
    env.DB
  ) {
    const nextStatus = eventType === 'PAYMENT_FAILED_WEBHOOK' ? 'FAILED' : 'CANCELLED';
    await env.DB.prepare(
      `UPDATE payment_orders
       SET status = CASE WHEN status = 'PAID' THEN 'PAID' ELSE ? END, updated_at = ?
       WHERE order_id = ?`
    )
      .bind(nextStatus, nowIso, orderId)
      .run();
  }

  return jsonResponse(request, env, { received: true });
}
