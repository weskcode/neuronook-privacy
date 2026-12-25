export const CHANNELS = ['apple', 'meta', 'tiktok'];
export const CAMPAIGN_STATES = ['running', 'paused', 'draft', 'waiting', 'ended'];
const PLAN_STATES = ['running', 'hold', 'draft', 'waiting', 'ended'];
const OWNERS = ['wes', 'agent'];
const MOMENT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;

export class PlanError extends Error {}

const need = (ok, message) => { if (!ok) throw new PlanError(message); };
export const isDay = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const isAmount = value => Number.isFinite(value) && value >= 0 && value <= 1e9;
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isMoment = value => typeof value === 'string' && MOMENT.test(value) && isDay(value.slice(0, 10)) && !Number.isNaN(Date.parse(value));
const isMissing = value => value === undefined || value === null || value === '';

const text = (max = 600) => [value => typeof value === 'string' && value.trim() !== '' && value.length <= max, `text of 1 to ${max} characters`];
const oneOf = (...values) => [value => values.includes(value), `one of: ${values.join(', ')}`];
const day = [isDay, 'a date such as 2026-01-31'];
const amount = [isAmount, 'a number that is 0 or more'];
const count = [isCount, 'a whole number that is 0 or more'];
const moment = [isMoment, 'a time with a time zone'];
const texts = [value => Array.isArray(value) && value.length <= 200 && value.every(text(200)[0]), 'a list of short texts'];
const link = [value => {
  if (typeof value !== 'string' || value.length > 500 || !value.startsWith('https://')) return false;
  try { return Boolean(new URL(value)); } catch { return false; }
}, 'a link that starts with https://'];

const maybe = rule => ({ rule, optional: true });

function pick(source, fields, where) {
  need(source && typeof source === 'object' && !Array.isArray(source), `${where} must be an object.`);
  const kept = {};
  for (const [name, field] of Object.entries(fields)) {
    const { rule: [allowed, wanted], optional } = Array.isArray(field) ? { rule: field } : field;
    const value = source[name];
    if (optional && isMissing(value)) continue;
    need(allowed(value), `${where}: "${name}" must be ${wanted}.`);
    kept[name] = value;
  }
  return kept;
}

const LISTS = {
  goal_checks: { id: text(60), label: text(), now: amount, target: amount, unit: maybe(text(40)), as_of: maybe(day) },
  rules: { when: text(), then: text(), owner: maybe(oneOf(...OWNERS)) },
  gated: { title: text(), when: maybe(text()) },
  decisions: { date: day, text: text(1000), by: maybe(text(60)) },
  facts: { label: text(), value: text(), basis: oneOf('measured', 'benchmark', 'guess'), source: text() },
  learn: { q: text(), a: text(2000) },
  links: { label: text(200), url: link },
};

function rowsOf(plan, name) {
  need(Array.isArray(plan[name]) && plan[name].length <= 1000, `"${name}" must be a list of at most 1,000 rows.`);
  return plan[name];
}

function unique(rows, what) {
  need(new Set(rows.map(row => row.id)).size === rows.length, `Two ${what} have the same id.`);
}

function cleanCampaign(row) {
  const kept = pick(row, {
    id: text(60), name: text(200), status: oneOf(...CAMPAIGN_STATES), where: maybe(text(200)), daily: maybe(amount), cap: maybe(amount),
    bid: maybe(text(200)), starts: maybe(day), ends: maybe(day), why: maybe(text(1000)), keywords: maybe(texts),
    pause_after_taps: maybe([value => isCount(value) && value > 0, 'a whole number above 0']), note: maybe(text(1000)), missing: maybe(texts),
  }, `Campaign ${row?.id ?? ''}`.trim());
  need(/^[a-z0-9_-]+$/i.test(kept.id), 'A campaign id can hold only letters, digits, - and _.');
  if (!isMissing(row.stop)) kept.stop = pick(row.stop, { after_spend: amount, max_cost: amount }, `Campaign ${kept.id}, stop`);
  need(kept.status !== 'running' || ((kept.daily !== undefined || kept.cap !== undefined) && kept.starts && kept.ends && kept.starts <= kept.ends),
    `Campaign ${kept.id} runs, so it needs a daily or total budget, a start and an end.`);
  return kept;
}

