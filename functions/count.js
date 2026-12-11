import counter from '../src/_data/counter.js';
import homeTest from '../src/_data/homeTest.js';
import { mayCount } from './_lib/request.js';

const MAX_BYTES = 2000;
const PATH = /^\/(?:[a-z0-9-]+\/)*$/;
// A site name ends in a word, so an IP address does not fit.
const HOST = /^(?=.{4,60}$)(?:[a-z0-9_-]+\.)+[a-z][a-z0-9-]*$/;
const SITES_EACH_DAY = 100;
const KEEP_DAYS = 730;
const DEVICES = ['phone', 'tablet', 'computer'];
const fits = (rule, value) => typeof value === 'string' && rule.test(value);

// Turns one message into the totals to raise by one. Returns [] for anything unexpected.
export function totals(text, country) {
  const { kind, page, option, referrer, device } = JSON.parse(text) || {};
  if (!fits(PATH, page)) return [];
  const arm = page === '/' && homeTest.arms.includes(option) ? option : null;
  if (kind === 'tap') return [['tap-page', page], ...(arm ? [['tap-option', arm]] : [])];
  if (kind !== 'view') return [];
  const adds = [['page', page], ['country', /^[A-Z]{2}$/.test(country) ? country : 'unknown']];
  if (DEVICES.includes(device)) adds.push(['device', device]);
  if (fits(HOST, referrer)) adds.push(['referrer', referrer.replace(/^www\./, '')]);
  if (arm) adds.push(['option', arm]);
  return adds;
}

export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (!counter.on || !env.STATS_DB || !mayCount(request) || Number(request.headers.get('Content-Length')) > MAX_BYTES) return done;
  let adds;
  try {
    const text = await request.text();
    adds = text.length <= MAX_BYTES ? totals(text, request.cf?.country) : [];
  } catch {
    return done;
  }
  if (!adds.length) return done;
  waitUntil(save(adds, request, env).catch(error => console.error('count failed', error.message)));
  return done;
}

async function save(adds, request, { ASSETS, STATS_DB }) {
  // Only pages that exist are counted, so made-up addresses cannot fill the table.
  // A redirect is refused, because /faq/index/ leads to /faq/ and would count under its own name.
  const page = await ASSETS.fetch(new URL(adds[0][1], request.url), { method: 'HEAD', redirect: 'manual' });
  if (page.status !== 200) return;
  const daysAgo = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const add = STATS_DB.prepare('INSERT INTO counts (day, kind, name, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, kind, name) DO UPDATE SET n = n + 1');
  // After 100 different sites in one day, new ones are added up as "other".
  const addSite = STATS_DB.prepare(`INSERT INTO counts (day, kind, name, n)
    SELECT ?1, ?2, CASE WHEN EXISTS (SELECT 1 FROM counts WHERE day = ?1 AND kind = ?2 AND name = ?3)
      OR (SELECT COUNT(*) FROM counts WHERE day = ?1 AND kind = ?2) < ${SITES_EACH_DAY} THEN ?3 ELSE 'other' END, 1
    WHERE true ON CONFLICT (day, kind, name) DO UPDATE SET n = n + 1`);
  await STATS_DB.batch([
    ...adds.map(([kind, name]) => (kind === 'referrer' ? addSite : add).bind(daysAgo(0), kind, name)),
    STATS_DB.prepare('DELETE FROM counts WHERE day < ?1').bind(daysAgo(KEEP_DAYS)),
  ]);
}
