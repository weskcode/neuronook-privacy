import { renderEmailPage, escapeHtml } from './_lib/email-page.js';
import {
  CONFIRM_TTL_SECONDS,
  PENDING_RETENTION_DAYS,
  RESEND_COOLDOWN_MS,
  dailyIpBucket,
  describeLists,
  hasValidSecret,
  isSameOriginPost,
  normalizeEmail,
  readBoundedForm,
  signEmailToken,
  siteOrigin,
} from './_lib/email-token.js';
import { buildConfirmMessage, sendResendEmail } from './_lib/resend.js';
import { SECURITY_HEADERS } from './_lib/request.js';

const MAX_BYTES = 4096;
export const MAX_SENDS_PER_IP_DAY = 5;
export const MAX_SENDS_GLOBAL_DAY = 80;

function checkEmailPage(listsText) {
  return renderEmailPage({
    title: 'Check your email',
    heading: 'Check your email to confirm',
    bodyHtml: `
      <p>We sent a confirmation link for <strong>${escapeHtml(listsText)}</strong>. Open that link within 48 hours to finish joining.</p>
      <p>If it does not arrive in a few minutes, check your spam folder or try again later. Every update email includes a one-click unsubscribe link.</p>
      <div class="actions">
        <a class="btn" href="/">Back to NeuroNook</a>
        <a class="link" href="/updates/">Updates page</a>
      </div>`,
  });
}

async function claimDailyBucket(db, day, bucket, limit) {
  const result = await db.prepare(
    `INSERT INTO rate_limits (day, bucket, n) VALUES (?1, ?2, 1)
     ON CONFLICT (day, bucket) DO UPDATE SET n = rate_limits.n + 1
     WHERE rate_limits.n < ?3
     RETURNING n`,
  ).bind(day, bucket, limit).all();
  return (result.results?.length || 0) > 0;
}

async function releaseDailyBucket(db, day, bucket) {
  await db.prepare(
    'UPDATE rate_limits SET n = MAX(0, n - 1) WHERE day = ?1 AND bucket = ?2',
  ).bind(day, bucket).all().catch(() => {});
}

