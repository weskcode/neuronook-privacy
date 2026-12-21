import { describeLists } from './email-token.js';

const RESEND_URL = 'https://api.resend.com/emails';
const RESEND_BATCH_URL = 'https://api.resend.com/emails/batch';
const DEFAULT_FROM = 'NeuroNook <updates@mail.neuronook.app>';
const DEFAULT_REPLY_TO = 'support@neuronook.app';

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
}

function paragraphsToHtml(text) {
  return String(text)
    .trim()
    .split(/\n{2,}/)
    .map(block => `<p style="margin:0 0 14px;line-height:1.55;">${escapeHtml(block).replaceAll('\n', '<br>')}</p>`)
    .join('');
}

function wrapHtml(title, bodyHtml, footerHtml) {
  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px 16px;background:#f5f3ec;color:#203e32;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;">
  <div style="max-width:560px;margin:0 auto;background:#fffdf8;border:1px solid #d8decb;border-radius:16px;padding:28px 24px;">
    <p style="margin:0 0 12px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b54724;">NeuroNook</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#203e32;">${escapeHtml(title)}</h1>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #e2e6d8;margin:24px 0 16px;">
    <p style="margin:0;font-size:12.5px;line-height:1.5;color:#4b6256;">${footerHtml}</p>
  </div>
</body>
</html>`;
}

export function buildConfirmMessage({ to, confirmUrl, android, ios }) {
  const listName = describeLists({ android, ios });
  const subject = 'Confirm your NeuroNook email';
  const text = [
    `Confirm your email for ${listName}.`,
    '',
    'Open this link to finish signing up:',
    confirmUrl,
    '',
    'This link expires in 48 hours. If you did not ask for this email, you can ignore it and we will not email you again.',
    '',
    'NeuroNook · https://neuronook.app',
  ].join('\n');

  const bodyHtml = [
    `<p style="margin:0 0 16px;line-height:1.55;">You asked to join <strong>${escapeHtml(listName)}</strong> on neuronook.app.</p>`,
    `<p style="margin:0 0 20px;"><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#284b38;color:#fff9ed;text-decoration:none;font-weight:700;">Confirm my email</a></p>`,
    `<p style="margin:0;font-size:13px;line-height:1.5;color:#4b6256;">If the button does not work, copy this link:<br><span style="word-break:break-all;">${escapeHtml(confirmUrl)}</span></p>`,
  ].join('');
  const footerHtml = 'This link expires in 48 hours. If you did not sign up on neuronook.app, ignore this email and you will not be added.';

  return { to, subject, text, html: wrapHtml('Confirm your email', bodyHtml, footerHtml) };
}

export function buildBroadcastMessage({ to, subject, bodyText, unsubscribeUrl, listLabel }) {
  const text = [
    bodyText.trim(),
    '',
    '---',
    `You received this email because you confirmed your address for ${listLabel} on neuronook.app.`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  const bodyHtml = paragraphsToHtml(bodyText);
  const footerHtml = `You received this email because you confirmed your address for ${escapeHtml(listLabel)} on neuronook.app. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#284b38;">Unsubscribe in one click</a>.`;

  return {
    to,
    subject,
    text,
    html: wrapHtml(subject, bodyHtml, footerHtml),
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

export async function sendResendEmail(env, message, { idempotencyKey } = {}) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured');
  const headers = {
    Authorization: `Bearer ${env.RESEND_API_KEY}`,
    'Content-Type': 'application/json',
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  };
  const response = await fetch(RESEND_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      from: env.EMAIL_FROM || DEFAULT_FROM,
      reply_to: env.EMAIL_REPLY_TO || DEFAULT_REPLY_TO,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(message.headers ? { headers: message.headers } : {}),
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend HTTP ${response.status}`);
  }
  return response.json();
}

const defaultSleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function sendResendBatch(env, messages, { broadcastId, sleep = defaultSleep } = {}) {
  if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not configured');
  const from = env.EMAIL_FROM || DEFAULT_FROM;
  const replyTo = env.EMAIL_REPLY_TO || DEFAULT_REPLY_TO;
  const keyBase = broadcastId || crypto.randomUUID();
  let sent = 0;
  const failures = [];
  const failedRecipients = [];

  for (let offset = 0; offset < messages.length; offset += 100) {
    const chunkIndex = Math.floor(offset / 100) + 1;
    const chunk = messages.slice(offset, offset + 100);
    const payload = chunk.map(message => ({
      from,
      reply_to: replyTo,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(message.headers ? { headers: message.headers } : {}),
    }));

    let succeeded = false;
    let lastReason = 'network error';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(RESEND_BATCH_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': `broadcast-${keyBase}-chunk-${chunkIndex}`,
          },
          body: JSON.stringify(payload),
        });
        if (response.ok) {
          succeeded = true;
          break;
        }
        lastReason = `HTTP ${response.status}`;
        if ((response.status === 429 || response.status >= 500) && attempt < 2) {
          await sleep(250 * (attempt + 1));
          continue;
        }
        break;
      } catch {
        lastReason = 'network error';
        if (attempt < 2) {
          await sleep(250 * (attempt + 1));
          continue;
        }
      }
    }

    if (succeeded) {
      sent += chunk.length;
    } else {
      failures.push(`Batch ${chunkIndex}: ${lastReason}`);
      for (const message of chunk) failedRecipients.push(message.to);
    }
  }

  return { sent, failures, failedRecipients };
}
