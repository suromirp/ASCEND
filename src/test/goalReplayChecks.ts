// Judges a replay of `goalReplayKit.ts`: does the proposal say what Week shows, does the plan stay as agreed, and is the
// way to the goal and back sound. Each finding is one line of text under the name of its check.

import type { TrainingGoal } from '../models/goals';
import type { SessionTemplate } from '../models/training';
import { recoveryDaysFor } from '../data/goalKinds';
import { goalDetailsOf, goalKindOf } from '../engine/goals/goalLabels';
import { goalEndDay } from '../engine/goals/goalClosing';
import { trekDemandOf } from '../engine/goals/trekDay';
import { templateSport } from '../engine/history/sports';
import { isHardRun, isLegHeavyTemplate } from '../engine/planning/scheduler';
import { isMountainGoal } from '../engine/running/ladderRaces';
import { isHike } from '../engine/running/ladderHikes';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { PACE, type Added, type Level, type Replay } from './goalReplayKit';
import { compareRows, type Change, type Row } from './goalReplayRows';

export type Findings = Record<string, string[]>;

const short = (id: string) => id.replace('tpl_', '');
const REST_NAME = 'Rustdag';

/** Every change of a training between the plan before and after Akkoord that the sheet does not name, or names wrong. */
function sheetFaults(a: Added, templates: Map<string, SessionTemplate>): string[] {
  const { sheet } = a;
  // The light start with strength gives a training another name.
  const bare = (n: string) => n.replace(' (zwaar)', '');
  const name = (r: Row) => (r.rest ? REST_NAME : bare(templates.get(r.template)!.name));
  const near = new Map(sheet.near.map((m) => [m.sessionId, m]));
  const said = (r: Row, words: string) => sheet.later.some((l) => bare(l.name) === name(r) && l.lines.some((x) => bare(x).includes(words)));
  const out: string[] = [];
  for (const c of compareRows('', a.before, a.after)) {
    const row = (c.was ?? c.now)!;
    if (row.rest && (!c.now || c.now.rest)) continue;
    const m = near.get(row.id);
    const label = `${c.what} ${short(row.template)}${c.now && c.now.template !== row.template ? ` to ${short(c.now.template)}` : ''}`;
    if (c.what === 'gone' && !m && !said(row, 'vervalt')) out.push(`${label} not named`);
    // An empty day is no change to read: a training that makes way for it goes, one that takes its place comes.
    if (c.was?.rest) {
      if (m?.action !== 'add' && !said(row, 'komt erbij')) out.push(`${label} not named`);
      continue;
    }
    if (c.now?.rest) {
      if (m?.action !== 'remove' && !said(row, 'vervalt')) out.push(`${label} not named`);
      continue;
    }
    if (c.what === 'swapped') {
      if (m ? bare(m.newName ?? '') !== name(c.now!) : !said(row, `wordt ${name(c.now!)}`)) out.push(`${label} not named`);
      if (m?.minutes !== undefined && m.minutes !== c.now!.minutes) out.push(`${label} other minutes: says ${m.minutes}, Week ${c.now!.minutes}`);
    }
    if (c.what === 'moved') {
      if (m ? m.to !== c.now!.date : sheet.counts === '' && !sheet.later.some((l) => bare(l.name) === name(row))) out.push(`${label} not named`);
      if (m?.minutes !== undefined && m.minutes !== c.now!.minutes) out.push(`${label} other minutes: says ${m.minutes}, Week ${c.now!.minutes}`);
    }
    if (c.now && c.was && c.now.template === c.was.template && c.now.minutes !== c.was.minutes && m?.minutes !== c.now.minutes && !sheet.lengths.some((l) => bare(l).startsWith(name(row)))) out.push(`minutes ${short(row.template)} ${c.was.minutes} to ${c.now.minutes} not named`);
    if (c.what === 'new' && !sheet.near.some((x) => x.action === 'add' && x.to === row.date && bare(x.name) === name(row)) && !said(row, 'komt erbij')) out.push(`${label} not named`);
  }
  // The other way round: a line of the near weeks that is not so in Week.
  const [was, now] = [new Map(a.before.map((r) => [r.id, r])), a.after];
  for (const m of sheet.near) {
    if (!m.to || m.action === 'remove' || m.action === 'mark') continue;
    const there = now.filter((r) => r.date === m.to && name(r) === bare(m.newName ?? m.name));
    if (there.length === 0) out.push(`${m.action} ${m.newName ?? m.name} is not in Week on that day`);
    else if (m.minutes !== undefined && !there.some((r) => r.minutes === m.minutes)) out.push(`${m.action} ${m.newName ?? m.name}: says ${m.minutes}, Week ${there[0].minutes}`);
  }
  // "Lange duurloop op zo 10 januari: 85 naar 75 minuten".
  for (const line of sheet.lengths) {
    const said = /^(.+) op \w\w (\d+) \w+: (\d+) naar (\d+) minuten$/.exec(line);
    if (!said) continue;
    const [, who, dom, from, to] = said;
    const found = now.some((r) => name(r) === bare(who) && Number(r.date.slice(8)) === Number(dom) && r.minutes === Number(to) && (was.get(r.id)?.minutes ?? Number(from)) === Number(from));
    if (!found) out.push(`length line is not so: ${line}`);
  }
  return out;
}

