import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { mayCount, optionAt } from '../functions/_lib/request.js';
import { judge } from '../functions/_lib/verdict.js';
import { onRequestPost, totals } from '../functions/count.js';
import { onRequest } from '../functions/index.js';
import { onRequestGet } from '../functions/stats.js';
import counter from '../src/_data/counter.js';
import homeTest from '../src/_data/homeTest.js';

// The tests keep their own settings, so the owner can end the test or switch the counter off.
const THREE = { arms: ['a', 'b', 'c'], names: { a: 'A. One', b: 'B. Two', c: 'C. Three' }, viewsEach: 2000, days: 21 };
Object.assign(homeTest, THREE);
counter.on = true;

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15';
const file = name => readFileSync(new URL(name, import.meta.url), 'utf8');

// The part of the D1 interface that the Functions use.
function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(file('../functions/schema.sql'));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  return {
    prepare: sql => statement(sql),
    batch: statements => Promise.all(statements.map(one => one.all())),
    add: (day, kind, name, n) => sqlite.prepare('INSERT INTO counts VALUES (?, ?, ?, ?)').run(day, kind, name, n),
    rows: () => sqlite.prepare('SELECT day, kind, name, n FROM counts ORDER BY day, kind, name').all().map(row => ({ ...row })),
  };
}

function request(url = '/', { headers = {}, ...options } = {}) {
  const made = new Request(`https://neuronook.app${url}`, { headers: { 'CF-Connecting-IP': '203.0.113.7', 'User-Agent': IPHONE, ...headers }, ...options });
  made.cf = { country: 'US' };
  return made;
}

// Like Cloudflare Pages, this sends /faq/index/ on to /faq/ and follows the redirect unless told not to.
const ASSETS = { fetch: async (url, { redirect } = {}) => {
  const { pathname } = new URL(url);
  const real = path => ['/', '/faq/'].includes(path);
  if (real(pathname)) return new Response(null, { status: 200 });
  if (real(pathname.replace(/(?:index\/)+$/, ''))) return new Response(null, { status: redirect === 'manual' ? 308 : 200 });
  return new Response(null, { status: 404 });
} };

async function post(body, env, headers) {
  const jobs = [];
  const response = await onRequestPost({ request: request('/count', { method: 'POST', body, headers }), env: { ASSETS, ...env }, waitUntil: job => jobs.push(job) });
  await Promise.all(jobs);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Set-Cookie'), null);
  return jobs.length;
}

const view = JSON.stringify({ kind: 'view', page: '/', option: 'b', referrer: 'www.google.com', device: 'phone' });
const tap = JSON.stringify({ kind: 'tap', page: '/', option: 'b' });

test('a view and a tap become daily totals that hold nothing about the visitor', async () => {
  const db = database();
  for (const body of [view, view, tap]) assert.equal(await post(body, { STATS_DB: db }), 1);
  const rows = db.rows();
  assert.deepEqual(rows.map(({ kind, name, n }) => [kind, name, n]), [
    ['country', 'US', 2], ['device', 'phone', 2], ['option', 'b', 2], ['page', '/', 2],
    ['referrer', 'google.com', 2], ['tap-option', 'b', 1], ['tap-page', '/', 1],
  ]);
  assert(!/203\.0\.113|Mozilla|iPhone/.test(JSON.stringify(rows)));
});

test('made-up pages and floods of site names cannot fill the table', async () => {
  const db = database();
  const from = (referrer, page = '/faq/') => post(JSON.stringify({ kind: 'view', page, referrer }), { STATS_DB: db });
  for (const page of ['/made-up/', '/faq/index/', '/index/index/']) await from('one.example', page);
  assert.deepEqual(db.rows(), []);
  for (let index = 0; index < 130; index++) await from(`site${index}.example`);
  await from('site3.example');
  const sites = db.rows().filter(row => row.kind === 'referrer');
  assert.equal(sites.length, 101);
  assert.equal(sites.find(row => row.name === 'other').n, 30);
  assert.equal(sites.find(row => row.name === 'site3.example').n, 2);
});

