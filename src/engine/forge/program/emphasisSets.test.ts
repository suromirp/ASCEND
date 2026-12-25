// A group on Meer gets no fewer sets than without the emphasis or in the running block, over every emphasis, number of
// days and length of a training. Where the time does not allow it the week says so.
import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import { weekValue } from '../muscles/muscleBudget';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, legsComeBack, presentBlock, resolveLayout, type DraftContext, type StrengthBlockDraft } from './strengthBlockDraft';
import { HALF_SET } from './fillWeek';
import { acceptOn, initialConcept } from './strengthBlockWizard/wizardConcept';
import { layoutOfKinds } from './blockLayout';
import { FOCUS_LEVEL_GROUPS, type FocusLevels } from './strengthSettings/focusLevels';
import type { StrengthAim } from './strengthSettings/strengthChoices';
import { groupMuscles, weekFromRules, type RunDay, type WeekFromRules } from './weekFromRules';

const AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'fitheid', 'lopen_bergen'];
const DAYS = [2, 3, 4, 5];
const MINUTES = [30, 45, 60, 75, 90];
const RUNS: RunDay[][] = [[], [{ weekday: 1, kind: 'interval' }, { weekday: 6, kind: 'lang' }]];
const EPS = 1e-9;
const slotsOf = (w: WeekFromRules) => w.days.map((d) => d.slots);
const more = (levels: FocusLevels) => FOCUS_LEVEL_GROUPS.filter((g) => levels[g] === 'meer');
const CHOICES: FocusLevels[] = [
  ...FOCUS_LEVEL_GROUPS.map((g) => ({ [g]: 'meer' }) as FocusLevels),
  { rug: 'meer', armen: 'meer' }, { borst: 'meer', schouders: 'meer' }, { rug: 'onderhouden', armen: 'meer' },
];

// The muscles on Meer below what they had, and what the week says about it.
function check(w: WeekFromRules, levels: FocusLevels, before: Partial<Record<MuscleGroup, number>>[]) {
  const muscles = new Set(more(levels).filter((g) => w.plan?.levels[g] === 'meer').flatMap((g) => [...groupMuscles(g)]));
  const below = [...muscles].filter((m) => before.some((b) => w.week[m] < (b[m] ?? 0) - EPS));
  return { muscles, below, said: w.less.map((x) => x.muscle) };
}

