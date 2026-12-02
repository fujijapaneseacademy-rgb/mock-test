import { Env } from '../../../functions/_lib/security';
import {
  hasEmailBeenSentToday,
  listOptedInReminderCandidates,
  recordEmailLog,
} from '../../../functions/_lib/db';
import {
  buildStudyReminderEmail,
  extractDueCardsCount,
  getExamCountdownDays,
  sendEmail,
  signUnsubscribeToken,
} from '../../../functions/_lib/email';

export interface ScheduledEventLike {
  cron: string;
  scheduledTime: number;
}

export interface ExecutionContextLike {
  waitUntil: (promise: Promise<unknown>) => void;
}

export async function runReminderCron(env: Env, referenceDate?: Date): Promise<{
  sentDate: string;
  totalEligible: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
}> {
  const now = referenceDate || new Date();
  const sentDate = now.toISOString().slice(0, 10);

  if (!env.DB) {
    return {
      sentDate,
      totalEligible: 0,
      sentCount: 0,
      skippedCount: 0,
      failedCount: 0,
    };
  }

  const candidates = await listOptedInReminderCandidates(env.DB);
  const appUrl = env.APP_URL?.trim() || 'https://fujijapaneseacademy.pages.dev';

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const user of candidates) {
    const dueCardsCount = extractDueCardsCount(user.payloadJson, user.targetLevel);
    const daysUntilExam = getExamCountdownDays(user.examDate, sentDate);
    const isExamMilestone = daysUntilExam !== null && [14, 7, 3, 1].includes(daysUntilExam);

    // Send if user has due SRS cards OR is on an exam countdown milestone (14/7/3/1 days)
    if (dueCardsCount === 0 && !isExamMilestone) {
      skippedCount += 1;
      continue;
    }

    const token = await signUnsubscribeToken(user.id, user.email, env);
    const unsubscribeUrl = token
      ? `${appUrl.replace(/\/+$/, '')}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`
      : undefined;

    const emailContent = buildStudyReminderEmail({
      name: user.name,
      targetLevel: user.targetLevel,
      dueCardsCount,
      examDate: user.examDate,
      daysUntilExam,
      appUrl,
      unsubscribeUrl,
    });

    const alreadySent = await hasEmailBeenSentToday(
      env.DB,
      user.id,
      emailContent.emailType,
      sentDate
    );
    if (alreadySent) {
      skippedCount += 1;
      continue;
    }

    const sendRes = await sendEmail(env, {
      to: user.email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      unsubscribeUrl,
    });

    if (sendRes.sent) {
      sentCount += 1;
      await recordEmailLog(env.DB, {
        userId: user.id,
        email: user.email,
        emailType: emailContent.emailType,
        sentDate,
        status: 'sent',
        providerId: sendRes.providerId,
      });
    } else {
      const logStatus =
        sendRes.reason === 'Email provider not configured' ? 'skipped_unconfigured' : 'failed';
      if (logStatus === 'skipped_unconfigured') {
        skippedCount += 1;
      } else {
        failedCount += 1;
      }
      await recordEmailLog(env.DB, {
        userId: user.id,
        email: user.email,
        emailType: emailContent.emailType,
        sentDate,
        status: logStatus,
        errorMessage: sendRes.error || sendRes.reason,
      });
    }
  }

  return {
    sentDate,
    totalEligible: candidates.length,
    sentCount,
    skippedCount,
    failedCount,
  };
}

export default {
  async scheduled(_event: ScheduledEventLike, env: Env, ctx: ExecutionContextLike): Promise<void> {
    ctx.waitUntil(runReminderCron(env));
  },

  async fetch(_request: Request, env: Env): Promise<Response> {
    return new Response(
      JSON.stringify({
        worker: 'fuji-academy-cron',
        status: 'ok',
        d1Configured: Boolean(env.DB),
        emailConfigured: Boolean(env.RESEND_API_KEY?.trim() || env.EMAIL_SEND),
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  },
};