test('switching the counter off stops counting and rotation on the server too', async t => {
  t.after(() => { counter.on = true; });
  counter.on = false;
  const db = database();
  assert.equal(await post(view, { STATS_DB: db }), 0);
  assert.deepEqual(db.rows(), []);
  const asked = [];
  const env = { ASSETS: { fetch: async url => { asked.push(url); return new Response('other option'); } } };
  for (const hour of [0, 1, 2]) {
    t.mock.timers.enable({ apis: ['Date'], now: hour * 3600000 });
    assert.equal(await (await onRequest({ request: request('/'), env, next: async () => new Response('first option') })).text(), 'first option');
    t.mock.timers.reset();
  }
  assert.deepEqual(asked, []);
});

test('totals older than two years are deleted', async () => {
  const db = database();
  const daysAgo = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  db.add(daysAgo(731), 'page', '/', 5);
  db.add(daysAgo(729), 'page', '/', 5);
  await post(view, { STATS_DB: db });
  const days = db.rows().map(row => row.day);
  assert(!days.includes(daysAgo(731)) && days.includes(daysAgo(729)));
});

test('only known values are kept', () => {
  const count = (changes, country = 'US') => totals(JSON.stringify({ kind: 'view', page: '/faq/', ...changes }), country);
  assert.deepEqual(count({}), [['page', '/faq/'], ['country', 'US']]);
  assert.deepEqual(count({ device: 'toaster', referrer: 'a b', option: 'b' }), [['page', '/faq/'], ['country', 'US']]);
  assert.deepEqual(count({}, null), [['page', '/faq/'], ['country', 'unknown']]);
  assert.deepEqual(count({ page: '/', option: 'z' }), [['page', '/'], ['country', 'US']]);
  for (const referrer of ['203.0.113.7', '[2001:db8::1]', 'localhost', 'a..b', `${'a'.repeat(70)}.com`]) assert.deepEqual(count({ referrer }), count({}), referrer);
  assert.deepEqual(count({ referrer: 'www.google.co.uk' }).at(-1), ['referrer', 'google.co.uk']);
  for (const page of [undefined, 5, 'https://example.com/', '/?email=a', '/<b>', '/a/../faq/', '//faq/', '/assets/site.css']) assert.deepEqual(count({ page }), []);
  assert.deepEqual(count({ kind: 'scroll' }), []);
  assert.deepEqual(count({ kind: 'tap' }), [['tap-page', '/faq/']]);
});

