import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { handleAdminPost } from '../functions/_lib/email-admin.js';
import {
  normalizeEmail,
  signEmailToken,
  verifyEmailToken,
} from '../functions/_lib/email-token.js';
import { onRequestGet as confirmGet, onRequestPost as confirmPost } from '../functions/confirm.js';
import { onRequestGet as statsGet, onRequestPost as statsPost } from '../functions/stats.js';
import { onRequestGet as subscribeGet, onRequestPost as subscribePost } from '../functions/subscribe.js';
import { onRequestGet as unsubscribeGet, onRequestPost as unsubscribePost } from '../functions/unsubscribe.js';

const SECRET = 'a-very-long-test-secret-key-at-least-32-chars';
const file = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const noSleep = async () => {};

function emailDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(file('../functions/email-schema.sql'));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  return {
    sqlite,
    prepare: sql => statement(sql),
    batch: statements => Promise.all(statements.map(one => one.all())),
    rows: () => sqlite.prepare('SELECT * FROM subscribers ORDER BY email').all().map(row => ({ ...row })),
    rateRows: () => sqlite.prepare('SELECT * FROM rate_limits ORDER BY day, bucket').all().map(row => ({ ...row })),
  };
}

function statsDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(file('../functions/schema.sql'));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  return {
    prepare: sql => statement(sql),
    batch: statements => Promise.all(statements.map(one => one.all())),
  };
}

function formPost(path, entries, { headers = {}, origin = 'https://neuronook.app', ip = '203.0.113.10' } = {}) {
  const body = new URLSearchParams();
  for (const [key, value] of entries) body.append(key, value);
  return new Request(`${origin}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Sec-Fetch-Site': 'same-origin',
      Origin: origin,
      'CF-Connecting-IP': ip,
      ...headers,
    },
    body: body.toString(),
  });
}

async function statsOwnerEnv(t) {
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const env = {
    STATS_ACCESS_TEAM: 'https://neuronook.cloudflareaccess.com',
    STATS_ACCESS_AUD: 'aud-email-tests',
    STATS_OWNER_EMAIL: 'owner@example.com',
    EMAIL_TOKEN_SECRET: SECRET,
    RESEND_API_KEY: 're_test_key',
  };
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const signed = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode({
    aud: [env.STATS_ACCESS_AUD],
    iss: env.STATS_ACCESS_TEAM,
    email: env.STATS_OWNER_EMAIL,
    exp: now + 300,
    nbf: now - 5,
    type: 'app',
  })}`;
  const sig = await crypto.subtle.sign(alg, pair.privateKey, new TextEncoder().encode(signed));
  const jwt = `${signed}.${Buffer.from(sig).toString('base64url')}`;
  return { env, jwt, jwk };
}

test('normalizeEmail cleans valid addresses and rejects malformed input', () => {
  assert.equal(normalizeEmail('  Alice+Waitlist@Example.COM '), 'alice+waitlist@example.com');
  for (const bad of ['', 'not-an-email', 'a@b', 'a@b..com', 'a b@example.com', 'a@example.com\r\nbcc:x@y.com']) {
    assert.equal(normalizeEmail(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

test('signed tokens reject tampered, malformed, wrong-action, or expired values without throwing', async () => {
  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const token = await signEmailToken({ act: 'confirm', email: 'a@example.com', android: 1, ios: 0, iat: nowMs, exp: now + 60 }, SECRET);
  const ok = await verifyEmailToken(token, SECRET, 'confirm');
  assert.deepEqual(ok, { act: 'confirm', email: 'a@example.com', android: 1, ios: 0, iat: nowMs, exp: now + 60 });

  assert.equal(await verifyEmailToken(token, SECRET, 'unsubscribe'), null);
  assert.equal(await verifyEmailToken(token, 'different-secret-that-is-also-32-chars!', 'confirm'), null);
  assert.equal(await verifyEmailToken(`${token.slice(0, -2)}AA`, SECRET, 'confirm'), null);
  // length % 4 === 1 and invalid chars previously threw from atob
  for (const bad of ['aaaaa.b', '!!', 'a.b', '.', '', 'not-a-token']) {
    assert.equal(await verifyEmailToken(bad, SECRET, 'confirm'), null, `expected null for ${bad}`);
  }

  const expired = await signEmailToken({ act: 'confirm', email: 'a@example.com', android: 1, ios: 0, iat: now - 100, exp: now - 10 }, SECRET);
  assert.equal(await verifyEmailToken(expired, SECRET, 'confirm'), null);
});

test('endpoints return 400 for malformed/expired tokens and 503 when secret is short', async () => {
  const db = emailDatabase();
  const shortEnv = { EMAIL_DB: db, EMAIL_TOKEN_SECRET: 'too-short', RESEND_API_KEY: 're_test' };
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'a@example.com'], ['lists', 'android']]), env: shortEnv })).status, 503);
  assert.equal((await confirmGet({ request: new Request('https://neuronook.app/confirm?token=aaaaa.b'), env: shortEnv })).status, 503);
  assert.equal((await unsubscribeGet({ request: new Request('https://neuronook.app/unsubscribe?token=aaaaa.b'), env: shortEnv })).status, 503);

  const env = { EMAIL_DB: db, EMAIL_TOKEN_SECRET: SECRET };
  for (const bad of ['aaaaa.b', '!!', '']) {
    assert.equal((await confirmGet({ request: new Request(`https://neuronook.app/confirm?token=${encodeURIComponent(bad)}`), env })).status, 400);
    assert.equal((await unsubscribeGet({ request: new Request(`https://neuronook.app/unsubscribe?token=${encodeURIComponent(bad)}`), env })).status, 400);
  }
});

