import homeTest from '../src/_data/homeTest.js';
import { exportAds, handleAdsPost, renderAds } from './_lib/ads-admin.js';
import { exportListCsv, handleAdminPost, loadEmailSummary, renderEmailPanel } from './_lib/email-admin.js';
import { hasValidSecret, isSameOriginPost } from './_lib/email-token.js';
import { SECURITY_HEADERS } from './_lib/request.js';
import { isStatsOwner } from './_lib/stats-access.js';
import { judge, rate } from './_lib/verdict.js';

const SHOWN = 25;
const RANGES = { 7: '7 days', 28: '28 days', 90: '90 days', all: 'All time' };
const number = new Intl.NumberFormat('en');
const percent = (part, whole) => whole ? `${(part / whole * 100).toFixed(1)}%` : '–';
const escape = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

const viewNav = current => `<nav aria-label="Dashboard">${[['website', '/stats', 'Website'], ['ads', '/stats?view=ads', 'Ads']].map(([key, href, label]) => `<a href="${href}"${key === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
const isAdsView = request => new URL(request.url).searchParams.get('view') === 'ads';

const bar = (part, whole, label) =>
  `<svg class="bar" role="img" aria-label="${escape(label)}" height="10"><title>${escape(label)}</title><rect class="track" width="100%" height="10" rx="4"/><rect class="fill" width="${whole ? Math.max(part / whole * 100, part ? 1 : 0).toFixed(2) : 0}%" height="10" rx="4"/></svg>`;

const panel = (title, note, body) => `<section><h2>${title}</h2>${note ? `<p class="note">${note}</p>` : ''}${body}</section>`;

function table(title, note, unit, { rows, names }, { whole = 0, taps } = {}) {
  if (!rows.length) return panel(title, note, '<p class="empty">Nothing yet.</p>');
  const most = whole || Math.max(...rows.map(([, n]) => n));
  const last = taps ? ['tapped', 'tap rate'] : whole ? ['share'] : [];
  const body = rows.slice(0, SHOWN).map(([name, n]) => {
    const extra = taps ? [number.format(taps.get(name) || 0), percent(taps.get(name) || 0, n)] : whole ? [percent(n, whole)] : [];
    return `<tr><th scope="row">${escape(name)}</th><td class="chart">${bar(n, most, `${name}: ${number.format(n)} ${unit}`)}</td><td>${number.format(n)}</td>${extra.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
  const rest = names - SHOWN;
  return panel(title, note, `<table><thead><tr><th scope="col">Name</th><td></td><th scope="col">${unit}</th>${last.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${rest > 0 ? `<p class="note">${rest} more not shown.</p>` : ''}`);
}

function trend(days, from, to) {
  const dates = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += 86400000) dates.push(new Date(time).toISOString().slice(0, 10));
  const shown = dates.slice(-90);
  const most = Math.max(...shown.map(date => days.get(date)?.page || 0));
  const step = 100 / shown.length;
  const columns = shown.map((date, index) => {
    const { page: views = 0, 'tap-page': taps = 0 } = days.get(date) || {};
    const height = most ? views / most * 120 : 0;
    return `<g><title>${date}: ${number.format(views)} views, ${number.format(taps)} taps</title><rect class="hit" x="${(index * step).toFixed(3)}%" width="${step.toFixed(3)}%" height="130"/><rect class="fill" x="${(index * step + step * 0.12).toFixed(3)}%" y="${(130 - height).toFixed(1)}" width="${(step * 0.76).toFixed(3)}%" height="${height.toFixed(1)}" rx="3"/></g>`;
  }).join('');
  return panel('Page views each day', `The tallest day has ${number.format(most)}. Point at a day to see its numbers. Days are in UTC.`,
    `<svg class="trend" role="img" aria-label="Page views each day from ${shown[0]} to ${shown.at(-1)}" height="132">${columns}<line class="axis" x1="0" x2="100%" y1="131" y2="131"/></svg><p class="ends"><span>${shown[0]}</span><span>${shown.at(-1)}</span></p>`);
}

function testPanel(rows, today) {
  const { arms, names, viewsEach, days } = homeTest;
  const result = judge(rows, homeTest, today);
  const now = Object.fromEntries(arms.map(arm => [arm, { views: 0, taps: 0 }]));
  for (const { name, kind, n } of rows) if (now[name]) now[name][kind === 'option' ? 'views' : 'taps'] += n;
  const list = some => some.map(arm => escape(names[arm])).join('; ');
  let verdict;
  if (arms.length < 2) verdict = `<strong>The test is over.</strong> Everyone gets ${escape(names[arms[0]])}.`;
  else if (result.state === 'winner') verdict = `<strong>Winner: ${list(result.keep)}.</strong> By ${result.decided} it had done better on more days than luck usually explains. To keep it, set <code>arms: ['${result.keep[0]}']</code> in <code>src/_data/homeTest.js</code>.`;
  else if (result.state === 'tie') verdict = `<strong>No clear winner.</strong> By ${result.decided} these were too close to separate: ${list(result.keep)}. ${result.worse.length ? `Drop ${list(result.worse)}, which did clearly worse. ` : ''}Keep the one you like best, or test something more different.`;
  else verdict = `<strong>Too early to choose.</strong> Each option needs ${number.format(viewsEach)} views and the test needs ${days} full days on which all were seen. Without launch day and today, the smallest option has ${number.format(result.least)} views, and ${result.daysDone} days count so far. Ignore who is ahead until then.`;
  const most = Math.max(...arms.map(arm => rate(now[arm])));
  const body = arms.map(arm => {
    const { views, taps } = now[arm];
    return `<tr><th scope="row">${escape(names[arm])}</th><td class="chart">${bar(rate(now[arm]), most, `${names[arm]}: ${percent(taps, views)}`)}</td><td><b>${percent(taps, views)}</b></td><td>${number.format(taps)}</td><td>${number.format(views)}</td></tr>`;
  }).join('');
  return `<section class="wide"><h2>Which homepage gets more download taps?</h2><p class="verdict">${verdict}</p><table><thead><tr><th scope="col">Option</th><td></td><th scope="col">tap rate</th><th scope="col">tapped</th><th scope="col">views</th></tr></thead><tbody>${body}</tbody></table><p class="note after">The table adds up every day since the test started. The decision compares the options day by day, so one busy day cannot decide it, and it freezes on the first day that meets the plan.</p></section>`;
}

const STYLE = `
:root{color-scheme:light dark;--page:#f5f3ec;--card:#fffdf8;--ink:#203e32;--soft:#4b6256;--line:#dcdfd0;--track:#e9ebdf;--fill:#2f7a55}
@media (prefers-color-scheme:dark){:root{--page:#12211b;--card:#1a2e26;--ink:#f3efe3;--soft:#b4c4ba;--line:#30483d;--track:#263d33;--fill:#63b98b}}
*{box-sizing:border-box}body{margin:0;padding:28px clamp(14px,4vw,44px) 60px;background:var(--page);color:var(--ink);font:500 15px/1.5 ui-rounded,'SF Pro Rounded',system-ui,sans-serif}
main{max-width:1180px;margin:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
header,.wide{grid-column:1/-1}h1{font-size:28px;line-height:1.2;margin:0}h2{font-size:17px;margin:0 0 4px}
section{min-width:0;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px}
.note,.empty,.ends,header p{color:var(--soft);font-size:13px;margin:0 0 10px}.after{margin:12px 0 0!important}.verdict{margin:6px 0 14px;max-width:75ch}
nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}nav a{padding:8px 14px;border-radius:99px;border:1px solid var(--line);color:inherit;text-decoration:none}nav a[aria-current]{background:var(--ink);color:var(--page)}
a:focus-visible{outline:3px solid var(--fill);outline-offset:2px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:18px}.tiles b{display:block;font-size:30px;line-height:1.15}.tiles span{color:var(--soft);font-size:13px}
table{width:100%;border-collapse:collapse}th,td{padding:6px 0 6px 10px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}th:first-child{padding-left:0;text-align:left;font-weight:500;white-space:normal;overflow-wrap:anywhere}thead th{color:var(--soft);font-size:12px;font-weight:500}tbody tr{border-top:1px solid var(--line)}
.chart{width:38%;min-width:56px}svg{display:block;width:100%}.track{fill:var(--track)}.fill{fill:var(--fill)}.hit{fill:transparent}g:hover .hit{fill:var(--track)}.axis{stroke:var(--line)}.ends{display:flex;justify-content:space-between;margin:4px 0 0}
.bar-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}.pill{padding:8px 14px;border-radius:99px;border:1px solid var(--line);color:inherit;text-decoration:none;font-size:13px;font-weight:600}
.notice{padding:10px 14px;border-radius:10px;background:var(--track);margin:8px 0 14px;font-size:14px}
.admin-drawer{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}.admin-drawer summary{cursor:pointer;font-weight:600}
.admin-form{display:grid;gap:12px;margin-top:12px;max-width:640px}.admin-form label{display:grid;gap:4px;font-size:13px}.admin-form input[type=text],.admin-form input[type=email],.admin-form select,.admin-form textarea{padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--page);color:var(--ink);font:inherit}
.admin-form .check-row{display:flex;align-items:flex-start;gap:8px}.admin-form button{justify-self:start;padding:9px 18px;border:0;border-radius:99px;background:var(--ink);color:var(--page);font-family:inherit;font-size:14px;font-weight:600;line-height:1.2;cursor:pointer}.admin-form button:disabled{opacity:.5;cursor:not-allowed}
.mark{fill:var(--ink)}.sub{display:block;margin:2px 0 0}.next{margin-top:22px}section ul{margin:10px 0 0;padding-left:20px}section li{margin:0 0 8px;overflow-wrap:anywhere}
.tasks{list-style:none;padding:0!important}.tasks li{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:8px 0;border-top:1px solid var(--line);margin:0}.tasks .admin-form{flex:none;margin:0}
.admin-form fieldset{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;min-width:0;margin:0;padding:10px 12px 12px;border:1px solid var(--line);border-radius:10px}.admin-form legend{font-size:13px;font-weight:600}.admin-form input,.admin-form select,.admin-form textarea{min-width:0;max-width:100%}
.admin-form :focus-visible,summary:focus-visible{outline:3px solid var(--fill);outline-offset:2px}
@media (max-width:640px){thead td,.chart{display:none}.admin-form fieldset{grid-template-columns:repeat(2,minmax(0,1fr))}.ads th:last-child,.ads td:last-child{display:none}}
`;

function render({ rows, daily, testRows, range, from, today, emailSummary, canSend, notice }) {
  const get = kind => {
    const found = rows.filter(row => row.kind === kind).sort((a, b) => b.n - a.n);
    return { rows: found.map(({ name, n }) => [name, n]), names: found[0]?.names || 0, total: found[0]?.total || 0 };
  };
  const renamed = (kind, rename) => ({ ...get(kind), rows: get(kind).rows.map(([name, n]) => [rename(name), n]) });
  const views = get('page').total;
  const taps = get('tap-page').total;
  const days = new Map();
  for (const { day, kind, n } of daily) days.set(day, { ...days.get(day), [kind]: n });
  const regions = new Intl.DisplayNames('en', { type: 'region' });
  const country = code => /^[A-Z]{2}$/.test(code) ? regions.of(code) : 'Unknown';
  const tiles = [[number.format(views), 'page views'], [number.format(taps), 'download taps'], [percent(taps, views), 'taps for each view']]
    .map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('');

  return `<main>
<header><h1>NeuroNook website</h1><p>These are page views, not people: one person who opens three pages adds three. People who ask not to be tracked, and known bots, are left out. A tap opens the App Store. It does not prove an install.</p>${viewNav('website')}</header>
${renderEmailPanel(emailSummary, { canSend, notice })}
${testPanel(testRows, today)}
<header><nav aria-label="Time range">${Object.entries(RANGES).map(([key, label]) => `<a href="/stats?days=${key}"${key === range ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav></header>
<section class="wide"><div class="tiles">${tiles}</div></section>
<div class="wide">${trend(days, from, today)}</div>
<div class="wide">${table('Pages', 'At most one tap is counted each time a page is opened.', 'views', get('page'), { taps: new Map(get('tap-page').rows) })}</div>
${table('Sites that sent people', 'Most moves between pages, and many apps, send no site name.', 'views', get('referrer'))}
${table('Countries', '', 'views', renamed('country', country), { whole: views })}
${table('Devices', '', 'views', renamed('device', name => name[0].toUpperCase() + name.slice(1)), { whole: views })}
</main>`;
}

const pageHeaders = nonce => ({
  ...SECURITY_HEADERS,
  'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
});

async function renderAdsResponse({ request, env, status = 200, notice = '' }) {
  const nonce = crypto.randomUUID();
  const page = await renderAds({ request, env, notice, nav: viewNav('ads') });
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NeuroNook ads</title><style nonce="${nonce}">${STYLE}</style></head><body>${page.body}</body></html>`, { status: status === 200 ? page.status : status, headers: pageHeaders(nonce) });
}

async function renderStatsResponse({ request, env, status = 200, notice = '' }) {
  const nonce = crypto.randomUUID();
  const headers = pageHeaders(nonce);
  if (!env.STATS_DB) {
    if (notice) {
      return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NeuroNook email lists</title><style nonce="${nonce}">${STYLE}</style></head><body><main><header><h1>NeuroNook email lists</h1></header><section class="wide"><p class="notice">${escape(notice)}</p><p><a class="pill" href="/stats">Back to dashboard</a></p></section></main></body></html>`, { status, headers });
    }
    return new Response('The results page is not set up.', { status: 503, headers });
  }

  const today = new Date().toISOString().slice(0, 10);
  const asked = new URL(request.url).searchParams.get('days');
  const range = Object.hasOwn(RANGES, asked) ? asked : '28';
  const since = range === 'all' ? '0000-00-00' : new Date(Date.now() - (range - 1) * 86400000).toISOString().slice(0, 10);
  let totals, daily, test, emailSummary = null;
  let emailNotice = notice;
  try {
    [totals, daily, test] = await env.STATS_DB.batch([
      env.STATS_DB.prepare(`SELECT * FROM (
        SELECT kind, name, n, SUM(n) OVER (PARTITION BY kind) AS total, COUNT(*) OVER (PARTITION BY kind) AS names,
          ROW_NUMBER() OVER (PARTITION BY kind ORDER BY n DESC, name) AS place
        FROM (SELECT kind, name, SUM(n) AS n FROM counts WHERE day >= ?1 GROUP BY kind, name)
      ) WHERE place <= 200`).bind(since),
      env.STATS_DB.prepare("SELECT day, kind, SUM(n) AS n FROM counts WHERE day >= ?1 AND kind IN ('page', 'tap-page') GROUP BY day, kind ORDER BY day").bind(since),
      env.STATS_DB.prepare("SELECT day, kind, name, n FROM counts WHERE kind IN ('option', 'tap-option')"),
    ]);
  } catch (error) {
    console.error('results failed', error.message);
    return new Response('The results could not be read. Try again later.', { status: 503, headers });
  }
  if (env.EMAIL_DB) {
    try {
      emailSummary = await loadEmailSummary(env.EMAIL_DB);
    } catch (error) {
      console.error('email summary failed', error.message);
      emailNotice = emailNotice || 'Email list totals could not be read right now.';
    }
  }
  const from = range === 'all' ? daily.results[0]?.day || today : since;
  const canSend = Boolean(env.RESEND_API_KEY && hasValidSecret(env.EMAIL_TOKEN_SECRET));
  const body = render({ rows: totals.results, daily: daily.results, testRows: test.results, range, from, today, emailSummary, canSend, notice: emailNotice });
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NeuroNook website results</title><style nonce="${nonce}">${STYLE}</style></head><body>${body}</body></html>`, { status, headers });
}

export async function onRequestGet({ request, env }) {
  const deniedHeaders = {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  };
  if (!await isStatsOwner(request, env)) return new Response('Not found.', { status: 404, headers: deniedHeaders });

  if (isAdsView(request)) return new URL(request.url).searchParams.has('export') ? exportAds(env.ADS_DB) : renderAdsResponse({ request, env });

  const exportList = new URL(request.url).searchParams.get('export');
  if (exportList) return exportListCsv(env.EMAIL_DB, exportList);

  return renderStatsResponse({ request, env });
}

export async function onRequestPost({ request, env }) {
  const deniedHeaders = {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  };
  if (!await isStatsOwner(request, env)) return new Response('Not found.', { status: 404, headers: deniedHeaders });
  if (!isSameOriginPost(request)) return new Response('Forbidden.', { status: 403, headers: deniedHeaders });

  if (isAdsView(request)) return renderAdsResponse({ request, env, ...await handleAdsPost({ request, env }) });

  const { status, notice } = await handleAdminPost({ request, env });
  return renderStatsResponse({ request, env, status, notice });
}