/** The form, the start or the proposal says that this goal comes too soon or that the longest training stays short. */
const saysTooSoon = (a: Added): boolean => !!a.warning || a.sheet.notes.some((n) => /te kort|weinig|te vroeg|wandel/i.test(n));

interface Event { goal: TrainingGoal; start: string; end: string; race: boolean; trek: boolean }

export function judge(r: Pick<Replay, 'added' | 'day' | 'closed' | 'life' | 'offered' | 'breaks' | 'asked' | 'changes' | 'before' | 'done' | 'goals' | 'said'>, templates: Map<string, SessionTemplate>, level: Level): Findings {
  const out: Findings = {};
  const add = (check: string, line: string) => { (out[check] ??= []).push(line); };
  const t = (row: Row) => templates.get(row.template)!;
  const isRun = (row: Row) => templateSport(t(row)) === 'running';
  const legs = (row: Row) => t(row).type === 'strength' && isLegHeavyTemplate(t(row));
  const hard = (row: Row) => isHardRun(t(row));

  for (const a of r.added) {
    sheetFaults(a, templates).forEach((x) => add('sheet', x));
    a.cards.forEach((c) => add('second card', c.rule));
    a.undone.forEach((x) => add('undo', x));
    const other = a.noBuildUp ? compareRows('', a.before, a.after).filter((c) => c.what === 'minutes') : [];
    if (other.length > 0) add('no build-up but other lengths', `${other.length} trainings`);
    if (a.status !== 'applied' && a.status !== 'unchanged') add('akkoord', a.status);
  }
  // The question of the weekly plan comes with the first opening after Akkoord.
  const firstDay = r.asked[0]?.day;
  if (firstDay === r.day) for (const title of new Set(r.asked.filter((q) => q.day === firstDay && q.rule === 'planner').map((q) => q.title))) add('second card', title);
  for (const a of r.closed) {
    sheetFaults(a, templates).forEach((x) => add('sheet of closing', x));
    a.cards.forEach((c) => add('second card after closing', c.rule));
    a.undone.forEach((x) => add('undo of closing', x));
  }
  for (const a of r.life) {
    // Said in words: a quarter shorter after an illness, and the missed training that comes back in the calmer week.
    const inWords = (x: string) => (a.sheet.issue.startsWith('Weer beter') && x.startsWith('minutes')) || (a.sheet.notes.some((n) => n.includes('deed je niet: die komt op')) && x.startsWith('new'));
    sheetFaults(a, templates).filter((x) => !inWords(x)).forEach((x) => add('sheet of a break', `${a.sheet.issue}: ${x}`));
    a.undone.forEach((x) => add('undo of a break', `${a.sheet.issue}: ${x}`));
    if (a.status !== 'applied' && a.status !== 'unchanged') add('akkoord on a break', a.status);
  }
  // Without a goal the lengths follow what you trained (2026-10-31-no-goal-minutes-in-planning.md), and the short
  // strength training of a beginner grows once the start weeks are over (2026-12-24-the-plan-never-changes-unasked.md).
  const dated = r.goals.some((g) => g.targetDate);
  const agreed = (c: Change) => c.what === 'minutes' && (!dated || (t(c.was!).type === 'strength' && c.was!.minutes < 30 && c.now!.minutes === c.was!.minutes + 10));
  for (const c of r.changes) if (!(c.was ?? c.now)!.rest && !agreed(c)) add('unasked', `${c.day} ${c.what} ${c.was ? `${c.was.date} ${short(c.was.template)} ${c.was.minutes}` : ''} > ${c.now ? `${c.now.date} ${short(c.now.template)} ${c.now.minutes}` : ''}`);

  const events: Event[] = r.goals.flatMap((goal) => (goal.targetDate ? [{ goal, start: goal.targetDate, end: goalEndDay(goal) ?? goal.targetDate, race: goalKindOf(goal) === 'run_race', trek: isMountainGoal(goal) }] : [])).sort((a, b) => a.start.localeCompare(b.start));
  const during = (day: string) => events.some((e) => day >= e.start && day <= e.end);
  const done = r.done.filter((x) => !during(x.date));
  const on = (day: string) => r.done.filter((x) => x.date === day);
  const between = (from: string, to: string) => done.filter((x) => x.date >= from && x.date <= to);
  const sum = (rows: Row[]) => rows.reduce((n, x) => n + x.minutes, 0);
  const longest = (rows: Row[]) => Math.max(0, ...rows.map((x) => x.minutes));

  // The weeks one by one.
  const first = r.done.length ? mondayOfWeek(r.done[0].date) : '';
  const last = r.done.at(-1)?.date ?? '';
  const weeks: string[] = [];
  for (let w = first; w && w <= last; w = addDays(w, 7)) weeks.push(w);
  weeks.forEach((w, i) => {
    const rows = between(w, addDays(w, 6));
    if (new Set(rows.map((x) => x.date)).size === 7) add('no rest day', w);
    for (const day of new Set(rows.map((x) => x.date))) if (rows.filter((x) => x.date === day).length > 2) add('three trainings on a day', day);
    if (i === 0) return;
    const earlier = (pick: (x: Row) => boolean) => longest([...r.before, ...done].filter((x) => x.date >= addDays(w, -56) && x.date < w && pick(x)));
    const run = longest(rows.filter(isRun));
    const runWas = earlier((x) => isRun(x) || isHike(x.template));
    if (runWas > 0 && run > runWas * 1.21 && run - runWas > 10) add('run jump', `${w} ${runWas} to ${run}`);
    // The first hike of a plan is walking after weeks of running: two hours is an ordinary start, a longer one has to be said.
    const firstHike = !done.some((x) => x.date < w && isHike(x.template));
    const told = r.added.some((a) => a.sheet.notes.some((n) => n.includes('Is dat te veel ineens')));
    const hike = longest(rows.filter((x) => isHike(x.template)));
    const hikeWas = earlier((x) => isRun(x) || isHike(x.template));
    if (hikeWas > 0 && hike > hikeWas * 1.35 && hike - hikeWas > 30 && !(firstHike && (told || hike <= 120))) add('hike jump', `${w} ${hikeWas} to ${hike}`);
    const all = [...r.before, ...done];
    const busiest = Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => sum(all.filter((x) => x.date >= addDays(w, -7 * n) && x.date <= addDays(w, -7 * n + 6)))));
    if (i > 1 && sum(rows) > busiest * 1.3 && sum(rows) - busiest > 60) add('week jump', `${w} ${busiest} to ${sum(rows)}`);
  });
  // Never more than a step above the longest run of the past 30 days, and short when those days hold none.
  // The first month is measured against what you said at the start, and hours of hiking make 45 minutes no leap.
  const all = [...r.before, ...r.done];
  const runs = all.filter(isRun);
  for (const row of done.filter((x) => isRun(x) && x.template !== 'tpl_test_run' && !x.template.startsWith('tpl_walk'))) {
    const earlier = runs.filter((x) => x.date < row.date);
    const month = Math.max(longest(earlier.filter((x) => x.date >= addDays(row.date, -30))), row.date <= addDays(r.day, 30) ? r.said ?? 0 : 0);
    if (!earlier.some((x) => x.date < addDays(row.date, -30)) || (row.minutes <= 50 && all.some((x) => isHike(x.template) && x.minutes >= 90 && x.date >= addDays(row.date, -30) && x.date < row.date))) continue;
    if (row.minutes > (month > 0 ? Math.max(month * 1.1 + 2.5, month + 5) : 45)) add('run past the month', `${row.date} ${short(row.template)} ${month} to ${row.minutes}`);
  }
  for (const row of done) {
    const next = on(addDays(row.date, 1)).filter((x) => !during(x.date));
    const same = done.filter((x) => x.date === row.date && x.id !== row.id);
    if (legs(row)) for (const x of [...next, ...same]) if (legs(x) || hard(x)) add('heavy legs close', `${row.date} ${short(row.template)} then ${short(x.template)}`);
    if (row.template === 'tpl_long_run' && row.minutes >= 60) for (const x of next) if (hard(x)) add('hard run after long run', `${row.date} ${row.minutes} then ${short(x.template)}`);
    if (row.template === 'tpl_long_run') for (const x of next) if (x.template === 'tpl_test_run') add('test after long run', `${row.date} ${row.minutes}`);
    if (hard(row)) for (const x of next) if (hard(x)) add('hard runs in a row', `${row.date} ${short(row.template)} then ${short(x.template)}`);
  }

  const warned = (goal: TrainingGoal) => r.added.some((a) => a.goal?.id === goal.id && saysTooSoon(a));

  // A break: nothing stands on a holiday, and the way back is calm.
  for (const b of r.breaks.filter((x) => x.off)) {
    const back = addDays(b.end, 1);
    const length = daysBetween(b.start, back);
    if (b.what === 'away') for (const x of done.filter((x) => x.date >= b.start && x.date <= b.end)) add('training on a holiday', `${x.date} ${short(x.template)}`);
    if (length < 7 || events.some((e) => back >= addDays(e.start, -7) && back <= addDays(e.end, 14))) continue;
    if (b.what !== 'ill' && length >= 10 && !r.offered.some((d) => d >= back && d <= addDays(back, 4))) add('no calm return offered', `${b.what} ${length} days, back ${back}`);
    // Who says no to the calmer return keeps the week as it was.
    if (b.what !== 'ill' && !r.life.some((a) => a.sheet.issue.startsWith('Rustiger instap') && a.before.length > 0)) continue;
    const before = [...r.before, ...done].filter((x) => x.date >= addDays(b.start, -28) && x.date < b.start);
    const week = between(back, addDays(back, 6));
    if (longest(week.filter(isRun)) > longest(before.filter(isRun)) * 0.9 && longest(week.filter(isRun)) > 45) add('long run right after a break', `${b.what} ${length} days, ${longest(before.filter(isRun))} then ${longest(week.filter(isRun))}`);
    for (const x of between(back, addDays(back, 1))) if (hard(x) || (legs(x) && x.minutes > 60)) add('heavy right after a break', `${b.what} ${length} days, +${daysBetween(b.end, x.date)} ${short(x.template)} ${x.minutes}`);
  }

  // Each goal: the way to it, its day and the days after it.
  for (const e of events) {
    const tag = goalKindOf(e.goal) ?? '';
    const inside = r.done.filter((x) => x.date >= e.start && x.date <= e.end);
    if (e.race && !inside.some((x) => x.template === 'tpl_race')) add('no race on its day', `${tag} ${inside.map((x) => short(x.template)).join()}`);
    for (const x of inside) if (x.template !== 'tpl_race' && (e.race || e.trek)) add('training on the day', `${tag} +${daysBetween(e.start, x.date)} ${short(x.template)} ${x.minutes}`);
    // A race you follow only (Verkenning) is a training: no taper and no build-up of its own.
    if ((!e.race && !e.trek) || e.goal.priority === 'verkenning') continue;
    const before = (x: Row) => `-${daysBetween(x.date, e.start)} ${short(x.template)} ${x.minutes}`;
    for (const x of on(addDays(e.start, -1)).filter((x) => !during(x.date))) if (x.minutes > 30) add('the day before', `${tag} ${short(x.template)} ${x.minutes}`);
    for (const x of between(addDays(e.start, -3), addDays(e.start, -2))) if (legs(x) || hard(x) || (x.minutes > 60 && t(x).type !== 'strength')) add('heavy just before', `${tag} ${before(x)}`);
    for (const x of between(addDays(e.start, -6), addDays(e.start, -4))) if ((legs(x) && x.minutes > 45) || ((isRun(x) || isHike(x.template)) && x.minutes > 90 && x.minutes > longest(between(addDays(e.start, -70), addDays(e.start, -8))) * 0.67)) add('heavy in the last week', `${tag} ${before(x)}`);
    const lastWeek = sum(between(addDays(e.start, -7), addDays(e.start, -1)));
    const peak = Math.max(...[2, 3, 4, 5].map((n) => sum(between(addDays(e.start, -7 * n), addDays(e.start, -7 * n + 6)))));
    // Five kilometres asks for a few quiet days only, and with too little time there is no week to come down from.
    const tapers = e.goal.priority !== 'voortop' && goalDetailsOf(e.goal).variant !== '5k' && !warned(e.goal);
    if (tapers && peak > 120 && lastWeek > peak * 0.8) add('no taper', `${tag} ${lastWeek} of ${peak}`);
    const recovery = recoveryDaysFor(goalKindOf(e.goal)!, goalDetailsOf(e.goal)).value;
    for (const x of between(addDays(e.end, 1), addDays(e.end, Math.max(2, recovery)))) {
      const day = daysBetween(e.end, x.date);
      const line = `${tag} +${day} ${short(x.template)} ${x.minutes}`;
      if (day <= 2 && x.minutes > 30 && t(x).type !== 'recovery') add('first two days after', line);
      // Short leg strength may come back on the third day (2026-10-26-planning-with-labels.md).
      else if ((legs(x) && x.minutes > 45) || hard(x) || x.minutes > 60) add('heavy in the recovery', line);
    }
  }

  // Ready for it, or told that it is not.
  for (const a of r.added) {
    if (!a.goal?.targetDate) continue;
    const e = events.find((x) => x.goal.id === a.goal!.id);
    if (!e || (!e.race && !e.trek)) continue;
    const before = done.filter((x) => x.date < e.start);
    const reached = e.race ? Math.max(longest(before.filter(isRun)), a.longest ?? 0) / PACE[level] / (goalDetailsOf(e.goal).distanceKm ?? 10) : longest(before.filter((x) => isHike(x.template) || x.template === 'tpl_long_run')) / (trekDemandOf(e.goal)?.hike.minutes ?? 240);
    // Three hours is the longest run of any plan, so a slow marathon never reaches its share.
    const enough = e.race && longest(before.filter(isRun)) >= 170;
    if (reached < 0.6 && !enough && !saysTooSoon(a) && !r.life.some((l) => l.sheet.notes.some((n) => n.startsWith(`${e.goal.name}: `) && n.includes('Dat is weinig')))) add('not ready and not told', `${goalKindOf(e.goal)} longest ${Math.round(reached * 100)}%`);
  }
  return out;
}
