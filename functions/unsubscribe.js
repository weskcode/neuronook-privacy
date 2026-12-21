import { renderEmailPage, escapeHtml } from './_lib/email-page.js';
import {
  hasValidSecret,
  isSameOriginPost,
  readBoundedForm,
  verifyEmailToken,
} from './_lib/email-token.js';

const MAX_BYTES = 2048;

function scopeLabel(list) {
  if (list === 'android') return 'the Android waitlist';
  if (list === 'ios') return 'iOS & app updates';
  return 'all NeuroNook emails';
}

function invalidLinkPage() {
  return renderEmailPage({
    status: 400,
    title: 'Link expired or invalid',
    heading: 'This unsubscribe link is not valid',
    bodyHtml: `
      <p>If you want to unsubscribe or delete your address, email us through <a class="link" href="/support/">Support</a>.</p>
      <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
  });
}

function unavailablePage() {
  return renderEmailPage({
    status: 503,
    title: 'Unsubscribe unavailable',
    heading: 'Email lists are not set up yet',
    bodyHtml: `
      <p>Please try again later or email us through <a class="link" href="/support/">Support</a>.</p>
      <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.EMAIL_DB || !hasValidSecret(env.EMAIL_TOKEN_SECRET)) return unavailablePage();
  const token = new URL(request.url).searchParams.get('token');
  const payload = await verifyEmailToken(token, env.EMAIL_TOKEN_SECRET, 'unsubscribe');
  if (!payload) return invalidLinkPage();

  const label = scopeLabel(payload.list);
  const alsoAll = payload.list !== 'all'
    ? `<button type="submit" name="scope" value="all">Unsubscribe from all NeuroNook emails</button>`
    : '';

  return renderEmailPage({
    title: 'Unsubscribe',
    heading: 'Unsubscribe from NeuroNook emails',
    bodyHtml: `
      <p>Select the button below to unsubscribe from <strong>${escapeHtml(label)}</strong>.</p>
      <form method="post" action="/unsubscribe">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <div class="actions">
          <button type="submit" name="scope" value="${escapeHtml(payload.list)}">Unsubscribe from ${escapeHtml(label)}</button>
          ${alsoAll}
        </div>
      </form>
      <p class="note">To have your address deleted completely, email us via <a class="link" href="/support/">Support</a>.</p>`,
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.EMAIL_DB || !hasValidSecret(env.EMAIL_TOKEN_SECRET)) return unavailablePage();

  // RFC 8058 mail clients POST directly to /unsubscribe?token=... without same-origin headers.
  const queryToken = new URL(request.url).searchParams.get('token');
  let token = queryToken || '';
  let requestedScope = null;

  if (!queryToken) {
    if (!isSameOriginPost(request)) {
      return renderEmailPage({
        status: 403,
        title: 'Request refused',
        heading: 'Please use the unsubscribe link from your email',
        bodyHtml: `<div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
      });
    }
    const parsed = await readBoundedForm(request, MAX_BYTES);
    if (parsed.error || !parsed.form) return invalidLinkPage();
    token = String(parsed.form.get('token') || '');
    const rawScope = String(parsed.form.get('scope') || '');
    if (['android', 'ios', 'all'].includes(rawScope)) requestedScope = rawScope;
  }

  const payload = await verifyEmailToken(token, env.EMAIL_TOKEN_SECRET, 'unsubscribe');
  if (!payload) return invalidLinkPage();

  const effectiveScope = requestedScope === 'all' ? 'all' : payload.list;
  const nowIso = new Date().toISOString();

  try {
    const existingResult = await env.EMAIL_DB.prepare(
      'SELECT android, ios, status FROM subscribers WHERE email = ?1',
    ).bind(payload.email).all();
    const existing = existingResult.results?.[0] || null;

    if (existing) {
      const nextAndroid = effectiveScope === 'all' || effectiveScope === 'android' ? 0 : existing.android;
      const nextIos = effectiveScope === 'all' || effectiveScope === 'ios' ? 0 : existing.ios;
      const nextPendingAndroid = effectiveScope === 'all' || effectiveScope === 'android' ? 0 : null;
      const nextPendingIos = effectiveScope === 'all' || effectiveScope === 'ios' ? 0 : null;
      const hasAny = nextAndroid === 1 || nextIos === 1;
      const nextStatus = hasAny ? existing.status : 'unsubscribed';
      const unsubAt = hasAny ? null : nowIso;

      // Clear last_sent_at so someone who unsubscribes and immediately re-subscribes is not blocked by cooldown.
      await env.EMAIL_DB.prepare(
        `UPDATE subscribers
         SET android = ?2,
             ios = ?3,
             pending_android = COALESCE(?4, pending_android),
             pending_ios = COALESCE(?5, pending_ios),
             status = ?6,
             updated_at = ?7,
             last_sent_at = NULL,
             unsubscribed_at = ?8
         WHERE email = ?1`,
      ).bind(
        payload.email,
        nextAndroid,
        nextIos,
        nextPendingAndroid,
        nextPendingIos,
        nextStatus,
        nowIso,
        unsubAt,
      ).all();
    }
  } catch (error) {
    console.error('unsubscribe write failed', error.message);
    return renderEmailPage({
      status: 503,
      title: 'Try again soon',
      heading: 'We could not save your unsubscribe request',
      bodyHtml: `
        <p>Please try again in a few minutes or email <a class="link" href="/support/">Support</a>.</p>
        <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
    });
  }

  return renderEmailPage({
    title: 'Unsubscribed',
    heading: 'You have been unsubscribed',
    bodyHtml: `
      <p>Your address has been removed from <strong>${escapeHtml(scopeLabel(effectiveScope))}</strong>.</p>
      <p>You can sign up again later at <a class="link" href="/updates/">neuronook.app/updates</a> if you change your mind.</p>
      <div class="actions"><a class="btn" href="/">Back to NeuroNook</a></div>`,
  });
}
