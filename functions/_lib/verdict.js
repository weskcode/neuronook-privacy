// 2.394 is the two-sided 5% limit shared over the three pairs of a three-way test.
const CLEAR = 2.394;

export const rate = ({ views, taps }) => views ? taps / views : 0;

// Wilcoxon signed-rank test on the daily differences in tap rate. A day counts by its rank,
// so one burst of visits, however large, weighs no more than one day.
function clearlyBetter(days, one, other) {
  const gaps = days.filter(day => day[one].views && day[other].views)
    .map(day => rate(day[one]) - rate(day[other]))
    .filter(gap => gap !== 0);
  const ranks = gaps.map(gap => {
    const smaller = gaps.filter(each => Math.abs(each) < Math.abs(gap)).length;
    const same = gaps.filter(each => Math.abs(each) === Math.abs(gap)).length;
    return Math.sign(gap) * (smaller + (same + 1) / 2);
  });
  const sum = ranks.reduce((all, rank) => all + rank, 0);
  const spread = Math.sqrt(ranks.reduce((all, rank) => all + rank * rank, 0));
  return spread > 0 && sum / spread > CLEAR;
}

// The launch day is incomplete, so it is left out. A day counts only if every option was seen,
// so days with the counter off do not bring the decision closer. The decision uses only the days up to the
// first day that meets the plan: looking every day and stopping on a good one picks by luck.
export function judge(rows, { arms, viewsEach, days }, today) {
  const mine = rows.filter(row => arms.includes(row.name));
  const launch = mine.reduce((first, row) => row.day < first ? row.day : first, today);
  const byDay = new Map();
  for (const { day, kind, name, n } of mine) {
    if (day === launch || day >= today) continue;
    if (!byDay.has(day)) byDay.set(day, Object.fromEntries(arms.map(arm => [arm, { views: 0, taps: 0 }])));
    byDay.get(day)[name][kind === 'option' ? 'views' : 'taps'] += n;
  }
  const seen = [];
  const result = { state: 'waiting', daysDone: 0, least: 0 };
  for (const date of [...byDay.keys()].sort()) {
    seen.push(byDay.get(date));
    result.daysDone = seen.filter(day => arms.every(arm => day[arm].views)).length;
    result.least = Math.min(...arms.map(arm => seen.reduce((sum, day) => sum + day[arm].views, 0)));
    if (arms.length < 2 || result.daysDone < days || result.least < viewsEach) continue;
    const worse = arms.filter(arm => arms.some(other => clearlyBetter(seen, other, arm)));
    const keep = arms.filter(arm => !worse.includes(arm));
    return { ...result, state: keep.length === 1 ? 'winner' : 'tie', keep, worse, decided: date };
  }
  return result;
}
