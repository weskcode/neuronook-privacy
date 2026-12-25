import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { exportAds, handleAdsPost, renderAds } from '../functions/_lib/ads-admin.js';
import { cleanPlan } from '../functions/_lib/ads-plan.js';
import { onRequestGet, onRequestPost } from '../functions/stats.js';

// All campaigns and numbers here are invented.
const ADS = 'https://neuronook.app/stats?view=ads';
const DAY = 86400000;
const NOW = new Date();
const dayAt = days => new Date(NOW.getTime() + days * DAY).toISOString().slice(0, 10);
const timeAt = days => new Date(NOW.getTime() + days * DAY).toISOString();

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../functions/ads-schema.sql', import.meta.url), 'utf8'));
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  return {
    sqlite,
    prepare: sql => statement(sql),
    batch: async statements => {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(one => one.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    versions: () => sqlite.prepare('SELECT channel, version, change, body FROM ad_plans ORDER BY channel, version').all().map(row => ({ ...row, plan: JSON.parse(row.body) })),
  };
}

const plan = (changes = {}) => ({
  version: 1, channel: 'apple', name: 'Example channel', state: 'running', updated: dayAt(-3),
  window: { from: dayAt(-6), to: dayAt(20) },
  money: { currency: 'USD', cap: 50, stop_at: 40, watch_at: 30, approval: 'approved' },
  campaigns: [
    { id: 'one', name: 'Campaign One', status: 'running', where: 'Exampleland', daily: 2, starts: dayAt(-6), ends: dayAt(20), stop: { after_spend: 10, max_cost: 2 }, pause_after_taps: 10 },
    { id: 'two', name: 'Campaign Two', status: 'paused', daily: 1, starts: dayAt(-6), ends: dayAt(20) },
  ],
  readings: [{ at: timeAt(-1), campaign: 'one', spend: 3, views: 100, taps: 4, downloads: null, source: 'Invented' }],
  goal_checks: [], rules: [{ when: 'Spending reaches $40.', then: 'Pause all.', owner: 'agent' }],
  tasks: [{ id: 'check', date: dayAt(3), title: 'Read the numbers', owner: 'wes', status: 'open' }],
  gated: [], decisions: [{ date: dayAt(-6), text: 'Started.', by: 'wes' }], facts: [], learn: [],
  links: [{ label: 'Ad site', url: 'https://ads.example.com/' }],
  ...changes,
});

const post = (entries, headers = {}, url = ADS) => new Request(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Sec-Fetch-Site': 'same-origin', Origin: 'https://neuronook.app', ...headers },
  body: new URLSearchParams(entries).toString(),
});
const seenIn = db => Object.entries(Object.fromEntries(db.versions().map(row => [row.channel, row.version]))).map(pair => pair.join(':')).join(',');
const send = (db, entries, now = NOW) => handleAdsPost({ request: post({ seen: seenIn(db), ...entries }), env: { ADS_DB: db }, now });
const load = (db, value = plan(), extra = {}) => send(db, { action: 'import', plans: JSON.stringify(value), ...extra });
const show = async db => (await renderAds({ request: new Request(ADS), env: { ADS_DB: db }, nav: '' })).body;
const last = db => db.versions().at(-1).plan;