export function onRequestGet({ env }) {
  return new Response(null, {
    status: 303,
    headers: {
      ...SECURITY_HEADERS,
      Location: `${siteOrigin(env)}/updates/`,
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.EMAIL_DB || !hasValidSecret(env.EMAIL_TOKEN_SECRET) || !env.RESEND_API_KEY) {
    return renderEmailPage({
      status: 503,
      title: 'Signups unavailable',
      heading: 'Email signups are not live yet',
      bodyHtml: `
        <p>The email list is not turned on yet. Please check back soon or email <a class="link" href="/support/">Support</a>.</p>
        <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
    });
  }

  if (!isSameOriginPost(request)) {
    return renderEmailPage({
      status: 403,
      title: 'Request refused',
      heading: 'Please use the form on neuronook.app',
      bodyHtml: `
        <p>For your safety, signups are only accepted directly from neuronook.app.</p>
        <div class="actions"><a class="btn" href="/updates/">Go to the signup form</a></div>`,
    });
  }

  const parsed = await readBoundedForm(request, MAX_BYTES);
  if (parsed.error === 'too_large') {
    return renderEmailPage({
      status: 413,
      title: 'Request too large',
      heading: 'That form submission was too large',
      bodyHtml: `
        <p>Please enter just your email address and list choices.</p>
        <div class="actions"><a class="btn" href="/updates/">Try again</a></div>`,
    });
  }
  if (parsed.error || !parsed.form) {
    return renderEmailPage({
      status: 400,
      title: 'Invalid form',
      heading: 'We could not read that submission',
      bodyHtml: `
        <p>Please go back and submit the signup form again.</p>
        <div class="actions"><a class="btn" href="/updates/">Back to signup</a></div>`,
    });
  }

  const form = parsed.form;
  // Honeypot field: bots fill hidden inputs; pretend success without touching D1 or Resend.
  if (String(form.get('hp_company_url') || '').trim() !== '') {
    return checkEmailPage('NeuroNook updates');
  }

  const email = normalizeEmail(form.get('email'));
  const selected = form.getAll('lists').map(value => String(value));
  const android = selected.includes('android') ? 1 : 0;
  const ios = selected.includes('ios') ? 1 : 0;

  if (!email) {
    return renderEmailPage({
      status: 400,
      title: 'Check your email address',
      heading: 'Please enter a valid email address',
      bodyHtml: `
        <p>That did not look like a full email address. Check for typos and try again.</p>
        <div class="actions"><a class="btn" href="/updates/">Back to signup</a></div>`,
    });
  }

  if (!android && !ios) {
    return renderEmailPage({
      status: 400,
      title: 'Choose a list',
      heading: 'Choose at least one list',
      bodyHtml: `
        <p>Pick <strong>Android waitlist</strong>, <strong>iOS &amp; app updates</strong>, or both before signing up.</p>
        <div class="actions"><a class="btn" href="/updates/">Back to signup</a></div>`,
    });
  }

  const listsText = describeLists({ android, ios });
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const today = nowIso.slice(0, 10);
  const cooldownCutoff = new Date(nowMs - RESEND_COOLDOWN_MS).toISOString();
  const pendingCutoff = new Date(nowMs - PENDING_RETENTION_DAYS * 86400000).toISOString();
  const ipLimit = Number(env.MAX_SENDS_PER_IP_DAY) || MAX_SENDS_PER_IP_DAY;
  const globalLimit = Number(env.MAX_SENDS_GLOBAL_DAY) || MAX_SENDS_GLOBAL_DAY;

  let ipBucket;
  let ipClaimed = false;
  let globalClaimed = false;
  let claimedRow = null;

  try {
    // Purge stale daily rate counters and unconfirmed signups older than 7 days.
    await env.EMAIL_DB.batch([
      env.EMAIL_DB.prepare('DELETE FROM rate_limits WHERE day < ?1').bind(today),
      env.EMAIL_DB.prepare("DELETE FROM subscribers WHERE status = 'pending' AND updated_at < ?1").bind(pendingCutoff),
    ]);

    ipBucket = await dailyIpBucket(request.headers.get('CF-Connecting-IP'), today, env.EMAIL_TOKEN_SECRET);
    ipClaimed = await claimDailyBucket(env.EMAIL_DB, today, ipBucket, ipLimit);
    if (!ipClaimed) {
      return renderEmailPage({
        status: 429,
        title: 'Too many requests',
        heading: 'Too many signup attempts today',
        bodyHtml: `
          <p>To prevent spam, we limit how many confirmation emails can be sent from one connection each day. Please try again tomorrow.</p>
          <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
      });
    }

    globalClaimed = await claimDailyBucket(env.EMAIL_DB, today, 'global', globalLimit);
    if (!globalClaimed) {
      await releaseDailyBucket(env.EMAIL_DB, today, ipBucket);
      return renderEmailPage({
        status: 429,
        title: 'Try again tomorrow',
        heading: 'Daily signup limit reached',
        bodyHtml: `
          <p>We reached today&rsquo;s confirmation email limit. Please try again tomorrow.</p>
          <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
      });
    }

    // Atomically claim the 5-minute per-email send slot before calling Resend.
    const claim = await env.EMAIL_DB.prepare(
      `INSERT INTO subscribers (email, android, ios, status, pending_android, pending_ios, created_at, updated_at, last_sent_at)
       VALUES (?1, 0, 0, 'pending', ?2, ?3, ?4, ?4, ?4)
       ON CONFLICT (email) DO UPDATE SET
         pending_android = CASE WHEN subscribers.status = 'confirmed' THEN MAX(subscribers.pending_android, excluded.pending_android) ELSE excluded.pending_android END,
         pending_ios = CASE WHEN subscribers.status = 'confirmed' THEN MAX(subscribers.pending_ios, excluded.pending_ios) ELSE excluded.pending_ios END,
         updated_at = excluded.updated_at,
         last_sent_at = excluded.last_sent_at
       WHERE subscribers.last_sent_at IS NULL OR subscribers.last_sent_at <= ?5
       RETURNING email, created_at`,
    ).bind(email, android, ios, nowIso, cooldownCutoff).all();

    claimedRow = claim.results?.[0] || null;
  } catch (error) {
    console.error('subscribe db failed', error.message);
    if (globalClaimed) await releaseDailyBucket(env.EMAIL_DB, today, 'global');
    if (ipClaimed && ipBucket) await releaseDailyBucket(env.EMAIL_DB, today, ipBucket);
    return renderEmailPage({
      status: 503,
      title: 'Try again soon',
      heading: 'We could not save your signup right now',
      bodyHtml: `
        <p>Something went wrong on our side. Nothing was sent. Please try again in a few minutes.</p>
        <div class="actions"><a class="btn" href="/updates/">Back to signup</a></div>`,
    });
  }

  // Cooldown active: skip sending while keeping the exact same public response (no enumeration).
  if (!claimedRow) {
    await releaseDailyBucket(env.EMAIL_DB, today, 'global');
    return checkEmailPage(listsText);
  }

  const isNewRow = claimedRow.created_at === nowIso;
  const token = await signEmailToken(
    { act: 'confirm', email, android, ios, iat: nowMs, exp: Math.floor(nowMs / 1000) + CONFIRM_TTL_SECONDS },
    env.EMAIL_TOKEN_SECRET,
  );
  const confirmUrl = `${siteOrigin(env)}/confirm?token=${encodeURIComponent(token)}`;

  try {
    await sendResendEmail(env, buildConfirmMessage({ to: email, confirmUrl, android, ios }));
  } catch (error) {
    console.error('subscribe email failed', error.message);
    // Roll back our claim so a temporary Resend outage does not lock out a real retry.
    try {
      if (isNewRow) {
        await env.EMAIL_DB.prepare(
          "DELETE FROM subscribers WHERE email = ?1 AND status = 'pending' AND created_at = ?2",
        ).bind(email, nowIso).all();
      } else {
        await env.EMAIL_DB.prepare(
          'UPDATE subscribers SET last_sent_at = NULL WHERE email = ?1 AND last_sent_at = ?2',
        ).bind(email, nowIso).all();
      }
      await releaseDailyBucket(env.EMAIL_DB, today, 'global');
      await releaseDailyBucket(env.EMAIL_DB, today, ipBucket);
    } catch {
      // Best-effort rollback; error already logged above.
    }
    return renderEmailPage({
      status: 503,
      title: 'Email send failed',
      heading: 'We could not send your confirmation email',
      bodyHtml: `
        <p>Please try again in a few minutes. Your address was not added yet.</p>
        <div class="actions"><a class="btn" href="/updates/">Back to signup</a></div>`,
    });
  }

  return checkEmailPage(listsText);
}
