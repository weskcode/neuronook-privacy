import {
  UNSUBSCRIBE_TTL_SECONDS,
  hasValidSecret,
  normalizeEmail,
  readBoundedForm,
  signEmailToken,
  siteOrigin,
} from './email-token.js';
import { buildBroadcastMessage, sendResendBatch, sendResendEmail } from './resend.js';
import { SECURITY_HEADERS } from './request.js';

export const MAX_BROADCAST_RECIPIENTS = 2500;
const MAX_ADMIN_BYTES = 32768;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const number = new Intl.NumberFormat('en');
const escape = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

function csvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function loadEmailSummary(db) {
  if (!db) return null;
  const result = await db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'confirmed' AND android = 1 THEN 1 ELSE 0 END) AS android_confirmed,
      SUM(CASE WHEN status = 'confirmed' AND ios = 1 THEN 1 ELSE 0 END) AS ios_confirmed,
      SUM(CASE WHEN (status = 'pending' OR status = 'confirmed') AND ((pending_android = 1 AND android = 0) OR (pending_ios = 1 AND ios = 0)) THEN 1 ELSE 0 END) AS pending_people,
      SUM(CASE WHEN status = 'unsubscribed' THEN 1 ELSE 0 END) AS unsubscribed
    FROM subscribers
  `).all();
  const row = result.results?.[0] || {};
  return {
    androidConfirmed: Number(row.android_confirmed) || 0,
    iosConfirmed: Number(row.ios_confirmed) || 0,
    pendingPeople: Number(row.pending_people) || 0,
    unsubscribed: Number(row.unsubscribed) || 0,
  };
}

export async function exportListCsv(db, list) {
  if (!db) return new Response('EMAIL_DB is not bound.', { status: 503, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' } });
  const column = list === 'android' ? 'android' : list === 'ios' ? 'ios' : null;
  if (!column) return new Response('Unknown list.', { status: 400, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' } });

  const { results } = await db.prepare(
    `SELECT email, confirmed_at, android, ios FROM subscribers WHERE status = 'confirmed' AND ${column} = 1 ORDER BY confirmed_at ASC, email ASC`,
  ).all();

  const lines = ['email,confirmed_at,android,ios'];
  for (const row of results || []) {
    lines.push([
      csvCell(row.email),
      csvCell(row.confirmed_at || ''),
      csvCell(row.android ? '1' : '0'),
      csvCell(row.ios ? '1' : '0'),
    ].join(','));
  }

  const filename = list === 'android' ? 'neuronook-android-waitlist.csv' : 'neuronook-ios-updates.csv';
  return new Response(`${lines.join('\r\n')}\r\n`, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export function renderEmailPanel(summary, { canSend, notice = '' } = {}) {
  if (!summary) {
    return `<section class="wide"><h2>Email lists</h2><p class="note">Bind <code>EMAIL_DB</code> to see Android waitlist and iOS customer list totals here. See <code>docs/email-lists.md</code>.</p></section>`;
  }

  const noticeHtml = notice ? `<p class="notice">${escape(notice)}</p>` : '';
  const tiles = [
    [number.format(summary.androidConfirmed), 'Android waitlist (confirmed)'],
    [number.format(summary.iosConfirmed), 'iOS updates (confirmed)'],
    [number.format(summary.pendingPeople), 'Pending confirmation'],
    [number.format(summary.unsubscribed), 'Unsubscribed'],
  ].map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('');

  const sendDisabled = !canSend;
  const sendNote = sendDisabled
    ? '<p class="note">Set <code>RESEND_API_KEY</code> and a 32+ character <code>EMAIL_TOKEN_SECRET</code> to send updates from here.</p>'
    : `<p class="note">Every message adds a unique one-click unsubscribe link for each recipient. Send a test to yourself first. Supports up to ${number.format(MAX_BROADCAST_RECIPIENTS)} recipients per send.</p>`;
  const broadcastId = crypto.randomUUID();

  return `<section class="wide">