describe('a group on Meer', () => {
  it('never gets fewer sets than without it, or than in a running block with another emphasis', () => {
    let checked = 0;
    const fewer: string[] = [];
    const silent: string[] = [];
    for (const aim of AIMS) for (const days of DAYS) for (const minutes of MINUTES) for (const runs of RUNS) {
      const week = (levels: FocusLevels, running?: WeekFromRules) => weekFromRules({ aim, days, minutes, layout: 'auto', levels, runs, ...(running ? { running: slotsOf(running) } : {}) });
      const olds = CHOICES.map((levels) => week(levels));
      CHOICES.forEach((levels, i) => {
        const normal = week(Object.fromEntries(Object.entries(levels).filter(([, l]) => l !== 'meer')));
        const key = `${aim} ${days}x${minutes} ${runs.length} loop ${JSON.stringify(levels)}`;
        const alone = check(olds[i], levels, [normal.week]);
        if (alone.below.length > 0) fewer.push(key);
        olds.forEach((old, j) => {
          if (i === j) return;
          const now = check(week(levels, old), levels, [normal.week, old.week]);
          checked += now.muscles.size > 0 ? 1 : 0;
          if (now.below.length > 0) fewer.push(`${key} na ${JSON.stringify(CHOICES[j])}`);
          if (now.below.sort().join() !== now.said.sort().join()) silent.push(key);
        });
      });
    }
    expect(checked).toBeGreaterThan(5000);
    expect(silent).toEqual([]);
    // Two groups at once in half an hour: together they do not get what each had alone.
    // Arms on Meer with the back on Onderhouden: the biceps loses the help of the pulls, and the others stand at what they need.
    expect(fewer.filter((k) => !/ 5x30 .*"meer".*"meer"} na /.test(k) && !/ (2x90|3x45|5x30) .*"rug":"onderhouden","armen":"meer"} na /.test(k))).toEqual([]);
    expect(fewer.length).toBeLessThanOrEqual(15);
  }, 300_000);

  it('with fewer days or minutes than now it says exactly which muscles get less', () => {
    let less = 0;
    for (const aim of AIMS) for (const from of CHOICES) for (const levels of CHOICES) {
      const old = weekFromRules({ aim, days: 5, minutes: 75, layout: 'auto', levels: from });
      for (const [days, minutes] of [[2, 45], [3, 60], [4, 30]]) {
        const w = weekFromRules({ aim, days, minutes, layout: 'auto', levels, running: slotsOf(old) });
        const normal = weekFromRules({ aim, days, minutes, layout: 'auto', levels: Object.fromEntries(Object.entries(levels).filter(([, l]) => l !== 'meer')) });
        const { below, said } = check(w, levels, [normal.week, old.week]);
        expect(said.sort(), `${aim} ${days}x${minutes} ${JSON.stringify(levels)}`).toEqual(below.sort());
        less += below.length > 0 ? 1 : 0;
        for (const d of w.days) expect(d.minutes).toBeLessThanOrEqual(minutes);
      }
    }
    expect(less).toBeGreaterThan(10);
  }, 120_000);

  it('from back to arms, four trainings of an hour: biceps keep their sets, on days that Akkoord stores too', () => {
    const base: StrengthBlockDraft = { aim: 'hypertrofie', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
    const old = draftPreview(base).week;
    const ctx: DraftContext = { running: slotsOf(old) };
    const arms = { ...base, levels: { armen: 'meer' } as FocusLevels };
    const { week, lines } = draftPreview(arms, ctx);
    expect(old.week.biceps).toBe(11.5);
    expect(week.week.biceps).toBeGreaterThanOrEqual(11.5);
    expect(weekValue(slotsOf(week)).biceps).toBe(week.week.biceps);
    expect(resolveLayout(arms, ctx)).toBe(layoutOfKinds(week.asked));
    expect(lines.every((l) => l.fewer === undefined)).toBe(true);
  });

  it('the wizard says it in words, and a target of your own goes before the running block', () => {
    const base: StrengthBlockDraft = { aim: 'fitheid', days: 5, layout: 'auto', minutes: 75, weeks: 8, levels: { rug: 'meer' } };
    const ctx: DraftContext = { running: slotsOf(draftPreview(base).week) };
    const small = { ...base, days: 3, minutes: 45, levels: { armen: 'meer' } as FocusLevels };
    const arms = draftPreview(small, ctx).lines.find((l) => l.group === 'armen');
    expect(arms?.fewer).toMatch(/^Biceps [\d,]+ sets per week \((laatste blok|zonder nadruk) [\d,]+\)(, triceps [\d,]+ sets \(.*\))?, met de grote oefeningen meegeteld\. Meer past niet in deze (tijd|trainingen)\.$/);
    expect(draftPreview(small, { ...ctx, own: { biceps: 3, triceps: 3 } }).week.less).toEqual([]);
  });

  // The same object each time, so a week without a running block is worked out once.
  const OWN: NonNullable<DraftContext['own']>[] = [{}, { chest: 8 }];
  const ALONE = RUNS.map((runs) => OWN.map((own): DraftContext => ({ runs, own })));
  // Every emphasis after every other one, with the trainings of the first as the running block.
  const switches = function* () {
    for (const aim of AIMS) for (const days of DAYS) for (const minutes of [45, 60, 90]) for (const runs of RUNS) {
      for (const from of CHOICES) for (const levels of CHOICES) {
        if (from === levels) continue;
        const base: StrengthBlockDraft = { aim, days, minutes, layout: 'auto', weeks: 8, levels };
        yield { base, runs, running: slotsOf(draftPreview({ ...base, levels: from }, ALONE[RUNS.indexOf(runs)][0]).week) };
      }
    }
  };

  it('opens a block that was just accepted exactly as it is, and says that nothing changes', () => {
    const other: string[] = [];
    for (const { base, runs, running } of switches()) {
      const ctx: DraftContext = { runs, running };
      const { week } = draftPreview(base, ctx);
      const templates = draftTemplates({ draft: base, week, blockId: 'b', existingIds: [] });
      const strategy = draftStrategy({
        draft: base, current: undefined, over: true, templateIds: templates.map((t) => t.id), today: '2026-06-01', id: 'b', now: '2026-06-01T08:00:00Z',
        layout: resolveLayout(base, ctx), weekdays: week.days.map((d) => d.weekday),
      });
      const model = draftStrengthModel(undefined, base, 'b', '2026-06-01', undefined, undefined, undefined, week.r);
      const again: DraftContext = { runs, ...presentBlock({ strategy, over: false, templates, model }) };
      const initial = initialConcept({ strategy, over: false, aim: base.aim, templates, model, ctx: again });
      const list = (w: WeekFromRules) => w.days.map((d) => d.slots.map((x) => `${x.exerciseName} ${x.sets}`).sort().join()).sort().join('|');
      if (acceptOn({ concept: initial, initial, ctx: again, running: true }) || list(draftPreview(initial.draft, again).week) !== list(week)) other.push(JSON.stringify(base));
    }
    expect(other).toEqual([]);
  }, 300_000);

  it('Akkoord is on exactly when the shown week differs from the running block, also with everything on Normaal', () => {
    const heavy: RunDay[] = [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 6, kind: 'lang' }];
    const list = (w: WeekFromRules) => slotsOf(w).map((d) => d.map((x) => `${x.exerciseName} ${x.sets} ${x.reps}`).sort().join()).sort().join('|');
    let other = 0;
    let back = 0;
    for (const aim of AIMS) for (const days of DAYS) for (const minutes of MINUTES) for (const levels of [{}, { rug: 'meer' }] as FocusLevels[]) {
      const base: StrengthBlockDraft = { aim, days, minutes, layout: 'auto', weeks: 8, levels };
      // The block as Akkoord stores it, opened again with these running days and this goal in the settings.
      const accepted = (ctx: DraftContext) => {
        const { week } = draftPreview(base, ctx);
        const templates = draftTemplates({ draft: base, week, blockId: 'b', existingIds: [] });
        const strategy = draftStrategy({
          draft: base, current: undefined, over: true, templateIds: templates.map((t) => t.id), today: '2026-06-01', id: 'b', now: '2026-06-01T08:00:00Z',
          layout: resolveLayout(base, ctx), weekdays: week.days.map((d) => d.weekday),
        });
        return { week, templates, strategy, model: draftStrengthModel(undefined, base, 'b', '2026-06-01', undefined, undefined, undefined, week.r) };
      };
      const block = accepted({ runs: heavy });
      for (const [runs, aimNow] of [[heavy, aim], [[], aim], [heavy.slice(2), aim], [heavy, aim === 'kracht' ? 'hypertrofie' : 'kracht']] as [RunDay[], StrengthAim][]) {
        const ctx: DraftContext = { runs, ...presentBlock({ strategy: block.strategy, over: false, templates: block.templates, model: block.model }) };
        const initial = initialConcept({ strategy: block.strategy, over: false, aim: aimNow, templates: block.templates, model: block.model, ctx });
        const differs = initial.adjusted === true || list(draftPreview(initial.draft, ctx).week) !== list(block.week);
        const key = JSON.stringify([base, runs.length, aimNow]);
        expect(acceptOn({ concept: initial, initial, ctx, running: true }), key).toBe(differs);
        // "Meer sets voor je benen" only when it is so.
        if (legsComeBack(initial.draft, ctx)) {
          const [now, next] = [block.week.week, draftPreview(initial.draft, ctx).week.week];
          expect(Math.max(next.quadriceps - now.quadriceps, next.hamstrings - now.hamstrings), key).toBeGreaterThanOrEqual(HALF_SET);
          expect(Math.min(next.quadriceps - now.quadriceps, next.hamstrings - now.hamstrings), key).toBeGreaterThanOrEqual(0);
          back += 1;
        }
        if (runs === heavy && aimNow === aim) expect(differs, key).toBe(false);
        else other += differs ? 1 : 0;
      }
    }
    expect(other).toBeGreaterThan(100);
    expect(back).toBeGreaterThan(10);
  }, 120_000);

  it('makes a new week for the same choices when the emphasis can get more now', () => {
    const heavy: RunDay[] = [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 5, kind: 'lang' }];
    const cases: [then: DraftContext, now: DraftContext][] = [
      [{ runs: heavy }, { runs: [] }], [{ own: { quadriceps: 4 } }, {}], [{ own: { chest: 3 } }, {}], [{ setsPerSession: 14 }, { setsPerSession: 24 }],
    ];
    const low: string[] = [];
    let changed = 0;
    for (const [then, now] of cases) for (const aim of AIMS) for (const days of DAYS) for (const minutes of [45, 60, 90]) for (const levels of CHOICES) {
      const base: StrengthBlockDraft = { aim, days, minutes, layout: 'auto', weeks: 8, levels };
      const before = draftPreview(base, then).week;
      const present = { aim, days, minutes, levels, layout: layoutOfKinds(before.asked) } as DraftContext['present'];
      const { week } = draftPreview(base, { ...now, running: slotsOf(before), present });
      const fresh = draftPreview(base, { ...now, running: slotsOf(before) }).week;
      if (JSON.stringify(slotsOf(week)) !== JSON.stringify(slotsOf(before))) changed++;
      for (const x of week.less) if (x.was - x.done >= HALF_SET && !fresh.less.some((y) => y.muscle === x.muscle)) low.push(`${JSON.stringify([now, base])} ${x.muscle}`);
    }
    expect(low).toEqual([]);
    expect(changed).toBeGreaterThan(50);
  }, 300_000);

  it('takes no other muscle below what keeps its level, nor below a target of your own', () => {
    const low: string[] = [];
    for (const { base, runs, running } of switches()) {
      const mine = new Set(more(base.levels).flatMap((g) => [...groupMuscles(g)]));
      for (const ctx of ALONE[RUNS.indexOf(runs)]) {
        const own = ctx.own ?? {};
        const alone = draftPreview(base, ctx).week;
        const { week } = draftPreview(base, { ...ctx, running });
        for (const m of MUSCLE_GROUPS) {
          if (!mine.has(m) && week.week[m] < Math.min(own[m] ?? 4, week.targets[m], alone.week[m]) - HALF_SET + EPS) low.push(`${base.aim} ${base.days}x${base.minutes} ${runs.length} loop ${JSON.stringify(base.levels)} eigen ${JSON.stringify(own)} ${m} ${week.week[m]} zonder blok ${alone.week[m]}`);
        }
      }
    }
    // Here the week without a running block already moved to other trainings; next to a running block the plain week stays,
    // and it never had more than this.
    expect([...new Set(low)].sort()).toEqual([
      'fitheid 4x60 0 loop {"rug":"meer","armen":"meer"} eigen {"chest":8} chest 7 zonder blok 8',
      'kracht 3x60 2 loop {"rug":"meer","armen":"meer"} eigen {"chest":8} side_delts 3 zonder blok 5',
      'kracht 3x60 2 loop {"rug":"meer","armen":"meer"} eigen {} side_delts 3 zonder blok 5',
      'kracht 4x60 0 loop {"rug":"meer","armen":"meer"} eigen {"chest":8} chest 7 zonder blok 8',
      'kracht 4x60 2 loop {"rug":"meer","armen":"meer"} eigen {} side_delts 3 zonder blok 5',
    ]);
  }, 300_000);

  it('a high target of your own keeps what the running block had', () => {
    const base: StrengthBlockDraft = { aim: 'hypertrofie', days: 4, minutes: 60, layout: 'auto', weeks: 8, levels: { armen: 'meer' } };
    const running = slotsOf(draftPreview({ ...base, levels: { rug: 'meer' } }).week);
    const { week } = draftPreview(base, { running, own: { biceps: 14 } });
    expect(week.week.biceps).toBeGreaterThanOrEqual(weekValue(running).biceps);
    expect(week.less).toEqual([]);
  });

  it('only uses exercises you can do, also when it keeps those of the running block', () => {
    const base: StrengthBlockDraft = { aim: 'hypertrofie', days: 4, minutes: 60, layout: 'auto', weeks: 8, levels: { armen: 'meer' } };
    const running = slotsOf(draftPreview({ ...base, levels: { rug: 'meer' } }).week);
    const gone = new Set(running.flat().slice(0, 6).map((x) => x.exerciseName));
    const { week } = draftPreview(base, { running, allowed: (e) => !gone.has(e.name) });
    expect(week.days.flatMap((d) => d.slots).filter((x) => gone.has(x.exerciseName))).toEqual([]);
  });

  it('gives the legs their sets back when the heavy running days fall away, and keeps the block when nothing changes', () => {
    const heavy: RunDay[] = [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'heuvel' }, { weekday: 6, kind: 'lang' }];
    const held: string[] = [];
    let short = 0;
    let back = 0;
    for (const aim of AIMS) for (const days of DAYS) for (const minutes of [45, 60, 75]) for (const g of FOCUS_LEVEL_GROUPS) {
      const base = { aim, days, minutes, layout: 'auto' as const, levels: { [g]: 'meer' } as FocusLevels };
      const block = weekFromRules({ ...base, runs: heavy });
      const present = { running: slotsOf(block), same: layoutOfKinds(block.asked), sameHeavyRunDays: block.r };
      const setsOf = (w: WeekFromRules) => slotsOf(w).map((d) => d.map((x) => `${x.exerciseName} ${x.sets}`).sort().join()).sort();
      expect(setsOf(weekFromRules({ ...base, ...present, runs: heavy }))).toEqual(setsOf(block));
      const [free, fresh] = [weekFromRules({ ...base, ...present, runs: [] }), weekFromRules({ ...base, runs: [] })];
      const other = JSON.stringify(setsOf(free)) !== JSON.stringify(setsOf(block));
      // A block that does not know its running days stays; where only that number makes the difference, no leg muscle pays.
      const unknown = weekFromRules({ ...base, running: present.running, same: present.same, runs: [] });
      if (other && JSON.stringify(setsOf(unknown)) === JSON.stringify(setsOf(block))) {
        back += 1;
        const [q, h] = (['quadriceps', 'hamstrings'] as const).map((m) => {
          expect(free.week[m], `${aim} ${days}x${minutes} ${g} ${m}`).toBeGreaterThanOrEqual(Math.min(block.week[m], free.targets[m]) - EPS);
          return free.week[m] - block.week[m];
        });
        expect(Math.max(q, h)).toBeGreaterThanOrEqual(HALF_SET - EPS);
      }
      if (!(['quadriceps', 'hamstrings'] as const).some((m) => free.low.includes(m) && fresh.week[m] >= free.week[m] + HALF_SET)) continue;
      short += 1;
      if (!other) held.push(`${aim} ${days}x${minutes} ${g}`);
    }
    // What is left: there the emphasis keeps the place, or one leg muscle would pay for the other.
    expect(held.length).toBeLessThanOrEqual(9);
    expect(short).toBeLessThanOrEqual(20);
    expect(back).toBeGreaterThan(20);
  }, 120_000);
});