test('subscribe enforces streaming size cap, honeypot, same-origin, atomic cooldown, and double opt-in', async t => {
  const db = emailDatabase();
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sent.push(JSON.parse(options.body));
    return Response.json({ id: 'email_123' });
  });
  const env = { EMAIL_DB: db, EMAIL_TOKEN_SECRET: SECRET, RESEND_API_KEY: 're_test' };

  // GET /subscribe redirects to production /updates/
  const redirect = subscribeGet({ env });
  assert.equal(redirect.status, 303);
  assert.equal(redirect.headers.get('Location'), 'https://neuronook.app/updates/');

  // Chunked oversized body without Content-Length returns 413
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(`email=${'a'.repeat(5000)}@example.com&lists=android`));
      controller.close();
    },
  });
  const chunkedReq = new Request('https://neuronook.app/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Sec-Fetch-Site': 'same-origin' },
    body: oversized,
    duplex: 'half',
  });
  assert.equal((await subscribePost({ request: chunkedReq, env })).status, 413);

  // Cross-site POSTs refused across subscribe, confirm, unsubscribe form
  const crossHeaders = { 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' };
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'a@example.com'], ['lists', 'android']], { headers: crossHeaders }), env })).status, 403);
  assert.equal((await confirmPost({ request: formPost('/confirm', [['token', 'x.y']], { headers: crossHeaders }), env })).status, 403);
  assert.equal((await unsubscribePost({ request: formPost('/unsubscribe', [['token', 'x.y']], { headers: crossHeaders }), env })).status, 403);

  // Honeypot silently succeeds without touching D1 or Resend
  const bot = await subscribePost({
    request: formPost('/subscribe', [['email', 'bot@example.com'], ['lists', 'android'], ['hp_company_url', 'https://spam.example']]),
    env,
  });
  assert.equal(bot.status, 200);
  assert.equal(sent.length, 0);
  assert.equal(db.rows().length, 0);

  // Missing list and bad email return 400
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'bad']]), env })).status, 400);
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'alice@example.com']]), env })).status, 400);

  // Concurrent parallel POSTs claim atomically and send only ONE confirmation email
  const [r1, r2] = await Promise.all([
    subscribePost({ request: formPost('/subscribe', [['email', 'Alice@Example.com'], ['lists', 'android']]), env }),
    subscribePost({ request: formPost('/subscribe', [['email', 'Alice@Example.com'], ['lists', 'android']]), env }),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /^Confirm your email for the Android waitlist\./);
  // Confirmation link always points at SITE_ORIGIN (never a preview host)
  const confirmUrl = sent[0].text.match(/https:\/\/neuronook\.app\/confirm\?token=[^\s]+/)?.[0];
  assert(confirmUrl, 'confirmation URL missing from email');

  // GET /confirm shows form without mutating DB
  const getConfirm = await confirmGet({ request: new Request(confirmUrl), env });
  assert.equal(getConfirm.status, 200);
  assert.match(getConfirm.headers.get('Content-Security-Policy'), /upgrade-insecure-requests/);
  assert.equal(db.rows()[0].status, 'pending');

  // POST /confirm activates subscriber
  const token = new URL(confirmUrl).searchParams.get('token');
  const postConfirm = await confirmPost({ request: formPost('/confirm', [['token', token]]), env });
  assert.equal(postConfirm.status, 200);
  const [confirmed] = db.rows();
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.android, 1);
  assert.equal(confirmed.ios, 0);
  assert(confirmed.confirmed_at);
});