<h2>Email lists</h2>
${noticeHtml}
<div class="tiles">${tiles}</div>
<div class="bar-links">
  <a class="pill" href="/stats?export=android">Download Android CSV (${number.format(summary.androidConfirmed)})</a>
  <a class="pill" href="/stats?export=ios">Download iOS CSV (${number.format(summary.iosConfirmed)})</a>
</div>
<details class="admin-drawer">
  <summary>Send an email update</summary>
  ${sendNote}
  <form method="post" action="/stats" class="admin-form">
    <input type="hidden" name="action" value="send">
    <input type="hidden" name="broadcast_id" value="${escape(broadcastId)}">
    <label><span>Recipients</span>
      <select name="target" ${sendDisabled ? 'disabled' : ''}>
        <option value="test">Test email (owner only)</option>
        <option value="android">Android waitlist (${number.format(summary.androidConfirmed)} confirmed)</option>
        <option value="ios">iOS &amp; app updates (${number.format(summary.iosConfirmed)} confirmed)</option>
      </select>
    </label>
    <label><span>Subject</span><input type="text" name="subject" maxlength="160" required ${sendDisabled ? 'disabled' : ''}></label>
    <label><span>Message (plain text; blank lines make paragraphs)</span><textarea name="body" rows="6" maxlength="10000" required ${sendDisabled ? 'disabled' : ''}></textarea></label>
    <label class="check-row"><input type="checkbox" name="confirm_send" value="yes" ${sendDisabled ? 'disabled' : ''}><span>I checked the recipients and text, and I want to send now.</span></label>
    <button type="submit" ${sendDisabled ? 'disabled' : ''}>Send email</button>
  </form>
</details>
<details class="admin-drawer">
  <summary>Delete a subscriber</summary>
  <p class="note">Permanently removes one address from <code>EMAIL_DB</code> (for privacy deletion requests).</p>
  <form method="post" action="/stats" class="admin-form inline-form">
    <input type="hidden" name="action" value="delete">
    <label><span>Email address</span><input type="email" name="email" required></label>
    <button type="submit">Delete permanently</button>
  </form>