async function owner(t) {
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const pair = await crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const env = { STATS_ACCESS_TEAM: 'https://test.cloudflareaccess.com', STATS_ACCESS_AUD: 'aud', STATS_OWNER_EMAIL: 'owner@example.com' };
  t.mock.method(globalThis, 'fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'k1' }] }));
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const signed = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode({ aud: ['aud'], iss: env.STATS_ACCESS_TEAM, email: env.STATS_OWNER_EMAIL, exp: now + 60, nbf: now - 1, type: 'app' })}`;
  const signature = Buffer.from(await crypto.subtle.sign(alg, pair.privateKey, new TextEncoder().encode(signed))).toString('base64url');
  return { env, headers: { 'Cf-Access-Jwt-Assertion': `${signed}.${signature}` } };
}

test('only the signed-in owner can read, export or change the ads', async t => {
  const { env, headers } = await owner(t);
  const db = database();
  await load(db);
  const all = { ...env, ADS_DB: db };
  for (const url of [ADS, `${ADS}&export=json`]) {
    const denied = await onRequestGet({ request: new Request(url), env: all });
    assert.equal(denied.status, 404);
    assert.equal(await denied.text(), 'Not found.');
  }
  const note = { action: 'note', channel: 'apple', note: 'Hello', seen: 'apple:1' };
  assert.equal((await onRequestPost({ request: post(note), env: all })).status, 404);
  assert.equal((await onRequestPost({ request: post(note, { ...headers, 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example' }), env: all })).status, 403);
  assert.equal(db.versions().length, 1);

  const page = await onRequestGet({ request: new Request(ADS, { headers }), env: all });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex');
  assert.match(page.headers.get('Content-Security-Policy'), /default-src 'none'.*form-action 'self'.*frame-ancestors 'none'/);
  const html = await page.text();
  assert.match(html, /<a href="\/stats\?view=ads" aria-current="page">Ads<\/a>/);
  assert.doesNotMatch(html, /NaN|undefined|\[object|<script/);

  const saved = await onRequestPost({ request: post(note, headers), env: all });
  assert.equal(saved.status, 200);
  assert.match(await saved.text(), /Saved\. Example channel: Added a note\./);
  const file = await onRequestGet({ request: new Request(`${ADS}&export=json`, { headers }), env: all });
  assert.match(file.headers.get('Content-Disposition'), /attachment/);
  assert.equal(file.headers.get('Cache-Control'), 'no-store');
  assert.equal((await file.json()).channels[0].decisions.at(-1).text, 'Hello');
});

test('the ads page explains a missing or broken database and never sends its forms to the email lists', async t => {
  const { env, headers } = await owner(t);
  const missing = await onRequestGet({ request: new Request(ADS, { headers }), env });
  assert.equal(missing.status, 503);
  assert.match(await missing.text(), /Bind <code>ADS_DB<\/code>/);
  assert.equal((await onRequestGet({ request: new Request(`${ADS}&export=json`, { headers }), env })).status, 503);

  t.mock.method(console, 'error', () => {});
  const broken = { prepare: () => { throw new Error('no such table'); } };
  const page = await onRequestGet({ request: new Request(ADS, { headers }), env: { ...env, ADS_DB: broken } });
  assert.equal(page.status, 503);
  assert.match(await page.text(), /could not be read/);
  assert.equal((await exportAds(broken)).status, 503);

  const emails = { prepare: t.mock.fn() };
  const wrong = await onRequestPost({ request: post({ action: 'delete', email: 'person@example.com', channel: 'apple', seen: '' }, headers), env: { ...env, EMAIL_DB: emails, ADS_DB: database() } });
  assert.equal(wrong.status, 400);
  assert.equal(emails.prepare.mock.callCount(), 0);
});

test('an empty database offers the import, and the import starts the page', async () => {
  const db = database();
  assert.match(await show(db), /No ads plan yet/);
  assert.equal((await load(db, { channels: [plan(), plan({ channel: 'meta', name: 'Second', state: 'draft', money: { currency: 'USD', cap: 25, approval: 'not_approved' }, campaigns: [], readings: [], tasks: [] })] })).status, 200);
  const html = await show(db);
  assert.match(html, /Example channel: running/);
  assert.match(html, /Second: draft/);
  assert.match(html, /\$3\.00 of \$50\.00 spent/);
  assert.match(html, /spent of \$50\.00 approved/);
  assert.match(html, /This money is not approved\./);
  assert.match(html, /Nothing needs attention now/);
  assert.match(html, /Too early to judge: \$3\.00 of \$10\.00\./);
  assert.equal((await load(db)).notice, 'Nothing changed. This was already saved.');
});

test('one bad plan stops the whole import', async () => {
  const db = database();
  const bad = [
    'not json', '[]', '{"channels":[]}', 'null', '{"channels":[null]}',
    JSON.stringify(plan({ channel: 'other' })),
    JSON.stringify(plan({ version: 2 })),
    JSON.stringify(plan({ money: { currency: 'USD', cap: 10, stop_at: 20, approval: 'approved' } })),
    JSON.stringify(plan({ links: [{ label: 'Bad', url: 'javascript:alert(1)' }] })),
    JSON.stringify(plan({ updated: '2026-02-31' })),
    JSON.stringify(plan({ campaigns: [{ ...plan().campaigns[0], daily: null }] })),
    JSON.stringify(plan({ campaigns: [plan().campaigns[0], plan().campaigns[0]] })),
    JSON.stringify(plan({ readings: [{ ...plan().readings[0], campaign: 'nobody' }] })),
    JSON.stringify(plan({ readings: [{ ...plan().readings[0], spend: '3' }] })),
    JSON.stringify(plan({ readings: [{ ...plan().readings[0], downloads: undefined }] })),
    JSON.stringify(plan({ readings: [{ ...plan().readings[0], at: '2026-01-02T10:00' }] })),
    JSON.stringify(plan({ readings: [{ ...plan().readings[0], at: timeAt(1) }] })),
    JSON.stringify({ channels: [plan(), plan()] }),
    JSON.stringify({ channels: [plan(), plan({ channel: 'meta', tasks: null })] }),
  ];
  for (const plans of bad) assert.equal((await send(db, { action: 'import', plans })).status, 400, plans.slice(0, 80));
  assert.equal(db.versions().length, 0);
  assert.equal((await send(db, { action: 'import', plans: 'x'.repeat(4200000) })).status, 413);
});

test('unknown fields are left out and text from a plan cannot become HTML', async () => {
  const db = database();
  const evil = '"><script>alert(1)</script><img src=x>';
  await load(db, plan({
    name: evil, state_note: evil, posts: [{ text: 'private draft' }],
    campaigns: [{ ...plan().campaigns[0], name: evil, where: evil, bid: evil, why: evil, keywords: [evil] }],
    rules: [{ when: evil, then: evil }], gated: [{ title: evil, when: evil }], decisions: [{ date: dayAt(-1), text: evil }],
    facts: [{ label: evil, value: evil, basis: 'guess', source: evil }], learn: [{ q: evil, a: evil }],
    links: [{ label: evil, url: 'https://ads.example.com/"onmouseover="x' }], tasks: [{ id: evil.slice(0, 40), title: evil, note: evil, owner: 'agent', status: 'open' }],
    goal_checks: [{ id: 'g', label: evil, now: 1, target: 2, unit: evil.slice(0, 40) }],
  }));
  assert.equal(db.versions().length, 1);
  const html = await show(db);
  assert.doesNotMatch(html, /<script|<img|"onmouseover|private draft/);
  assert.equal(last(db).posts, undefined);
  assert.throws(() => cleanPlan(plan({ campaigns: [{ ...plan().campaigns[0], id: 'a"b' }] })), /only letters/);
});

test('one form saves running totals for several campaigns', async () => {
  const db = database();
  await load(db);
  const saved = await send(db, { action: 'reading', channel: 'apple', 'spend:one': '$4.50', 'views:one': '1,200', 'taps:one': '9', 'downloads:one': '2', 'spend:two': '1', 'views:two': '5', 'taps:two': '0' });
  assert.equal(saved.status, 200);
  assert.match(saved.notice, /Added 2 readings/);
  const [one, two] = last(db).readings.slice(-2);
  assert.deepEqual([one.spend, one.views, one.taps, one.downloads], [4.5, 1200, 9, 2]);
  assert.equal(two.downloads, null);
  assert.match(one.at, /\+00:00$/);
  assert.equal(last(db).updated, dayAt(0));

  const again = await send(db, { action: 'reading', channel: 'apple', seen: 'apple:1', 'spend:one': '4.5', 'views:one': '1200', 'taps:one': '9', 'downloads:one': '2' }, new Date(NOW.getTime() + 6 * DAY));
  assert.equal(again.status, 409);
  assert.match(again.notice, /older copy of the page, so it saved nothing/);

  const later = new Date(NOW.getTime() + 3600000);
  const refuse = async (entries, reason) => {
    const result = await send(db, { action: 'reading', channel: 'apple', ...entries }, later);
    assert.equal(result.status, 400);
    assert.match(result.notice, reason);
  };
  await refuse({}, /at least one campaign/);
  await refuse({ 'spend:one': '5' }, /type spent, views and taps/);
  await refuse({ 'spend:one': '1', 'views:one': '1300', 'taps:one': '9', 'downloads:one': '2' }, /spend went down from 4\.5 to 1/);
  await refuse({ 'spend:one': '5', 'views:one': '1300', 'taps:one': '9' }, /type the downloads/);
  await refuse({ 'spend:one': '5', 'views:one': '1300', 'taps:one': '9', 'downloads:one': '1' }, /downloads went down/);
  await refuse({ 'spend:one': '-5', 'views:one': '1300', 'taps:one': '9' }, /must be a number/);
  await refuse({ 'spend:one': '5', 'views:one': '13.5', 'taps:one': '9' }, /whole number/);
  await refuse({ 'spend:one': '1e3', 'views:one': '1300', 'taps:one': '9' }, /must be a number/);
  assert.equal(db.versions().length, 2);
});

test('the page says what needs attention', async () => {
  const cases = [
    [{ readings: [{ ...plan().readings[0], spend: 41, downloads: 30 }] }, /The stop amount is \$40\.00\. Pause every campaign now\./],
    [{ readings: [{ ...plan().readings[0], spend: 31, downloads: 30 }] }, /Read it each day from \$30\.00/],
    [{ readings: [{ ...plan().readings[0], taps: 10, downloads: 0 }] }, /10 taps and 0 downloads/],
    [{ readings: [{ ...plan().readings[0], spend: 12, downloads: 3 }] }, /Over the limit of \$2\.00 for each download/],
    [{ readings: [{ ...plan().readings[0], at: timeAt(-6) }] }, /no new reading for 6 days/],
    [{ readings: [] }, /no new reading for 6 days/],
    [{ tasks: [{ ...plan().tasks[0], date: dayAt(-2) }] }, /Late since/],
    [{ campaigns: [{ ...plan().campaigns[0], ends: dayAt(-2) }] }, /still marked as running/],
    [{ campaigns: [{ ...plan().campaigns[0], ends: dayAt(-2), cap: 10 }], readings: [{ ...plan().readings[0], spend: 25, at: timeAt(-5) }] }, /still marked as running[\s\S]*reaches its total budget of \$10\.00[\s\S]*no new reading for 5 days/],
    [{ campaigns: ['a', 'b', 'c'].map(id => ({ id, name: id, status: 'paused' })), readings: [['a', 0.01], ['b', 32.12], ['c', 7.87]].map(([campaign, spend]) => ({ ...plan().readings[0], campaign, spend })) }, /Spending is \$40\.00\. The stop amount is \$40\.00/],
    [{ money: { currency: 'USD', cap: 0, approval: 'approved' } }, /That reaches the limit of \$0\.00/],
    [{ money: { currency: 'USD', cap: 50, approval: 'not_approved' } }, /not approved, but spending is \$3\.00/],
    [{ money: { currency: 'USD', cap: 50, approval: 'not_approved' }, readings: [] }, /not approved, but a campaign is marked as running/],
  ];
  for (const [changes, expected] of cases) {
    const db = database();
    await load(db, plan(changes));
    const html = await show(db);
    const attention = html.slice(html.indexOf('Needs attention now'), html.indexOf('Example channel: '));
    assert.match(attention, expected);
  }
  const outside = database();
  await load(outside, plan({ money: { currency: 'USD', cap: 50, approval: 'not_approved' } }));
  assert.match(await show(outside), /<b>\$3\.00<\/b><span>spent, and \$3\.00 of it is not approved/);
  const fine = database();
  await load(fine, plan({ readings: [{ ...plan().readings[0], spend: 12, downloads: 6 }] }));
  assert.match(await show(fine), /Nothing needs attention now[\s\S]*Inside the limit of \$2\.00/);
  const exact = database();
  await load(exact, plan({ campaigns: [{ ...plan().campaigns[0], stop: { after_spend: 1, max_cost: 1.15 } }], readings: [{ ...plan().readings[0], spend: 3.45, downloads: 3 }] }));
  assert.match(await show(exact), /Inside the limit of \$1\.15/);
  const waiting = database();
  await load(waiting, plan({ resume_when: 'The owner approves it.' }));
  assert.match(await show(waiting), /Starts when: The owner approves it\./);
  const unknown = database();
  await load(unknown, plan({ readings: [{ ...plan().readings[0], taps: 12, downloads: null }] }));
  assert.match(await show(unknown), /Nothing needs attention now/);
});

test('a campaign with a total budget can run without a daily one, and the page warns when it is used', async () => {
  const db = database();
  const total = { id: 'one', name: 'Campaign One', status: 'draft', daily: null, cap: 20, starts: dayAt(-6), ends: dayAt(20) };
  await load(db, plan({ campaigns: [total], readings: [] }));
  assert.equal((await send(db, { action: 'campaign', channel: 'apple', campaign: 'one', status: 'running' })).status, 200);
  assert.equal(last(db).campaigns[0].status, 'running');
  assert.match(await show(db), /Running · \$20\.00 in total/);

  const reading = spend => ({ action: 'reading', channel: 'apple', 'spend:one': spend, 'views:one': '100', 'taps:one': '5' });
  assert.equal((await send(db, reading('19.99'))).status, 200);
  assert.doesNotMatch(await show(db), /reaches its total budget/);
  assert.equal((await send(db, reading('20'), new Date(NOW.getTime() + 60000))).status, 200);
  assert.match(await show(db), /Campaign One: spending is \$20\.00\. That reaches its total budget of \$20\.00\./);

  const changed = await load(db, plan({ campaigns: [{ ...total, status: 'running', cap: 30 }], readings: [] }));
  assert.equal(changed.status, 400);
  assert.match(changed.notice, /Campaign One total budget: 20 here, 30 in the file/);
});

test('campaign changes, tasks and notes are saved once each', async () => {
  const db = database();
  await load(db);
  const changed = await send(db, { action: 'campaign', channel: 'apple', campaign: 'one', status: 'paused', daily: '2.5' });
  assert.match(changed.notice, /Campaign One: status running to paused, daily budget \$2\.00 to \$2\.50/);
  assert.equal(last(db).campaigns[0].status, 'paused');
  assert.match(last(db).decisions.at(-1).text, /Recorded a change\. Campaign One/);
  assert.match(await show(db), /Example channel: no campaign is running/);
  assert.match((await send(db, { action: 'campaign', channel: 'apple', campaign: 'one', status: '', daily: '' })).notice, /Nothing changed/);
  assert.equal((await send(db, { action: 'campaign', channel: 'apple', campaign: 'none' })).status, 400);
  assert.equal((await send(db, { action: 'campaign', channel: 'apple', campaign: 'one', status: 'deleted' })).status, 400);

  for (const expected of [/Task done/, /Nothing changed/]) assert.match((await send(db, { action: 'task', channel: 'apple', task: 'check' })).notice, expected);
  assert.match(await show(db), /No open task/);
  for (const expected of [/Added a note/, /Nothing changed/]) assert.match((await send(db, { action: 'note', channel: 'apple', note: 'A thought' })).notice, expected);
  assert.equal((await send(db, { action: 'note', channel: 'apple', note: ' ' })).status, 400);
  assert.equal((await send(db, { action: 'note', channel: 'apple', note: 'x'.repeat(1001) })).status, 400);
  assert.equal((await send(db, { action: 'toString', channel: 'apple' })).status, 400);
  assert.equal((await send(db, { action: 'note', channel: 'meta', note: 'x' })).status, 400);
  assert.equal(db.versions().length, 4);
});

test('an import keeps work done on the page and asks before it changes budgets or statuses', async () => {
  const db = database();
  await load(db);
  await send(db, { action: 'reading', channel: 'apple', 'spend:one': '5', 'views:one': '200', 'taps:one': '9' });
  await send(db, { action: 'task', channel: 'apple', task: 'check' });
  await send(db, { action: 'campaign', channel: 'apple', campaign: 'one', status: 'paused' });
  const stale = await load(db, plan({ updated: dayAt(0) }));
  assert.equal(stale.status, 400);
  assert.match(stale.notice, /Campaign One status: paused here, running in the file/);
  assert.equal(db.versions().length, 4);

  const forced = await load(db, plan({ updated: dayAt(0), state_note: 'New words' }), { replace: 'yes' });
  assert.equal(forced.status, 200);
  const now = last(db);
  assert.equal(now.campaigns[0].status, 'running');
  assert.equal(now.readings.length, 2);
  assert.equal(now.tasks[0].status, 'done');
  assert.ok(now.decisions.some(row => row.text.startsWith('Recorded a change')));
  assert.match((await load(db, plan({ updated: dayAt(-30) }))).notice, /was updated/);
});

test('an import lists every guard and campaign that it changes before it saves', async () => {
  const db = database();
  await load(db);
  const [one, two] = plan().campaigns;
  const { stop, pause_after_taps: taps, ...loose } = one;
  const refuse = async (changes, ...expected) => {
    const result = await load(db, plan(changes));
    assert.equal(result.status, 400);
    for (const text of expected) assert.ok(result.notice.includes(text), `${text} in: ${result.notice}`);
  };
  await refuse({ campaigns: [loose, two] }, 'Campaign One taps before a pause: 10 here, none in the file', 'Campaign One spending before the stop rule: 10 here, none', 'Campaign One most for each download: 2 here, none');
  await refuse({ campaigns: [{ ...one, starts: dayAt(-5), ends: dayAt(200) }, two] }, 'Campaign One start:', 'Campaign One end:');
  await refuse({ campaigns: [one, two, { ...one, id: 'three', name: 'Campaign Three', daily: 99 }] }, 'Campaign Three is new in the file: running, 99 a day');
  await refuse({ money: { ...plan().money, approval: 'not_approved' } }, 'approval: approved here, not_approved in the file');
  await refuse({ window: { from: dayAt(-6), to: dayAt(90) } }, 'Example channel last day:');
  await refuse({ tasks: [] }, 'the open task "Read the numbers" is not in the file');
  await refuse({ readings: [{ ...plan().readings[0], spend: 1 }] }, 'the Campaign One reading at', 'does not agree with the file');
  const [task] = plan().tasks;
  await refuse({ tasks: [{ ...task, status: 'done' }] }, 'the task "Read the numbers" status: open here, done in the file');
  await refuse({ tasks: [{ ...task, date: dayAt(60) }] }, `the task "Read the numbers" date: ${dayAt(3)} here, ${dayAt(60)} in the file`);
  await refuse({ tasks: [{ ...task, title: 'Something else' }] }, 'the task "Read the numbers" words: Read the numbers here, Something else in the file');
  await refuse({ tasks: [{ ...task, date: null }] }, `date: ${dayAt(3)} here, none in the file`);
  await refuse({ campaigns: [{ ...one, bid: '$9 at most' }, two] }, 'Campaign One bid: none here, $9 at most in the file');
  await refuse({ rules: [] }, 'the rule "Spending reaches $40." is changed or not in the file');
  assert.equal(db.versions().length, 1);
});

test('an import lists a removed approval item, and new rows need no question', async () => {
  const db = database();
  await load(db, plan({ gated: [{ title: 'Spend more' }] }));
  assert.match((await load(db)).notice, /the approval item "Spend more" is changed or not in the file/);
  const more = plan({ gated: [{ title: 'Spend more' }, { title: 'Add a country' }], rules: [...plan().rules, { when: 'A', then: 'B' }], tasks: [...plan().tasks, { id: 'new', title: 'New', owner: 'agent', status: 'open' }] });
  assert.equal((await load(db, more)).status, 200);
  assert.equal(last(db).tasks.length, 2);
});

test('the newest version is found without a read of each large plan', () => {
  const { sqlite } = database();
  const columns = sqlite.prepare('PRAGMA table_info(ad_plans)').all().map(row => row.name);
  assert.equal(columns.at(-1), 'body');
  assert.doesNotThrow(() => sqlite.prepare('SELECT rowid FROM ad_plans').all());
});

test('an accepted import keeps page readings and finished tasks, also for a campaign that left the file', async () => {
  const db = database();
  await load(db);
  await send(db, { action: 'task', channel: 'apple', task: 'check' });
  const [, two] = plan().campaigns;
  const smaller = plan({ campaigns: [two], readings: [], tasks: [], updated: dayAt(0) });
  assert.match((await load(db, smaller)).notice, /Campaign One is not in the file/);
  assert.equal((await load(db, smaller, { replace: 'yes' })).status, 200);
  assert.deepEqual(last(db).campaigns.map(row => [row.id, row.status]), [['two', 'paused'], ['one', 'ended']]);
  assert.equal(last(db).readings.length, 1);
  assert.deepEqual(last(db).tasks.map(row => row.status), ['done']);
  assert.match((await load(db, smaller)).notice, /Nothing changed/);

  assert.match(await show(db), /name="spend:one"/);
  assert.equal((await send(db, { action: 'reading', channel: 'apple', 'spend:one': '3.5', 'views:one': '110', 'taps:one': '4' })).status, 200);
  assert.match(await show(db), /\$3\.50 of \$50\.00 spent/);
});

test('the file can correct a page reading that does not fit, but only when the owner accepts it', async () => {
  const db = database();
  await load(db);
  await send(db, { action: 'reading', channel: 'apple', 'spend:one': '4', 'views:one': '120', 'taps:one': '5' });
  const file = plan({ updated: dayAt(0), readings: [{ ...plan().readings[0], downloads: 1 }] });
  assert.match((await load(db, file)).notice, /does not agree with the file/);
  assert.equal((await load(db, file, { replace: 'yes' })).status, 200);
  assert.deepEqual(last(db).readings.map(row => row.downloads), [1]);
  assert.equal(db.versions()[1].plan.readings.length, 2);
});

test('a form from an older page saves nothing', async () => {
  const db = database();
  await load(db);
  const page = await show(db);
  const forms = page.match(/<form [^>]*>[\s\S]*?<\/form>/g);
  assert.equal(forms.length, 5);
  for (const form of forms) assert.match(form, /name="seen" value="apple:1"/);
  assert.equal((await send(db, { action: 'note', channel: 'apple', note: 'First' })).status, 200);
  for (const entries of [{ action: 'restore', channel: 'apple', version: '1' }, { action: 'campaign', channel: 'apple', campaign: 'one', status: 'paused' }, { action: 'import', plans: JSON.stringify(plan()), replace: 'yes' }]) {
    assert.equal((await send(db, { ...entries, seen: 'apple:1' })).status, 409);
  }
  assert.equal(db.versions().length, 2);
});

test('a long history still fits in an import', async () => {
  const db = database();
  const readings = Array.from({ length: 2500 }, (_, n) => ({ ...plan().readings[0], at: new Date(NOW.getTime() - (2500 - n) * 3600000).toISOString(), spend: n / 100, source: 'Typed on the page', read_by: 'wes', label: 'measured' }));
  await load(db, plan({ readings, updated: dayAt(0) }));
  const file = await (await exportAds(db)).text();
  assert.match((await send(db, { action: 'import', plans: file })).notice, /Nothing changed/);
});

test('an earlier version can be restored and nothing is lost', async () => {
  const db = database();
  await load(db);
  await send(db, { action: 'reading', channel: 'apple', 'spend:one': '500', 'views:one': '200', 'taps:one': '9' });
  assert.match(await show(db), /<option value="1">1\. Imported a plan/);
  assert.match((await send(db, { action: 'restore', channel: 'apple', version: '1' })).notice, /Restored version 1/);
  assert.equal(last(db).readings.length, 1);
  assert.equal(last(db).updated, dayAt(0));
  assert.match((await load(db, plan({ updated: dayAt(-1) }))).notice, /was updated/);
  assert.equal(db.versions().length, 3);
  assert.equal(db.versions()[1].plan.readings.length, 2);
  for (const version of ['99', '0', 'x', '']) assert.equal((await send(db, { action: 'restore', channel: 'apple', version })).status, 400);
});

test('two saves at the same moment cannot overwrite each other', async () => {
  const db = database();
  await load(db);
  const batch = db.batch;
  let raced = false;
  const racing = { ...db, batch: async statements => {
    if (statements.length === 1 && !raced) {
      raced = true;
      await send(db, { action: 'note', channel: 'apple', note: 'First' });
    }
    return batch(statements);
  } };
  const second = await send(racing, { action: 'note', channel: 'apple', note: 'Second' });
  assert.equal(second.status, 409);
  assert.equal(last(db).decisions.at(-1).text, 'First');
  assert.equal(db.versions().length, 2);
});