test('per-IP cap, global cap, pending purge, and Resend rollback work cleanly', async t => {
  const db = emailDatabase();
  let failSend = true;
  let sendCount = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (failSend) return new Response('down', { status: 500 });
    sendCount++;
    return Response.json({ id: `email_${sendCount}` });
  });
  t.mock.method(console, 'error', () => {});
  const env = {
    EMAIL_DB: db,
    EMAIL_TOKEN_SECRET: SECRET,
    RESEND_API_KEY: 're_test',
    MAX_SENDS_PER_IP_DAY: '2',
    MAX_SENDS_GLOBAL_DAY: '3',
  };

  // Seed a 10-day-old pending row and yesterday's rate limit row
  const tenDaysAgo = new Date(Date.now() - 10 * 86400000).toISOString();
  db.sqlite.prepare(
    "INSERT INTO subscribers (email, android, ios, status, pending_android, pending_ios, created_at, updated_at) VALUES ('old@example.com', 0, 0, 'pending', 1, 0, ?, ?)",
  ).run(tenDaysAgo, tenDaysAgo);
  db.sqlite.prepare("INSERT INTO rate_limits (day, bucket, n) VALUES ('2020-01-01', 'global', 99)").run();

  // Resend outage returns 503, rolls back new pending row, and lets user retry once Resend recovers
  const failed = await subscribePost({ request: formPost('/subscribe', [['email', 'retry@example.com'], ['lists', 'android']], { ip: '198.51.100.1' }), env });
  assert.equal(failed.status, 503);
  assert.equal(db.rows().length, 0); // old pending purged AND failed new row rolled back
  assert(!db.rateRows().some(r => r.day === '2020-01-01'));

  failSend = false;
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'u1@example.com'], ['lists', 'android']], { ip: '198.51.100.1' }), env })).status, 200);
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'u2@example.com'], ['lists', 'android']], { ip: '198.51.100.1' }), env })).status, 200);
  // 3rd from same IP hits per-IP daily limit (2)
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'u3@example.com'], ['lists', 'android']], { ip: '198.51.100.1' }), env })).status, 429);
  // Different IP gets 1 more, then hits global limit (3)
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'u3@example.com'], ['lists', 'android']], { ip: '198.51.100.2' }), env })).status, 200);
  assert.equal((await subscribePost({ request: formPost('/subscribe', [['email', 'u4@example.com'], ['lists', 'android']], { ip: '198.51.100.3' }), env })).status, 429);
  assert.equal(sendCount, 3);
});