</details>
</section>`;
}

export async function handleAdminPost({ request, env, sleep }) {
  if (!env.EMAIL_DB) return { status: 503, notice: 'EMAIL_DB is not bound.' };

  const parsed = await readBoundedForm(request, MAX_ADMIN_BYTES);
  if (parsed.error === 'too_large') return { status: 413, notice: 'Request too large.' };
  if (parsed.error || !parsed.form) return { status: 400, notice: 'Could not read form data.' };
  const form = parsed.form;

  const action = String(form.get('action') || '');
  if (action === 'delete') {
    const email = normalizeEmail(form.get('email'));
    if (!email) return { status: 400, notice: 'Enter a valid email address to delete.' };
    try {
      await env.EMAIL_DB.prepare('DELETE FROM subscribers WHERE email = ?1').bind(email).all();
    } catch (error) {
      console.error('admin delete failed', error.message);
      return { status: 503, notice: 'Could not delete the subscriber right now.' };
    }
    return { status: 200, notice: `Deleted ${email} from EMAIL_DB (if present).` };
  }

  if (action !== 'send') {
    return { status: 400, notice: 'Unknown action.' };
  }

  if (!env.RESEND_API_KEY || !hasValidSecret(env.EMAIL_TOKEN_SECRET)) {
    return { status: 503, notice: 'RESEND_API_KEY and a 32+ character EMAIL_TOKEN_SECRET are required to send.' };
  }

  const target = String(form.get('target') || '');
  const subject = String(form.get('subject') || '').trim();
  const bodyText = String(form.get('body') || '').trim();
  const confirmed = form.get('confirm_send') === 'yes';
  const rawBroadcastId = String(form.get('broadcast_id') || '').trim();
  const broadcastId = UUID_PATTERN.test(rawBroadcastId) ? rawBroadcastId : crypto.randomUUID();

  if (!['test', 'android', 'ios'].includes(target)) {
    return { status: 400, notice: 'Choose a valid recipient group.' };
  }
  if (!subject || subject.length > 160 || /[\r\n]/.test(subject)) {
    return { status: 400, notice: 'Subject must be 1 to 160 characters on one line.' };
  }
  if (!bodyText || bodyText.length > 10000) {
    return { status: 400, notice: 'Message body must be 1 to 10,000 characters.' };
  }
  if (target !== 'test' && !confirmed) {
    return { status: 400, notice: 'Check the confirmation box before sending to a subscriber list.' };
  }

  const origin = siteOrigin(env);
  const exp = Math.floor(Date.now() / 1000) + UNSUBSCRIBE_TTL_SECONDS;

  if (target === 'test') {
    const ownerEmail = normalizeEmail(env.STATS_OWNER_EMAIL);
    if (!ownerEmail) return { status: 400, notice: 'STATS_OWNER_EMAIL is not a valid email address.' };
    const token = await signEmailToken({ act: 'unsubscribe', email: ownerEmail, list: 'all', exp }, env.EMAIL_TOKEN_SECRET);
    const unsubscribeUrl = `${origin}/unsubscribe?token=${encodeURIComponent(token)}`;
    try {
      await sendResendEmail(
        env,
        buildBroadcastMessage({
          to: ownerEmail,
          subject: `[Test] ${subject}`,
          bodyText,
          unsubscribeUrl,
          listLabel: 'NeuroNook updates (test)',
        }),
        { idempotencyKey: `test-${broadcastId}` },
      );
      return { status: 200, notice: `Sent test email to ${ownerEmail}.` };
    } catch (error) {
      console.error('admin test email failed', error.message);
      return { status: 502, notice: 'Test email could not be sent right now. Check Resend settings and logs.' };
    }
  }

  const column = target === 'android' ? 'android' : 'ios';
  const listLabel = target === 'android' ? 'the Android waitlist' : 'iOS & app updates';
  let results;
  try {
    const query = await env.EMAIL_DB.prepare(
      `SELECT email FROM subscribers WHERE status = 'confirmed' AND ${column} = 1 ORDER BY confirmed_at ASC, email ASC LIMIT ?1`,
    ).bind(MAX_BROADCAST_RECIPIENTS + 1).all();
    results = query.results || [];
  } catch (error) {
    console.error('admin list read failed', error.message);
    return { status: 503, notice: 'Could not read the subscriber list right now.' };
  }

  if (!results.length) {
    return { status: 200, notice: `No confirmed subscribers on ${listLabel} yet.` };
  }

  if (results.length > MAX_BROADCAST_RECIPIENTS) {
    return {
      status: 400,
      notice: `This list has more than ${number.format(MAX_BROADCAST_RECIPIENTS)} confirmed subscribers. Export the CSV and send with Resend Broadcasts instead.`,
    };
  }

  const messages = await Promise.all(results.map(async ({ email }) => {
    const token = await signEmailToken({ act: 'unsubscribe', email, list: target, exp }, env.EMAIL_TOKEN_SECRET);
    const unsubscribeUrl = `${origin}/unsubscribe?token=${encodeURIComponent(token)}`;
    return buildBroadcastMessage({ to: email, subject, bodyText, unsubscribeUrl, listLabel });
  }));

  const { sent, failures, failedRecipients } = await sendResendBatch(env, messages, { broadcastId, sleep });
  if (failures.length) {
    const preview = failedRecipients.slice(0, 10).join(', ');
    const more = failedRecipients.length > 10 ? ` (+${failedRecipients.length - 10} more)` : '';
    return {
      status: 502,
      notice: `Sent ${sent} of ${messages.length} emails (broadcast ${broadcastId}). Failed: ${failures.join('; ')}. Unsent recipients: ${preview}${more}.`,
    };
  }
  return { status: 200, notice: `Sent ${sent} emails to ${listLabel} (broadcast ${broadcastId}).` };
}