function cleanReadings(rows, campaigns) {
  const names = new Map(campaigns.map(row => [row.id, row.name]));
  const readings = rows.map(row => {
    const kept = pick(row, {
      at: moment, campaign: text(60), spend: amount, views: count, taps: count, source: text(), read_by: maybe(text(60)), label: maybe(text(60)),
    }, 'A reading');
    need(names.has(kept.campaign), `A reading names an unknown campaign: ${kept.campaign}.`);
    need(row.downloads === null || isCount(row.downloads), `The ${kept.campaign} reading needs a whole number of downloads, or null when they are not shown yet.`);
    return { ...kept, downloads: row.downloads };
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const last = new Map();
  for (const row of readings) {
    const before = last.get(row.campaign);
    if (before) {
      const lower = ['spend', 'views', 'taps'].find(name => row[name] < before[name]);
      need(!lower, `${names.get(row.campaign)}: ${lower} went down from ${before[lower]} to ${row[lower]}. Type the total since the campaign started.`);
      need(before.downloads === null || row.downloads !== null, `${names.get(row.campaign)}: type the downloads. An earlier reading already had ${before.downloads}.`);
      need(before.downloads === null || row.downloads >= before.downloads, `${names.get(row.campaign)}: downloads went down from ${before.downloads} to ${row.downloads}. Type the total since the campaign started.`);
      need(Date.parse(before.at) !== Date.parse(row.at), `${names.get(row.campaign)} has two readings at ${row.at}.`);
    }
    last.set(row.campaign, row);
  }
  return readings;
}

export function cleanPlan(plan) {
  need(plan && typeof plan === 'object' && !Array.isArray(plan), 'A plan must be one JSON object.');
  need(plan.version === 1, 'The plan version must be 1.');
  const kept = {
    version: 1,
    ...pick(plan, {
      channel: oneOf(...CHANNELS), name: text(60), state: oneOf(...PLAN_STATES), state_note: maybe(text(1000)), resume_when: maybe(text(1000)), updated: day,
    }, 'The plan'),
    window: pick(plan.window, { from: day, to: day }, 'The window'),
    money: pick(plan.money, {
      currency: oneOf('USD'), cap: amount, stop_at: maybe(amount), watch_at: maybe(amount), approval: oneOf('approved', 'not_approved'), note: maybe(text(1000)),
    }, 'The money'),
  };
  need(kept.window.from <= kept.window.to, 'The window ends before it starts.');
  need([kept.money.stop_at, kept.money.watch_at].every(value => value === undefined || value <= kept.money.cap), 'The stop and watch amounts must not pass the limit.');
  kept.campaigns = rowsOf(plan, 'campaigns').map(cleanCampaign);
  unique(kept.campaigns, 'campaigns');
  kept.readings = cleanReadings(rowsOf(plan, 'readings'), kept.campaigns);
  kept.tasks = rowsOf(plan, 'tasks').map(row => ({
    ...pick(row, { id: text(60), title: text(), owner: oneOf(...OWNERS), status: oneOf('open', 'done'), note: maybe(text(1000)) }, `Task ${row?.id ?? ''}`.trim()),
    date: isMissing(row.date) ? '' : pick(row, { date: day }, `Task ${row.id}`).date,
  }));
  unique(kept.tasks, 'tasks');
  for (const [name, fields] of Object.entries(LISTS)) kept[name] = rowsOf(plan, name).map(row => pick(row, fields, `A row in "${name}"`));
  return kept;
}

export function latestReadings(plan) {
  return new Map(plan.readings.map(row => [row.campaign, row]));
}

export function mergePlan(stored, incoming) {
  const readingKey = row => `${row.campaign} ${Date.parse(row.at)}`;
  const decisionKey = row => `${row.date} ${row.text}`;
  const newReadings = new Set(incoming.readings.map(readingKey));
  const newDecisions = new Set(incoming.decisions.map(decisionKey));
  const done = new Set(stored.tasks.filter(row => row.status === 'done').map(row => row.id));
  return cleanPlan({
    ...incoming,
    readings: [...incoming.readings, ...stored.readings.filter(row => !newReadings.has(readingKey(row)))],
    decisions: [...incoming.decisions, ...stored.decisions.filter(row => !newDecisions.has(decisionKey(row)))].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0),
    tasks: incoming.tasks.map(row => done.has(row.id) ? { ...row, status: 'done' } : row),
  });
}

export function planDifferences(stored, incoming) {
  const found = [];
  const compare = (label, before, after) => { if (before !== after) found.push(`${label}: ${before ?? 'none'} here, ${after ?? 'none'} in the file`); };
  if (incoming.updated < stored.updated) found.push(`${stored.name} was updated ${stored.updated} here, ${incoming.updated} in the file`);
  compare(`${stored.name} state`, stored.state, incoming.state);
  for (const key of ['cap', 'stop_at', 'watch_at']) compare(`${stored.name} ${key}`, stored.money[key], incoming.money[key]);
  const next = new Map(incoming.campaigns.map(row => [row.id, row]));
  for (const row of stored.campaigns) {
    const after = next.get(row.id);
    if (!after) { found.push(`${row.name} is not in the file`); continue; }
    compare(`${row.name} status`, row.status, after.status);
    compare(`${row.name} daily budget`, row.daily, after.daily);
    compare(`${row.name} total budget`, row.cap, after.cap);
  }
  return found;
}
