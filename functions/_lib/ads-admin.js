import { CAMPAIGN_STATES, CHANNELS, PlanError, cleanPlan, latestReadings, mergePlan, planDifferences } from './ads-plan.js';
import { readBoundedForm } from './email-token.js';
import { SECURITY_HEADERS } from './request.js';

const MAX_ADS_BYTES = 4 * 1024 * 1024;
const SHOWN_VERSIONS = 20;
const STALE_DAYS = 4;
const PAGE = '/stats?view=ads';
const OWNER_NAMES = { wes: 'You', agent: 'Agent' };
const STATE_NAMES = { running: 'Running', hold: 'On hold', draft: 'Draft', waiting: 'Waiting', ended: 'Ended', paused: 'Paused' };
const number = new Intl.NumberFormat('en');
const dollars = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' });
const escape = value => String(value).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const dayNames = new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const showDay = value => dayNames.format(Date.parse(value)).replace(' ', '\u00a0');
const sum = (rows, name) => rows.reduce((total, row) => total + row[name], 0);
const cents = value => Math.round(value * 100);
const spentIn = rows => rows.reduce((total, row) => total + cents(row.spend), 0) / 100;
const seenIn = saved => saved.map(one => `${one.plan.channel}:${one.version}`).join(',');
const plural = (count, word) => `${number.format(count)} ${word}${count === 1 ? '' : 's'}`;

function dayIn(zone, time = Date.now()) {
  const make = timeZone => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(time);
  try { return make(zone || 'UTC'); } catch { return make('UTC'); }
}

export async function loadAds(db) {
  const [latest, history] = await db.batch([
    db.prepare('SELECT channel, version, body FROM ad_plans AS saved WHERE version = (SELECT MAX(version) FROM ad_plans WHERE channel = saved.channel)'),
    db.prepare(`SELECT channel, version, change, saved_at FROM (
      SELECT channel, version, change, saved_at, ROW_NUMBER() OVER (PARTITION BY channel ORDER BY version DESC) AS place FROM ad_plans
    ) WHERE place <= ${SHOWN_VERSIONS} ORDER BY channel, version DESC`),
  ]);
  return latest.results
    .map(row => ({ plan: JSON.parse(row.body), version: row.version, history: history.results.filter(one => one.channel === row.channel) }))
    .sort((a, b) => CHANNELS.indexOf(a.plan.channel) - CHANNELS.indexOf(b.plan.channel));
}

