const DEFAULT_SITE_ORIGIN = 'https://neuronook.app';
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export const CONFIRM_TTL_SECONDS = 48 * 60 * 60;
export const UNSUBSCRIBE_TTL_SECONDS = 180 * 24 * 60 * 60;
export const RESEND_COOLDOWN_MS = 5 * 60 * 1000;
export const PENDING_RETENTION_DAYS = 7;

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(value) {
  if (typeof value !== 'string' || !value || value.length % 4 === 1 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }
  const padded = value + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function hasValidSecret(secret) {
  return typeof secret === 'string' && secret.length >= 32;
}

async function importSecret(secret) {
  if (!hasValidSecret(secret)) {
    throw new Error('EMAIL_TOKEN_SECRET must be at least 32 characters');
  }
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254 || /[\r\n\s]/.test(trimmed)) return null;
  const at = trimmed.indexOf('@');
  if (at < 1 || at > 64 || at !== trimmed.lastIndexOf('@')) return null;
  if (!EMAIL_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function isSameOriginPost(request) {
  const expectedOrigin = new URL(request.url).origin;
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  const origin = request.headers.get('Origin');
  if (secFetchSite && secFetchSite !== 'same-origin') return false;
  if (origin && origin !== expectedOrigin) return false;
  return Boolean(secFetchSite === 'same-origin' || origin === expectedOrigin);
}

export function siteOrigin(env) {
  const configured = typeof env?.SITE_ORIGIN === 'string' ? env.SITE_ORIGIN.trim().replace(/\/+$/, '') : '';
  return /^https:\/\/[a-z0-9.-]+$/i.test(configured) ? configured : DEFAULT_SITE_ORIGIN;
}

// Reads a POST body with a strict byte cap even when Content-Length is missing (chunked transfer).
export async function readBoundedForm(request, maxBytes) {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { error: 'too_large' };
  }
  if (!request.body) {
    return { error: 'invalid' };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { error: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { error: 'invalid' };
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('multipart/form-data')) {
    try {
      const rebuilt = new Request(request.url, {
        method: 'POST',
        headers: { 'Content-Type': request.headers.get('Content-Type') },
        body: combined,
      });
      return { form: await rebuilt.formData() };
    } catch {
      return { error: 'invalid' };
    }
  }

  try {
    const text = decoder.decode(combined);
    return { form: new URLSearchParams(text) };
  } catch {
    return { error: 'invalid' };
  }
}

export async function dailyIpBucket(ip, day, secret) {
  const key = await importSecret(secret);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`ip:${day}:${ip || 'unknown'}`)));
  const hex = Array.from(mac.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  return `ip:${hex}`;
}

export async function signEmailToken(payload, secret) {
  const key = await importSecret(secret);
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

export async function verifyEmailToken(token, secret, expectedAction) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sigPart] = parts;

  try {
    const sigBytes = fromBase64Url(sigPart);
    const bodyBytes = fromBase64Url(body);
    if (!sigBytes || !bodyBytes) return null;

    const key = await importSecret(secret);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(bodyBytes));
    const now = Math.floor(Date.now() / 1000);
    if (!payload || payload.act !== expectedAction) return null;
    if (!Number.isFinite(payload.exp) || payload.exp <= now) return null;
    const email = normalizeEmail(payload.email);
    if (!email || email !== payload.email) return null;

    if (expectedAction === 'confirm') {
      const android = payload.android === 1 ? 1 : 0;
      const ios = payload.ios === 1 ? 1 : 0;
      const iat = Number.isFinite(payload.iat) ? payload.iat : 0;
      if (!android && !ios) return null;
      return { act: 'confirm', email, android, ios, iat, exp: payload.exp };
    }
    if (expectedAction === 'unsubscribe') {
      if (!['android', 'ios', 'all'].includes(payload.list)) return null;
      return { act: 'unsubscribe', email, list: payload.list, exp: payload.exp };
    }
    return null;
  } catch {
    return null;
  }
}

export function describeLists({ android, ios }) {
  if (android && ios) return 'the Android waitlist and iOS updates';
  if (android) return 'the Android waitlist';
  if (ios) return 'iOS & app updates';
  return 'NeuroNook updates';
}