test('second list merge, per-list & all unsubscribe, re-subscribe, and stale-token blocking work', async t => {
  const db = emailDatabase();
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return Response.json({ id: 'email_456' });
  });
  const env = { EMAIL_DB: db, EMAIL_TOKEN_SECRET: SECRET, RESEND_API_KEY: 're_test' };

  // Sign up and confirm iOS first
  await subscribePost({ request: formPost('/subscribe', [['email', 'bob@example.com'], ['lists', 'ios']], { ip: '198.51.100.10' }), env });
  const iosConfirmToken = new URL(sent[0].text.match(/https:\/\/neuronook\.app\/confirm\?token=[^\s]+/)[0]).searchParams.get('token');
  await confirmPost({ request: formPost('/confirm', [['token', iosConfirmToken]]), env });
  const firstConfirmedAt = db.rows()[0].confirmed_at;
  assert.equal(db.rows()[0].ios, 1);
  assert.equal(db.rows()[0].android, 0);

  // Clear cooldown manually to simulate 6 minutes later, then sign up for Android
  db.sqlite.prepare("UPDATE subscribers SET last_sent_at = '2020-01-01T00:00:00.000Z' WHERE email = 'bob@example.com'").run();
  await subscribePost({ request: formPost('/subscribe', [['email', 'bob@example.com'], ['lists', 'android']], { ip: '198.51.100.11' }), env });
  assert.equal(db.rows()[0].status, 'confirmed');
  assert.equal(db.rows()[0].ios, 1);
  assert.equal(db.rows()[0].pending_android, 1);
  const androidConfirmToken = new URL(sent[1].text.match(/https:\/\/neuronook\.app\/confirm\?token=[^\s]+/)[0]).searchParams.get('token');

  // Confirming Android merges both lists and preserves original confirmed_at
  await confirmPost({ request: formPost('/confirm', [['token', androidConfirmToken]]), env });
  assert.equal(db.rows()[0].android, 1);
  assert.equal(db.rows()[0].ios, 1);
  assert.equal(db.rows()[0].confirmed_at, firstConfirmedAt);

  // RFC 8058 one-click POST unsubscribe from Android leaves iOS active
  const unsubAndroid = await signEmailToken({ act: 'unsubscribe', email: 'bob@example.com', list: 'android', exp: Math.floor(Date.now() / 1000) + 300 }, SECRET);
  const rfc8058 = await unsubscribePost({
    request: new Request(`https://neuronook.app/unsubscribe?token=${encodeURIComponent(unsubAndroid)}`, {
      method: 'POST',
      body: 'List-Unsubscribe=One-Click',
    }),
    env,
  });
  assert.equal(rfc8058.status, 200);
  assert.equal(db.rows()[0].status, 'confirmed');
  assert.equal(db.rows()[0].android, 0);
  assert.equal(db.rows()[0].ios, 1);

  // Unsubscribe scope=all removes remaining list and clears last_sent_at
  const unsubIos = await signEmailToken({ act: 'unsubscribe', email: 'bob@example.com', list: 'ios', exp: Math.floor(Date.now() / 1000) + 300 }, SECRET);
  await unsubscribePost({ request: formPost('/unsubscribe', [['token', unsubIos], ['scope', 'all']]), env });
  assert.equal(db.rows()[0].status, 'unsubscribed');
  assert.equal(db.rows()[0].ios, 0);
  assert.equal(db.rows()[0].last_sent_at, null);

  // Stale confirm link issued before unsubscribe is rejected (400) and cannot resurrect row
  assert.equal((await confirmPost({ request: formPost('/confirm', [['token', androidConfirmToken]]), env })).status, 400);
  assert.equal(db.rows()[0].status, 'unsubscribed');

  // Immediate re-subscribe after unsubscribe works because last_sent_at was cleared
  await subscribePost({ request: formPost('/subscribe', [['email', 'bob@example.com'], ['lists', 'android']], { ip: '198.51.100.12' }), env });
  assert.equal(sent.length, 3);
  const resubToken = new URL(sent[2].text.match(/https:\/\/neuronook\.app\/confirm\?token=[^\s]+/)[0]).searchParams.get('token');
  await confirmPost({ request: formPost('/confirm', [['token', resubToken]]), env });
  assert.equal(db.rows()[0].status, 'confirmed');
  assert.equal(db.rows()[0].android, 1);
  assert.equal(db.rows()[0].ios, 0);

  // Unsubscribe for an unknown email still answers 200 safely
  const unknownUnsub = await signEmailToken({ act: 'unsubscribe', email: 'nobody@example.com', list: 'all', exp: Math.floor(Date.now() / 1000) + 300 }, SECRET);
  assert.equal((await unsubscribePost({ request: new Request(`https://neuronook.app/unsubscribe?token=${encodeURIComponent(unknownUnsub)}`, { method: 'POST' }), env })).status, 200);
});

test('admin GDPR delete blocks stale confirmation links from recreating the subscriber', async t => {
  const db = emailDatabase();
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return Response.json({ id: 'email_del' });
  });
  const env = { EMAIL_DB: db, EMAIL_TOKEN_SECRET: SECRET, RESEND_API_KEY: 're_test' };

  await subscribePost({ request: formPost('/subscribe', [['email', 'erase@example.com'], ['lists', 'android']]), env });
  const token = new URL(sent[0].text.match(/https:\/\/neuronook\.app\/confirm\?token=[^\s]+/)[0]).searchParams.get('token');

  // Admin deletes the row before user clicks confirm
  const del = await handleAdminPost({ request: formPost('/stats', [['action', 'delete'], ['email', 'erase@example.com']]), env });
  assert.equal(del.status, 200);
  assert.equal(db.rows().length, 0);

  // Stale confirm link cannot resurrect deleted row
  const res = await confirmPost({ request: formPost('/confirm', [['token', token]]), env });
  assert.equal(res.status, 400);
  assert.equal(db.rows().length, 0);
});

