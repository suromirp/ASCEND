import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import { draftPreview, draftTemplates, type StrengthBlockDraft } from './strengthBlockDraft';
import { focusCapacity } from './focusPlan';
import { isRealShortfall, weekFromRules, type WeekRulesInput } from './weekFromRules';
import { BUDGET_ADVICE } from '../muscles/muscleBudget';
import { SETS_PER_SESSION } from './strengthSettings/strengthChoices';

const setsOfDay = (d: { slots: { sets: number }[] }) => d.slots.reduce((n, s) => n + s.sets, 0);
const INPUTS: WeekRulesInput[] = [
  { days: 3, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer' } },
  { days: 4, minutes: 75, aim: 'lopen_bergen', levels: {}, runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] },
  { days: 2, minutes: 90, aim: 'kracht', levels: {} },
  { days: 5, minutes: 45, aim: 'fitheid', levels: {} },
];

describe('Sets per training is a real control', () => {
  it('no training has more sets than the setting allows, at any value and any duration', () => {
    for (const input of INPUTS) {
      for (const sps of SETS_PER_SESSION) {
        const week = weekFromRules({ ...input, setsPerSession: sps });
        const cap = focusCapacity(1, input.minutes, sps);
        for (const d of week.days) expect(setsOfDay(d), `${input.aim} ${input.days}x${input.minutes} bij ${sps}`).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('without a setting the advice applies: 16 per hour, so 16 sets in 60 minutes', () => {
    const week = weekFromRules(INPUTS[0]);
    expect(Math.max(...week.days.map(setsOfDay))).toBe(16);
  });

  it('a higher setting gives no fewer sets per training', () => {
    for (const input of INPUTS) {
      const total = (sps: number) => weekFromRules({ ...input, setsPerSession: sps }).days.reduce((n, d) => n + setsOfDay(d), 0);
      const totals = SETS_PER_SESSION.map(total);
      expect(totals, `${input.aim}`).toEqual([...totals].sort((a, b) => a - b));
      expect(totals[0]).toBeLessThan(totals.at(-1)!);
    }
  });

  it('the minutes are a ceiling: the training never lasts longer than you chose', () => {
    for (const input of INPUTS) for (const d of weekFromRules(input).days) expect(d.minutes).toBeLessThanOrEqual(input.minutes);
  });

  it('what does not fit is never silent: every muscle below its lower limit is in short', () => {
    for (const input of INPUTS) {
      for (const sps of SETS_PER_SESSION) {
        const w = weekFromRules({ ...input, setsPerSession: sps });
        for (const m of MUSCLE_GROUPS) {
          if (w.targets[m] > 0 && w.week[m] < Math.min(BUDGET_ADVICE.minimum, w.targets[m]) - 1e-9) expect(w.short, `${input.aim} ${m}`).toContain(m);
        }
        for (const m of w.low) expect(w.short).toContain(m);
      }
    }
  });

  it('the duration of a generated training is what the rule plans, with your minutes as ceiling', () => {
    const draft: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 90, weeks: 8, levels: {} };
    const { week } = draftPreview(draft);
    const templates = draftTemplates({ draft, week, blockId: 'b', existingIds: [] });
    templates.forEach((t, i) => {
      expect(t.durationVariants.full).toBeLessThanOrEqual(90);
      expect(t.durationVariants.full).toBeGreaterThanOrEqual(week.days[i].minutes);
      expect(t.durationVariants.full - week.days[i].minutes).toBeLessThan(5);
      expect(t.durationVariants.short).toBeLessThanOrEqual(t.durationVariants.full);
    });
    // With 90 minutes and 16 sets per hour 24 sets fit in a training, and those take less than 90 minutes.
    expect(Math.max(...templates.map((t) => t.durationVariants.full))).toBeLessThan(90);
  });
});

describe('the words for a shortfall', () => {
  it('6,5 of 7 is not a shortfall, 5,5 of 7 is', () => {
    expect(isRealShortfall(6.5, 7)).toBe(false);
    expect(isRealShortfall(5.6, 7)).toBe(false);
    expect(isRealShortfall(5.5, 7)).toBe(true);
  });
  it('below the lower limit of 4 is always a shortfall, unless the goal itself is lower', () => {
    expect(isRealShortfall(3.75, 4)).toBe(true);
    expect(isRealShortfall(3.9, 15)).toBe(true);
    expect(isRealShortfall(2, 2)).toBe(false);
    expect(isRealShortfall(3, 3)).toBe(false);
    expect(isRealShortfall(2.75, 3)).toBe(true);
    expect(isRealShortfall(0, 0)).toBe(false);
  });
  it('the week reports only real shortfalls, but keeps every small shortfall in short', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, setsPerSession: 20 });
    expect(w.short).toContain('hamstrings');
    expect(w.low).not.toContain('hamstrings');
    expect(w.notes.some((n) => n.includes('hamstrings'))).toBe(false);
  });
  it('the trunk at its own goal of 2 is not shown as too little or amber', () => {
    const preview = draftPreview({ aim: 'lopen_bergen', days: 4, layout: 'auto', minutes: 75, weeks: 8, levels: {} }, { runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] });
    const trunk = preview.lines.find((l) => l.group === 'romp')!;
    expect(trunk.asked).toBe(2);
    expect(trunk.sets).toBe(2);
    expect(trunk).toMatchObject({ short: false, warn: false });
    expect(trunk.verdict).not.toBe('te_weinig');
    expect(trunk.text).not.toContain('te weinig');
  });
});

describe('number and word do not clash in the example', () => {
  it('a group that says "meer past niet" shows fewer sets than the goal, never "4 van 4"', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [30, 45, 60, 75, 90]) {
          const { lines } = draftPreview({ aim, days, layout: 'auto', minutes, weeks: 8, levels: {} });
          for (const l of lines.filter((x) => x.short)) expect(l.sets, `${aim} ${days}x${minutes} ${l.group}`).toBeLessThan(l.asked);
        }
      }
    }
  });
});