test('people who opt out, other sites and bots are not counted', () => {
  assert(mayCount(request()));
  assert(mayCount(request('/', { headers: { 'Sec-Fetch-Site': 'same-origin' } })));
  for (const headers of [
    { 'Sec-GPC': '1' }, { DNT: '1' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'User-Agent': '' },
    { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
    { 'User-Agent': 'Mozilla/5.0 HeadlessChrome/140.0' },
  ]) assert(!mayCount(request('/', { headers })), JSON.stringify(headers));
});

test('the counter answers 204 to every input, and a database error stays quiet', async t => {
  const db = database();
  assert.equal(await post(view, {}), 0);
  assert.equal(await post(view, { STATS_DB: db }, { 'Sec-GPC': '1' }), 0);
  for (const bad of ['', 'null', '[]', '{', '7', 'x'.repeat(3000)]) assert.equal(await post(bad, { STATS_DB: db }), 0, bad.slice(0, 9));
  assert.deepEqual(db.rows(), []);
  const errors = t.mock.method(console, 'error', () => {});
  assert.equal(await post(view, { STATS_DB: { ...db, batch: async () => { throw new Error('daily limit'); } } }), 1);
  assert.equal(errors.mock.callCount(), 1);
});

// Runs the real browser script against a small stand-in page.
function visit({ path = '/', canonical = path, option, referrer = '', agent = IPHONE, touch = 5, navigator = {}, prerendering = false } = {}) {
  const sent = [];
  const listeners = {};
  const location = { pathname: path, hostname: 'neuronook.app' };
  const document = {
    referrer, prerendering,
    querySelector: selector => selector === '.show' ? option && { className: `show show-${option}` } : { href: `https://neuronook.app${canonical}` },
    addEventListener: (name, run) => { listeners[name] = run; },
  };
  runInNewContext(file('../src/assets/count.js'), {
    URL, JSON, document, location, navigator: { userAgent: agent, maxTouchPoints: touch, ...navigator },
    fetch: async (url, options) => { sent.push({ url, ...options, body: JSON.parse(options.body) }); },
  });
  const click = found => listeners.click?.({ target: { closest: () => found } });
  return { sent, listeners, click, bodies: () => sent.map(({ body }) => body) };
}

test('the script sends one view and at most one tap', () => {
  const page = visit({ option: 'c', referrer: 'https://www.google.com/search?q=private' });
  page.click(null);
  page.click({});
  page.click({});
  assert.deepEqual(page.bodies(), [
    { page: '/', option: 'c', kind: 'view', referrer: 'www.google.com', device: 'phone' },
    { page: '/', option: 'c', kind: 'tap' },
  ]);
  for (const { url, method, credentials, keepalive } of page.sent) {
    assert.deepEqual([url, method, credentials, keepalive], ['/count', 'POST', 'omit', true]);
  }
});

test('the script names devices, hides our own address, and skips the option off the homepage', () => {
  const device = settings => visit(settings).bodies()[0].device;
  assert.equal(device({ agent: MAC, touch: 0 }), 'computer');
  assert.equal(device({ agent: MAC, touch: 5 }), 'tablet');
  assert.equal(device({ agent: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/140.0 Mobile Safari/537.36' }), 'phone');
  assert.equal(device({ agent: 'Mozilla/5.0 (Linux; Android 16; Pixel Tablet) Chrome/140.0 Safari/537.36' }), 'tablet');
  const [body] = visit({ path: '/home/b/', canonical: '/', option: 'b', referrer: 'https://neuronook.app/faq/' }).bodies();
  assert.deepEqual(body, { page: '/', kind: 'view', device: 'phone' });
});

test('the script sends nothing for people who opt out, and waits for a prerendered page to open', () => {
  for (const navigator of [{ globalPrivacyControl: true }, { doNotTrack: '1' }, { webdriver: true }]) {
    const page = visit({ navigator });
    page.click({});
    assert.deepEqual(page.sent, []);
  }
  const page = visit({ prerendering: true });
  assert.deepEqual(page.sent, []);
  page.listeners.prerenderingchange();
  assert.equal(page.sent.length, 1);
});

test('each option gets the same share of hours, and different hours each day', () => {
  const arms = ['a', 'b', 'c'];
  const start = Date.UTC(2026, 11, 14);
  const hours = Array.from({ length: 72 }, (_, hour) => optionAt(start + hour * 3600000, arms));
  for (const arm of arms) assert.equal(hours.filter(one => one === arm).length, 24);
  assert.equal(new Set([0, 24, 48].map(hour => hours[hour])).size, 3);
  assert.equal(optionAt(start, arms), optionAt(start + 3599999, arms));
  assert.equal(optionAt(start, ['b']), 'b');
});

test('the homepage serves the option of the hour and falls back to the first one', async t => {
  t.mock.method(console, 'error', () => {});
  const hourOf = arm => [0, 1, 2].map(hour => hour * 3600000).find(time => optionAt(time, ['a', 'b', 'c']) === arm);
  const load = async (arm, reply) => {
    t.mock.timers.enable({ apis: ['Date'], now: hourOf(arm) });
    const asked = [];
    const env = { ASSETS: { fetch: async ({ url }) => { asked.push(new URL(url).pathname); return reply(url); } } };
    const response = await onRequest({ request: request('/?utm_source=x'), env, next: async () => new Response('first option') });
    t.mock.timers.reset();
    return { asked, text: await response.text(), headers: response.headers };
  };
  for (const arm of ['b', 'c']) {
    const good = await load(arm, url => new Response(`option ${url}`));
    assert.deepEqual(good.asked, [`/home/${arm}/`]);
    assert.match(good.text, new RegExp(`/home/${arm}/`));
    assert.match(good.headers.get('Content-Security-Policy'), /script-src 'self'/);
    assert.match(good.headers.get('Cache-Control'), /private/);
    assert.equal((await load(arm, () => new Response('', { status: 404 }))).text, 'first option');
    assert.equal((await load(arm, () => { throw new Error('offline'); })).text, 'first option');
  }
  const first = await load('a', () => new Response('never'));
  assert.deepEqual([first.asked, first.text], [[], 'first option']);
});

// Days that differ a little from each other, the same way on every run.
function results(rates, { days = 25, daily = 200 } = {}) {
  const rows = [];
  for (let index = 0; index < days; index++) {
    const day = new Date(Date.UTC(2026, 11, 11 + index)).toISOString().slice(0, 10);
    Object.entries(rates).forEach(([name, rate], place) => {
      const wobble = Math.sin((index + 1) * (place + 2) * 12.9898) * 0.02;
      rows.push({ day, name, kind: 'option', n: daily }, { day, name, kind: 'tap-option', n: Math.round(daily * Math.max(0, rate + wobble)) });
    });
  }
  return rows;
}
const LATER = '2027-02-01';

test('the verdict waits for the plan, skips launch day, then freezes', () => {
  const rates = { a: 0.10, b: 0.16, c: 0.10 };
  assert.equal(judge([], THREE, LATER).state, 'waiting');
  assert.equal(judge(results(rates, { days: 21 }), THREE, LATER).state, 'waiting');
  assert.equal(judge(results(rates, { daily: 50 }), THREE, LATER).state, 'waiting');
  assert.equal(judge(results(rates), THREE, '2027-01-01').state, 'waiting');

  const done = judge(results(rates), THREE, LATER);
  assert.deepEqual(done, { state: 'winner', daysDone: 21, least: 4200, keep: ['b'], worse: ['a', 'c'], decided: '2027-01-01' });
  const changed = day => results(rates).map(row => day(row.day) && row.name === 'b' && row.kind === 'tap-option' ? { ...row, n: 0 } : row);
  assert.deepEqual(judge(changed(day => day > done.decided), THREE, LATER), done);
  assert.deepEqual(judge(changed(day => day === '2026-12-11'), THREE, LATER), done);
});

test('days with the counter off do not bring the decision closer', () => {
  const rates = { a: 0.10, b: 0.20, c: 0.10 };
  const paused = results(rates, { days: 40, daily: 2100 }).filter(row => row.day === '2026-12-11' || row.day > '2026-12-31');
  const early = judge(paused, THREE, '2027-01-02');
  assert.deepEqual([early.state, early.daysDone, early.least], ['waiting', 1, 2100]);
  assert.equal(judge(paused, THREE, '2027-01-19').state, 'waiting');
});

test('close options end without a winner, and a clearly worse one is named', () => {
  for (const rates of [{ a: 0.10, b: 0.10, c: 0.10 }, { a: 0, b: 0, c: 0 }]) {
    const { state, worse } = judge(results(rates), THREE, LATER);
    assert.deepEqual([state, worse], ['tie', []]);
  }
  const { state, keep, worse } = judge(results({ a: 0.16, b: 0.16, c: 0.05 }), THREE, LATER);
  assert.deepEqual([state, keep, worse], ['tie', ['a', 'b'], ['c']]);
});

test('one burst of visits, good or bad, does not decide the test', () => {
  const same = results({ a: 0.10, b: 0.10, c: 0.10 });
  for (const taps of [0, 5000]) {
    const burst = same.map(row => row.day === '2026-12-18' && row.name === 'b' ? { ...row, n: row.kind === 'option' ? 5000 : taps } : row);
    assert.equal(judge(burst, THREE, LATER).state, 'tie');
  }
});

async function statsAccess(t) {
  const env = {
    STATS_ACCESS_TEAM: 'https://test.cloudflareaccess.com',
    STATS_ACCESS_AUD: 'neuronook-stats',
    STATS_OWNER_EMAIL: 'owner@example.com',
  };
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey({
    ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ['sign', 'verify']);
  const key = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const tokenIssuer = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `${env.STATS_ACCESS_TEAM}/cdn-cgi/access/certs`);
    assert.equal(options.redirect, 'manual');
    return Response.json({ keys: [{ ...key, kid: 'test-key' }] });
  });
  const token = async (claims = {}, header = {}) => {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      aud: [env.STATS_ACCESS_AUD], iss: env.STATS_ACCESS_TEAM, email: env.STATS_OWNER_EMAIL,
      exp: now + 60, nbf: now - 1, type: 'app', ...claims,
    };
    const signed = `${encode({ alg: 'RS256', kid: 'test-key', ...header })}.${encode(payload)}`;
    const signature = await crypto.subtle.sign(alg, pair.privateKey, new TextEncoder().encode(signed));
    return `${signed}.${Buffer.from(signature).toString('base64url')}`;
  };
  const open = (STATS_DB, options = {}) => onRequestGet({
    request: new Request(options.url ?? 'https://neuronook.app/stats?days=7', {
      headers: options.jwt ? { 'Cf-Access-Jwt-Assertion': options.jwt } : {},
    }),
    env: { ...env, STATS_DB, ...options.env },
  });
  return { open, token, tokenIssuer };
}

test('the results page denies requests without a verified owner session', async t => {
  const { open, token, tokenIssuer } = await statsAccess(t);
  const db = { prepare: t.mock.fn() };
  const good = await token();
  const cases = [
    {},
    { jwt: 'invalid.token' },
    { jwt: good, url: 'https://preview.pages.dev/stats' },
    { jwt: good, env: { STATS_OWNER_EMAIL: '' } },
    { jwt: good, env: { STATS_ACCESS_TEAM: 'https://example.com' } },
    { jwt: await token({ email: 'someone-else@example.com' }) },
    { jwt: await token({ aud: ['another-app'] }) },
    { jwt: await token({ iss: 'https://other.cloudflareaccess.com' }) },
    { jwt: await token({ exp: 0 }) },
    { jwt: await token({ nbf: Math.floor(Date.now() / 1000) + 60 }) },
    { jwt: await token({ type: 'org' }) },
    { jwt: await token({}, { alg: 'HS256' }) },
    { jwt: await token({}, { kid: 'unrecognized' }) },
    { jwt: good.replace(/\.[^.]+$/, '.AQ') },
  ];
  for (const options of cases) {
    const denied = await open(db, options);
    assert.equal(denied.status, 404);
    assert.equal(denied.headers.get('Cache-Control'), 'no-store');
    assert.equal(denied.headers.get('WWW-Authenticate'), null);
    assert.equal(await denied.text(), 'Not found.');
  }
  assert.equal(db.prepare.mock.callCount(), 0);
  assert.equal(tokenIssuer.mock.callCount(), 2);

  tokenIssuer.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  assert.equal((await open(db, { jwt: good })).status, 404);
  tokenIssuer.mock.mockImplementation(async () => Response.redirect('https://other.example/certs'));
  assert.equal((await open(db, { jwt: good })).status, 404);
  assert.equal(db.prepare.mock.callCount(), 0);
});

test('the results page shows totals only to the signed-in owner', async t => {
  const db = database();
  for (const body of [view, view, tap]) await post(body, { STATS_DB: db });
  const { open, token } = await statsAccess(t);
  const jwt = await token();
  assert.equal((await open(undefined, { jwt })).status, 503);

  const page = await open(db, { jwt });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex');
  const html = await page.text();
  for (const text of ['google.com', 'United States', 'Phone', '50.0%', 'Too early to choose']) assert(html.includes(text), text);
  assert(!/NaN|undefined|\[object|<script/.test(html));
});

test('the results page covers the end of a test, many names and a database error', async t => {
  t.after(() => { homeTest.arms = THREE.arms; });
  const db = database();
  const today = new Date().toISOString().slice(0, 10);
  for (let index = 0; index < 300; index++) db.add(today, 'referrer', `site${index}.example`, 1);
  for (const row of results({ a: 0.16, b: 0.16, c: 0.05 })) db.add(row.day, row.kind, row.name, row.n);
  const { open, token } = await statsAccess(t);
  const show = async STATS_DB => open(STATS_DB, {
    jwt: await token(), url: 'https://neuronook.app/stats',
  });

  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-02-01') });
  let html = await (await show(db)).text();
  assert.match(html, /No clear winner[^]*separate: A\. One; B\. Two\. Drop C\. Three/);
  t.mock.timers.reset();

  homeTest.arms = ['b'];
  html = await (await show(db)).text();
  assert.match(html, /The test is over\.<\/strong> Everyone gets B\. Two/);
  assert.match(html, /275 more not shown/);

  const errors = t.mock.method(console, 'error', () => {});
  const broken = await show({ ...db, batch: async () => { throw new Error('daily limit'); } });
  assert.equal(broken.status, 503);
  assert.equal(errors.mock.callCount(), 1);
});
