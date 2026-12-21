import { renderEmailPage, escapeHtml } from './_lib/email-page.js';
import {
  describeLists,
  hasValidSecret,
  isSameOriginPost,
  readBoundedForm,
  verifyEmailToken,
} from './_lib/email-token.js';

const MAX_BYTES = 2048;

function invalidLinkPage() {
  return renderEmailPage({
    status: 400,
    title: 'Link expired or invalid',
    heading: 'This confirmation link is not valid',
    bodyHtml: `
      <p>Confirmation links expire after 48 hours and stop working if you unsubscribe or ask to be removed. Sign up again for a fresh link.</p>
      <div class="actions"><a class="btn" href="/updates/">Go to signup</a></div>`,
  });
}

function unavailablePage() {
  return renderEmailPage({
    status: 503,
    title: 'Confirmation unavailable',
    heading: 'Email confirmation is not set up yet',
    bodyHtml: `
      <p>Please try again later or reach out on the <a class="link" href="/support/">Support</a> page.</p>
      <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.EMAIL_DB || !hasValidSecret(env.EMAIL_TOKEN_SECRET)) return unavailablePage();
  const token = new URL(request.url).searchParams.get('token');
  const payload = await verifyEmailToken(token, env.EMAIL_TOKEN_SECRET, 'confirm');
  if (!payload) return invalidLinkPage();

  const listsText = describeLists(payload);
  return renderEmailPage({
    title: 'Confirm your email',
    heading: 'Finish confirming your email',
    bodyHtml: `
      <p>Select the button below to confirm your address for <strong>${escapeHtml(listsText)}</strong>.</p>
      <form method="post" action="/confirm">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <div class="actions">
          <button type="submit">Confirm my email</button>
          <a class="link" href="/">Cancel</a>
        </div>
      </form>
      <p class="note">Every update email includes a one-click unsubscribe link. See <a class="link" href="/website-privacy/#email-lists">Website Privacy</a>.</p>`,
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.EMAIL_DB || !hasValidSecret(env.EMAIL_TOKEN_SECRET)) return unavailablePage();
  if (!isSameOriginPost(request)) {
    return renderEmailPage({
      status: 403,
      title: 'Request refused',
      heading: 'Please confirm from the NeuroNook link',
      bodyHtml: `<div class="actions"><a class="btn" href="/updates/">Go to signup</a></div>`,
    });
  }

  const parsed = await readBoundedForm(request, MAX_BYTES);
  if (parsed.error || !parsed.form) return invalidLinkPage();

  const token = String(parsed.form.get('token') || '');
  const payload = await verifyEmailToken(token, env.EMAIL_TOKEN_SECRET, 'confirm');
  if (!payload) return invalidLinkPage();

  const nowIso = new Date().toISOString();
  let finalAndroid = payload.android;
  let finalIos = payload.ios;

  try {
    const existingResult = await env.EMAIL_DB.prepare(
      'SELECT android, ios, status, pending_android, pending_ios, confirmed_at, unsubscribed_at FROM subscribers WHERE email = ?1',
    ).bind(payload.email).all();
    const existing = existingResult.results?.[0] || null;

    // Require an existing row so an old link cannot recreate an admin-deleted or expired record.
    if (!existing) return invalidLinkPage();

    // Refuse links issued before a later unsubscribe (iat is in Unix ms).
    if (existing.unsubscribed_at && payload.iat > 0 && Date.parse(existing.unsubscribed_at) > payload.iat) {
      return invalidLinkPage();
    }

    const matchesPendingOrConfirmed =
      (payload.android && (existing.pending_android === 1 || existing.android === 1)) ||
      (payload.ios && (existing.pending_ios === 1 || existing.ios === 1));
    if (!matchesPendingOrConfirmed) return invalidLinkPage();

    const wasConfirmed = existing.status === 'confirmed';
    if (wasConfirmed) {
      finalAndroid = existing.android || payload.android ? 1 : 0;
      finalIos = existing.ios || payload.ios ? 1 : 0;
    }
    const confirmedAt = wasConfirmed && existing.confirmed_at ? existing.confirmed_at : nowIso;

    await env.EMAIL_DB.prepare(
      `UPDATE subscribers
       SET android = ?2,
           ios = ?3,
           status = 'confirmed',
           pending_android = 0,
           pending_ios = 0,
           confirmed_at = ?4,
           updated_at = ?5,
           unsubscribed_at = NULL
       WHERE email = ?1`,
    ).bind(payload.email, finalAndroid, finalIos, confirmedAt, nowIso).all();
  } catch (error) {
    console.error('confirm write failed', error.message);
    return renderEmailPage({
      status: 503,
      title: 'Try again soon',
      heading: 'We could not confirm your email right now',
      bodyHtml: `
        <p>Please try opening your confirmation link again in a few minutes.</p>
        <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
    });
  }

  const activeText = describeLists({ android: finalAndroid, ios: finalIos });
  return renderEmailPage({
    title: 'Email confirmed',
    heading: 'You are on the list',
    bodyHtml: `
      <p>Your email is confirmed for <strong>${escapeHtml(activeText)}</strong>.</p>
      <p>We only send occasional updates, and every update email has a one-click unsubscribe link.</p>
      <div class="actions">
        <a class="btn" href="/">Back to NeuroNook</a>
        <a class="link" href="/website-privacy/#email-lists">Website Privacy</a>
      </div>`,
  });
}