const saveStatement = (db, { plan, version, change }, savedAt) =>
  db.prepare('INSERT INTO ad_plans (channel, version, body, change, saved_at) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(plan.channel, version, JSON.stringify(plan), change, savedAt);

function amountFrom(value, label, whole) {
  const typed = String(value).trim().replace(/^\$/, '').replaceAll(',', '');
  const amount = Number(typed);
  if (!/^\d+(\.\d+)?$/.test(typed) || (whole && !Number.isSafeInteger(amount))) throw new PlanError(`${label} must be a ${whole ? 'whole number' : 'number'}.`);
  return amount;
}

function addReadings(plan, form, now) {
  const added = [];
  for (const { id, name } of plan.campaigns) {
    const typed = Object.fromEntries(['spend', 'views', 'taps', 'downloads'].map(field => [field, String(form.get(`${field}:${id}`) || '').trim()]));
    if (!Object.values(typed).some(Boolean)) continue;
    if (!typed.spend || !typed.views || !typed.taps) throw new PlanError(`${name}: type spent, views and taps.`);
    added.push({
      at: `${now.toISOString().slice(0, 19)}+00:00`, campaign: id,
      spend: amountFrom(typed.spend, `${name}: spent`),
      views: amountFrom(typed.views, `${name}: views`, true),
      taps: amountFrom(typed.taps, `${name}: taps`, true),
      downloads: typed.downloads ? amountFrom(typed.downloads, `${name}: downloads`, true) : null,
      source: 'Typed on neuronook.app/stats', read_by: 'wes', label: 'measured',
    });
  }
  if (!added.length) throw new PlanError('Type the numbers for at least one campaign.');
  return { plan: { ...plan, readings: [...plan.readings, ...added] }, change: `Added ${plural(added.length, 'reading')}` };
}

function changeCampaign(plan, form, today) {
  const row = plan.campaigns.find(one => one.id === form.get('campaign'));
  if (!row) throw new PlanError('Choose a campaign.');
  const status = String(form.get('status') || '');
  if (status && !CAMPAIGN_STATES.includes(status)) throw new PlanError('Choose a status from the list.');
  const typed = String(form.get('daily') || '').trim();
  const daily = typed ? amountFrom(typed, 'The daily budget') : row.daily;
  const next = { ...row, status: status || row.status, ...(daily === undefined ? {} : { daily }) };
  const parts = [];
  if (next.status !== row.status) parts.push(`status ${row.status} to ${next.status}`);
  if (next.daily !== row.daily) parts.push(`daily budget ${row.daily === undefined ? 'none' : dollars.format(row.daily)} to ${dollars.format(next.daily)}`);
  if (!parts.length) return null;
  const change = `${row.name}: ${parts.join(', ')}`;
  return {
    plan: { ...plan, campaigns: plan.campaigns.map(one => one === row ? next : one), decisions: [...plan.decisions, { date: today, text: `Recorded a change. ${change}.`, by: 'wes' }] },
    change,
  };
}

function setTask(plan, form) {
  const row = plan.tasks.find(one => one.id === form.get('task'));
  const status = form.get('status') === 'open' ? 'open' : 'done';
  if (!row) throw new PlanError('That task is not in the plan.');
  if (row.status === status) return null;
  return { plan: { ...plan, tasks: plan.tasks.map(one => one === row ? { ...one, status } : one) }, change: `Task ${status}: ${row.title}` };
}

function addNote(plan, form, today) {
  const note = String(form.get('note') || '').trim();
  if (!note) throw new PlanError('Type a note.');
  if (plan.decisions.some(row => row.date === today && row.text === note)) return null;
  return { plan: { ...plan, decisions: [...plan.decisions, { date: today, text: note, by: 'wes' }] }, change: 'Added a note' };
}

function importPlans(saved, form, now) {
  let pasted;
  try { pasted = JSON.parse(String(form.get('plans') || '')); } catch { throw new PlanError('That is not complete JSON. Copy the whole ads plan again.'); }
  const incoming = (Array.isArray(pasted?.channels) ? pasted.channels : [pasted]).map(plan => cleanPlan(plan, now));
  if (!incoming.length) throw new PlanError('The file holds no plan.');
  if (new Set(incoming.map(plan => plan.channel)).size !== incoming.length) throw new PlanError('The file holds the same channel two times.');
  const pairs = incoming.map(plan => ({ plan, old: saved.find(one => one.plan.channel === plan.channel) }));
  const differences = pairs.flatMap(({ plan, old }) => old ? planDifferences(old.plan, plan) : []);
  if (differences.length && form.get('replace') !== 'yes') {
    throw new PlanError(`Nothing was saved. The file changes these values: ${differences.join('; ')}. If the file is right, tick the box and import it again.`);
  }
  return pairs
    .map(({ plan, old }) => ({ old, plan: old ? mergePlan(old.plan, plan, now) : plan, version: (old?.version || 0) + 1, change: 'Imported a plan' }))
    .filter(({ old, plan }) => !old || JSON.stringify(plan) !== JSON.stringify(old.plan));
}

export async function handleAdsPost({ request, env, now = new Date() }) {
  if (!env.ADS_DB) return { status: 503, notice: 'ADS_DB is not bound.' };
  const { form, error } = await readBoundedForm(request, MAX_ADS_BYTES);
  if (error === 'too_large') return { status: 413, notice: 'That is too large. The limit is 4 MB.' };
  if (error || !form) return { status: 400, notice: 'Could not read form data.' };

  const today = dayIn(request.cf?.timezone, now);
  const action = String(form.get('action') || '');
  try {
    const saved = await loadAds(env.ADS_DB);
    if (String(form.get('seen') ?? '') !== seenIn(saved)) {
      return { status: 409, notice: 'This form came from an older copy of the page, so it saved nothing. The page below is current. If you sent the form two times, the first one is saved.' };
    }
    let saves;
    if (action === 'import') {
      saves = importPlans(saved, form, now);
    } else {
      const edits = { reading: addReadings, campaign: changeCampaign, task: setTask, note: addNote };
      const target = saved.find(one => one.plan.channel === form.get('channel'));
      if (!target) return { status: 400, notice: 'That channel has no plan here.' };
      let edit;
      if (action === 'restore') {
        const version = Number(form.get('version'));
        if (!Number.isSafeInteger(version) || version < 1) throw new PlanError('Choose a version.');
        if (version === target.version) return { status: 200, notice: 'Nothing changed. That is the current version.' };
        const { results: [old] } = await env.ADS_DB.prepare('SELECT body FROM ad_plans WHERE channel = ?1 AND version = ?2').bind(target.plan.channel, version).all();
        if (!old) throw new PlanError('That version does not exist.');
        edit = { plan: JSON.parse(old.body), change: `Restored version ${version}` };
      } else if (Object.hasOwn(edits, action)) {
        edit = edits[action](target.plan, form, action === 'reading' ? now : today);
      } else {
        return { status: 400, notice: 'Unknown action.' };
      }
      const updated = today > target.plan.updated ? today : target.plan.updated;
      saves = edit ? [{ plan: cleanPlan({ ...edit.plan, updated }, now), version: target.version + 1, change: edit.change }] : [];
    }
    if (!saves.length) return { status: 200, notice: 'Nothing changed. This was already saved.' };
    await env.ADS_DB.batch(saves.map(one => saveStatement(env.ADS_DB, one, now.toISOString())));
    return { status: 200, notice: `Saved. ${saves.map(one => `${one.plan.name}: ${one.change}`).join('. ')}.` };
  } catch (problem) {
    if (problem instanceof PlanError) return { status: 400, notice: problem.message };
    if (/UNIQUE constraint/i.test(problem.message)) return { status: 409, notice: 'The plan changed at the same moment. Nothing was saved. Try again.' };
    console.error('ads save failed', problem.message);
    return { status: 503, notice: 'The ads plan could not be saved. Try again later.' };
  }
}

export async function exportAds(db) {
  const headers = { ...SECURITY_HEADERS, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!db) return new Response('ADS_DB is not bound.', { status: 503, headers });
  try {
    const channels = (await loadAds(db)).map(one => one.plan);
    return new Response(`${JSON.stringify({ channels })}\n`, {
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="neuronook-ads-plan.json"' },
    });
  } catch (error) {
    console.error('ads export failed', error.message);
    return new Response('The ads plan could not be read. Try again later.', { status: 503, headers });
  }
}

function judgeCampaign(campaign, reading) {
  if (['draft', 'waiting', 'ended'].includes(campaign.status)) return null;
  if (!reading) return campaign.status === 'running' ? { note: 'No reading yet.' } : null;
  if (campaign.pause_after_taps && reading.taps >= campaign.pause_after_taps && reading.downloads === 0) {
    return { act: true, note: `${plural(reading.taps, 'tap')} and 0 downloads. Think about a pause.` };
  }
  if (!campaign.stop) return null;
  const { after_spend: after, max_cost: most } = campaign.stop;
  if (reading.spend < after) return { note: `Too early to judge: ${dollars.format(reading.spend)} of ${dollars.format(after)}.` };
  if (reading.downloads === null) return { note: 'The downloads are not shown yet, so the cost is not known.' };
  if (reading.downloads && cents(reading.spend) <= reading.downloads * cents(most)) return { note: `Inside the limit of ${dollars.format(most)} for each download.` };
  return { act: true, note: `Over the limit of ${dollars.format(most)} for each download.` };
}

function alertsFor(plan, last, today, zone) {
  const alerts = [];
  const spent = spentIn([...last.values()]);
  const running = plan.campaigns.filter(row => row.status === 'running');
  const { cap, stop_at: stop, watch_at: watch, approval } = plan.money;
  if (approval !== 'approved' && (spent || running.length)) alerts.push(`This money is not approved, but ${spent ? `spending is ${dollars.format(spent)}` : 'a campaign is marked as running'}.`);
  if (stop !== undefined && spent >= stop) alerts.push(`Spending is ${dollars.format(spent)}. The stop amount is ${dollars.format(stop)}. ${running.length ? 'Pause every campaign now.' : 'No campaign is marked as running.'}`);
  else if (spent && spent >= cap) alerts.push(`Spending is ${dollars.format(spent)}. That reaches the limit of ${dollars.format(cap)}.`);
  else if (watch !== undefined && spent >= watch) alerts.push(`Spending is ${dollars.format(spent)}. Read it each day from ${dollars.format(watch)}.`);
  for (const row of running) {
    if (row.ends < today) alerts.push(`${row.name} ended on ${showDay(row.ends)}, but it is still marked as running.`);
    const used = last.get(row.id)?.spend ?? 0;
    if (row.cap !== undefined && used && used >= row.cap) alerts.push(`${row.name}: spending is ${dollars.format(used)}. That reaches its total budget of ${dollars.format(row.cap)}.`);
    const verdict = judgeCampaign(row, last.get(row.id));
    if (verdict?.act) alerts.push(`${row.name}: ${verdict.note}`);
    const since = last.has(row.id) ? dayIn(zone, Date.parse(last.get(row.id).at)) : row.starts;
    const age = Math.round((Date.parse(today) - Date.parse(since)) / 86400000);
    if (age > STALE_DAYS) alerts.push(`${row.name} has no new reading for ${age} days.`);
  }
  for (const row of plan.tasks) if (row.status === 'open' && row.date && row.date < today) alerts.push(`Late since ${showDay(row.date)}: ${row.title}`);
  return alerts;
}

function budgetBar(plan, spent) {
  const { cap, stop_at: stop, watch_at: watch } = plan.money;
  const at = value => cap ? Math.min(value / cap * 100, 100) : 0;
  const label = `${dollars.format(spent)} of ${dollars.format(cap)} spent`;
  const marks = [watch, stop].filter(value => value !== undefined).map(value => `<rect class="mark" x="${at(value).toFixed(2)}%" width="2" height="14"/>`).join('');
  const words = [`${label}.`, watch !== undefined && `Read it each day from ${dollars.format(watch)}.`, stop !== undefined && `Pause all at ${dollars.format(stop)}.`].filter(Boolean).join(' ');
  return `<svg role="img" aria-label="${escape(label)}" height="14"><rect class="track" width="100%" height="14" rx="6"/><rect class="fill" width="${spent ? Math.max(at(spent), 1).toFixed(2) : 0}%" height="14" rx="6"/>${marks}</svg><p class="note after">${escape(words)}${plan.money.approval === 'approved' ? '' : ' <strong>This money is not approved.</strong>'}</p>`;
}

function campaignTable(plan, last) {
  if (!plan.campaigns.length) return '<p class="empty">No campaign yet.</p>';
  const rows = plan.campaigns.map(row => {
    const reading = last.get(row.id);
    const verdict = judgeCampaign(row, reading);
    const about = [row.name === row.where ? '' : row.where, STATE_NAMES[row.status], row.daily !== undefined && `${dollars.format(row.daily)} a day`, row.cap !== undefined && `${dollars.format(row.cap)} in total`, row.bid && `bid ${row.bid}`, row.ends && `ends ${showDay(row.ends)}`].filter(Boolean).join(' · ');
    const cells = reading ? [dollars.format(reading.spend), reading.downloads === null ? '?' : number.format(reading.downloads), number.format(reading.taps), number.format(reading.views)] : ['–', '–', '–', '–'];
    return `<tr><th scope="row"><b>${escape(row.name)}</b><span class="note sub">${escape(about)}</span>${verdict ? `<span class="note sub">${escape(verdict.note)}</span>` : ''}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
  }).join('');
  return `<table class="ads"><thead><tr><th scope="col">Campaign</th><th scope="col">spent</th><th scope="col">downloads</th><th scope="col">taps</th><th scope="col">views</th></tr></thead><tbody>${rows}</tbody></table>${[...last.values()].some(row => row.downloads === null) ? '<p class="note after">A ? means the ad site does not show the downloads yet.</p>' : ''}`;
}

const start = (seen, action, channel = '') => `<form method="post" action="${PAGE}" class="admin-form"><input type="hidden" name="seen" value="${seen}"><input type="hidden" name="action" value="${action}">${channel && `<input type="hidden" name="channel" value="${channel}">`}`;
const field = (label, input) => `<label><span>${label}</span>${input}</label>`;
const drawer = (title, body) => body ? `<details class="admin-drawer"><summary>${title}</summary>${body}</details>` : '';
const list = rows => rows.length ? `<ul>${rows.map(row => `<li>${row}</li>`).join('')}</ul>` : '';

function taskList(plan, today, seen) {
  const open = plan.tasks.filter(row => row.status === 'open').sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
  if (!open.length) return '<p class="empty">No open task.</p>';
  return `<ul class="tasks">${open.map(row => `<li><div><b>${escape(row.title)}</b><span class="note sub">${row.date ? `${showDay(row.date)}${row.date < today ? ', late' : row.date === today ? ', today' : ''}` : 'No date'} · ${OWNER_NAMES[row.owner]}${row.note ? ` · ${escape(row.note)}` : ''}</span></div>${start(seen, 'task', plan.channel)}<input type="hidden" name="task" value="${escape(row.id)}"><button type="submit" aria-label="Mark done: ${escape(row.title)}">Done</button></form></li>`).join('')}</ul>`;
}

function forms({ plan, version, history }, last, seen) {
  const live = plan.campaigns.filter(row => !['draft', 'waiting'].includes(row.status));
  const reading = live.length ? `<p class="note after">Copy the totals since each campaign started. Leave a campaign empty to skip it. Leave downloads empty if the ad site does not show them.</p>${start(seen, 'reading', plan.channel)}${live.map(row => {
    const before = last.get(row.id);
    const input = (name, label, mode) => field(label, `<input type="text" name="${name}:${escape(row.id)}" inputmode="${mode}" autocomplete="off" placeholder="${before && before[name] !== null ? before[name] : ''}">`);
    return `<fieldset><legend>${escape(row.name)}</legend>${input('spend', 'Spent, $', 'decimal')}${input('views', 'Views', 'numeric')}${input('taps', 'Taps', 'numeric')}${input('downloads', 'Downloads', 'numeric')}</fieldset>`;
  }).join('')}<button type="submit">Save the reading</button></form>` : '';
  const change = plan.campaigns.length ? `<p class="note after">First make the change on the ad site. This form only records it.</p>${start(seen, 'campaign', plan.channel)}${field('Campaign', `<select name="campaign">${plan.campaigns.map(row => `<option value="${escape(row.id)}">${escape(row.name)}</option>`).join('')}</select>`)}${field('New status', `<select name="status"><option value="">No change</option>${CAMPAIGN_STATES.map(value => `<option value="${value}">${STATE_NAMES[value]}</option>`).join('')}</select>`)}${field('New daily budget, $ (empty for no change)', '<input type="text" name="daily" inputmode="decimal" autocomplete="off">')}<button type="submit">Record the change</button></form>` : '';
  const older = history.filter(row => row.version !== version);
  return [
    drawer('Add a reading', reading),
    drawer('Record a campaign change', change),
    drawer('Add a note or a decision', `${start(seen, 'note', plan.channel)}${field('Note', '<textarea name="note" rows="3" maxlength="1000" required></textarea>')}<button type="submit">Save the note</button></form>`),
    drawer('Restore an earlier version', older.length ? `<p class="note after">Use this to correct a mistake. The current version stays in the list.</p>${start(seen, 'restore', plan.channel)}${field('Version', `<select name="version">${older.map(row => `<option value="${row.version}">${row.version}. ${escape(row.change)} (${row.saved_at.slice(0, 16).replace('T', ' ')} UTC)</option>`).join('')}</select>`)}<button type="submit">Restore this version</button></form>` : ''),
  ].join('');
}

function reference(plan) {
  return [
    drawer('Why each campaign exists', list(plan.campaigns.filter(row => row.why || row.note).map(row => `<b>${escape(row.name)}.</b> ${escape([row.why, row.note].filter(Boolean).join(' '))}${row.keywords?.length ? ` <span class="note">Words: ${escape(row.keywords.join(', '))}.</span>` : ''}`))),
    drawer('Rules we follow', list(plan.rules.map(row => `<b>${escape(row.when)}</b> ${escape(row.then)}`))),
    drawer('Needs your approval first', list(plan.gated.map(row => `${escape(row.title)}${row.when ? ` <span class="note">${escape(row.when)}</span>` : ''}`))),
    drawer('Goals', list(plan.goal_checks.map(row => `${escape(row.label)}: <b>${number.format(row.now)} of ${number.format(row.target)}</b>${row.unit ? ` ${escape(row.unit)}` : ''}${row.as_of ? ` <span class="note">${row.as_of}</span>` : ''}`))),
    drawer('What the numbers say', list(plan.facts.map(row => `${escape(row.label)}: <b>${escape(row.value)}</b> <span class="note">${row.basis}, ${escape(row.source)}</span>`))),
    drawer('How it works', list(plan.learn.map(row => `<b>${escape(row.q)}</b> ${escape(row.a)}`))),
    drawer('Notes and decisions', list([...plan.decisions].reverse().map(row => `<b>${showDay(row.date)}</b> ${escape(row.text)}`))),
  ].join('');
}

function channelSection(saved, today, zone, seen) {
  const { plan } = saved;
  const last = latestReadings(plan);
  const spent = spentIn([...last.values()]);
  const idle = plan.state === 'running' && !plan.campaigns.some(row => row.status === 'running');
  const newest = [...last.values()].map(row => row.at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  const note = [plan.state_note, plan.resume_when && `Starts when: ${plan.resume_when}`, newest ? `Last reading ${showDay(dayIn(zone, Date.parse(newest)))}.` : 'No reading yet.'].filter(Boolean).join(' ');
  return `<section class="wide"><h2>${escape(plan.name)}: ${idle ? 'no campaign is running' : STATE_NAMES[plan.state].toLowerCase()}</h2><p class="note">${escape(note)}</p>${budgetBar(plan, spent)}${campaignTable(plan, last)}
${plan.links.length ? `<div class="bar-links">${plan.links.map(row => `<a class="pill" href="${escape(row.url)}" rel="noreferrer">${escape(row.label)}</a>`).join('')}</div>` : ''}
<h2 class="next">What happens next</h2>${taskList(plan, today, seen)}
${forms(saved, last, seen)}${reference(plan)}</section>`;
}

const importForm = seen => `<section class="wide"><h2>Move the plan</h2><p class="note">In the market research dashboard, open Ads and select <b>Copy the ads plan</b>. Paste it here. Readings, notes and finished tasks on this page stay.</p>
${seen ? `<div class="bar-links"><a class="pill" href="${PAGE}&amp;export=json">Download the ads plan (JSON)</a></div>` : ''}
${start(seen, 'import')}
${field('Ads plan (JSON)', '<textarea name="plans" rows="6" required spellcheck="false"></textarea>')}
<label class="check-row"><input type="checkbox" name="replace" value="yes"><span>Use the file where it is different. It can change limits, approval, campaigns, bids, dates, rules, approval items, open tasks and readings here.</span></label>
<button type="submit">Import the plan</button></form></section>`;

export async function renderAds({ request, env, nav, notice = '' }) {
  const zone = request.cf?.timezone;
  const today = dayIn(zone);
  const page = (body, status = 200) => ({ status, body: `<main>
<header><h1>NeuroNook ads</h1><p>This page records and guides. It does not change a campaign or spend money. Numbers come from readings that you or an agent save here.</p>${nav}${notice ? `<p class="notice" role="status">${escape(notice)}</p>` : ''}</header>
${body}
</main>` });
  if (!env.ADS_DB) return page('<section class="wide"><h2>Ads are not set up</h2><p class="note">Bind <code>ADS_DB</code> to see the ads here. See <code>docs/ads-dashboard.md</code>.</p></section>', 503);

  let saved;
  try {
    saved = await loadAds(env.ADS_DB);
  } catch (error) {
    console.error('ads read failed', error.message);
    return page('<section class="wide"><h2>The ads plan could not be read</h2><p class="note">Try again later. If this is a new setup, run <code>functions/ads-schema.sql</code> in the D1 console.</p></section>', 503);
  }
  if (!saved.length) return page(`<section class="wide"><h2>No ads plan yet</h2><p class="empty">Import the plan below to start.</p></section>${importForm('')}`);

  const seen = seenIn(saved);
  const readings = saved.flatMap(one => [...latestReadings(one.plan).values()]);
  const counted = readings.filter(row => row.downloads !== null);
  const downloads = sum(counted, 'downloads');
  const [approved, unapproved] = ['approved', 'not_approved'].map(state => saved.filter(one => one.plan.money.approval === state));
  const outside = spentIn(unapproved.flatMap(one => [...latestReadings(one.plan).values()]));
  const tiles = [
    [readings.length ? dollars.format(spentIn(readings)) : '–', outside ? `spent, and ${dollars.format(outside)} of it is not approved` : `spent of ${dollars.format(approved.reduce((total, one) => total + one.plan.money.cap, 0))} approved`],
    [counted.length ? number.format(downloads) : '–', counted.length < readings.length ? 'downloads (some are not shown yet)' : 'downloads from ads'],
    [downloads ? dollars.format(spentIn(counted) / downloads) : '–', 'for each download'],
    [readings.length ? number.format(sum(readings, 'taps')) : '–', 'taps'],
  ].map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('');
  const alerts = saved.flatMap(one => alertsFor(one.plan, latestReadings(one.plan), today, zone).map(alert => `<b>${escape(one.plan.name)}.</b> ${escape(alert)}`));
  return page(`<section class="wide"><div class="tiles">${tiles}</div></section>
<section class="wide"><h2>Needs attention now</h2>${list(alerts) || '<p class="empty">Nothing needs attention now.</p>'}</section>
${saved.map(one => channelSection(one, today, zone, seen)).join('\n')}
${importForm(seen)}`);
}