test('owner admin on /stats handles totals, formula-safe CSV, idempotent retry broadcasts, and partial failures', async t => {
  const emailDb = emailDatabase();
  const sDb = statsDatabase();
  const { env: baseEnv, jwt, jwk } = await statsOwnerEnv(t);
  const env = { ...baseEnv, STATS_DB: sDb, EMAIL_DB: emailDb };

  // Seed formula-prefixed emails + one pending person requesting BOTH lists (should count as 1 pending person!)
  const nowIso = new Date().toISOString();
  for (const [email, android, ios, status, pA, pI] of [
    ['+plus@example.com', 1, 0, 'confirmed', 0, 0],
    ['=eq@example.com', 1, 0, 'confirmed', 0, 0],
    ['-minus@example.com', 1, 0, 'confirmed', 0, 0],
    ['both-pending@example.com', 0, 0, 'pending', 1, 1],
  ]) {
    emailDb.sqlite.prepare(
      'INSERT INTO subscribers (email, android, ios, status, pending_android, pending_ios, created_at, confirmed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(email, android, ios, status, pA, pI, nowIso, status === 'confirmed' ? nowIso : null, nowIso);
  }

  let batchAttempts = 0;
  const resendCalls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    if (String(url).endsWith('/cdn-cgi/access/certs')) {
      return Response.json({ keys: [{ ...jwk, kid: 'k1' }] });
    }
    const body = JSON.parse(options.body);
    resendCalls.push({ url: String(url), headers: options.headers, body });
    if (String(url).endsWith('/emails/batch')) {
      batchAttempts++;
      // First chunk gets 429 once then succeeds; second chunk fails permanently
      if (batchAttempts === 1) return new Response('rate limit', { status: 429 });
      if (options.headers['Idempotency-Key']?.endsWith('-chunk-2')) return new Response('server error', { status: 500 });
    }
    return Response.json({ data: [] });
  });

  // Unauthorized export/POST returns 404; cross-site authorized POST returns 403
  assert.equal((await statsGet({ request: new Request('https://neuronook.app/stats?export=android'), env })).status, 404);
  assert.equal((await statsPost({ request: formPost('/stats', [['action', 'delete'], ['email', '+plus@example.com']]), env })).status, 404);
  assert.equal((await statsPost({
    request: formPost('/stats', [['action', 'delete'], ['email', '+plus@example.com']], {
      headers: { 'Cf-Access-Jwt-Assertion': jwt, 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' },
    }),
    env,
  })).status, 403);

  // Authorized /stats shows distinct pending people count (1, not 2)
  const page = await statsGet({ request: new Request('https://neuronook.app/stats', { headers: { 'Cf-Access-Jwt-Assertion': jwt } }), env });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert(html.includes('<b>1</b><span>Pending confirmation</span>'), 'pending person should count once');

  // Formula-safe CSV export escapes +, =, -
  const csvRes = await statsGet({ request: new Request('https://neuronook.app/stats?export=android', { headers: { 'Cf-Access-Jwt-Assertion': jwt } }), env });
  const csv = await csvRes.text();
  assert(csv.includes(`"'+plus@example.com"`));
  assert(csv.includes(`"'=eq@example.com"`));
  assert(csv.includes(`"'-minus@example.com"`));

  // Add 100 more Android subscribers (total 103 -> 2 chunks) to test >100 batch retry + partial failure reporting
  for (let i = 0; i < 100; i++) {
    emailDb.sqlite.prepare(
      "INSERT INTO subscribers (email, android, ios, status, pending_android, pending_ios, created_at, confirmed_at, updated_at) VALUES (?, 1, 0, 'confirmed', 0, 0, ?, ?, ?)",
    ).run(`user${String(i).padStart(3, '0')}@example.com`, nowIso, nowIso, nowIso);
  }

  const bid = '11111111-2222-4333-8444-555555555555';
  const partial = await handleAdminPost({
    request: formPost('/stats', [
      ['action', 'send'],
      ['broadcast_id', bid],
      ['target', 'android'],
      ['subject', 'Android launch'],
      ['body', 'NeuroNook is live on Android!'],
      ['confirm_send', 'yes'],
    ]),
    env,
    sleep: noSleep,
  });
  assert.equal(partial.status, 502);
  assert.match(partial.notice, /Sent 100 of 103 emails/);
  assert.match(partial.notice, /Batch 2: HTTP 500/);
  assert.match(partial.notice, /Unsent recipients: user097@example\.com, user098@example\.com, user099@example\.com/);
  // Verify Idempotency-Key was sent on every chunk call
  assert.equal(resendCalls[0].headers['Idempotency-Key'], `broadcast-${bid}-chunk-1`);
  assert.equal(resendCalls[1].headers['Idempotency-Key'], `broadcast-${bid}-chunk-1`);
  assert.equal(resendCalls[2].headers['Idempotency-Key'], `broadcast-${bid}-chunk-2`);
});
