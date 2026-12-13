import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../models/exercise';
import { draftPreview, draftTemplates, type KrachtblokDraft } from './krachtblokDraft';
import { focusCapacity } from './focusPlan';
import { isRealShortfall, weekFromRules, type WeekRulesInput } from './weekFromRules';
import { BUDGET_ADVICE } from './muscleBudget';
import { SETS_PER_SESSION } from './strengthSettings';

// I-418 stap 2 en 3: één telwijze voor Sets per training en de woorden bij een tekort. Nagemaakte invoer.

const setsOfDay = (d: { slots: { sets: number }[] }) => d.slots.reduce((n, s) => n + s.sets, 0);
const INPUTS: WeekRulesInput[] = [
  { days: 3, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer' } },
  { days: 4, minutes: 75, aim: 'lopen_bergen', levels: {}, runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] },
  { days: 2, minutes: 90, aim: 'kracht', levels: {} },
  { days: 5, minutes: 45, aim: 'fitheid', levels: {} },
];

describe('Sets per training is een echte knop', () => {
  it('geen training heeft meer sets dan de instelling toelaat, bij elke waarde en elke duur', () => {
    for (const input of INPUTS) {
      for (const sps of SETS_PER_SESSION) {
        const week = weekFromRules({ ...input, setsPerSession: sps });
        const cap = focusCapacity(1, input.minutes, sps);
        for (const d of week.days) expect(setsOfDay(d), `${input.aim} ${input.days}x${input.minutes} bij ${sps}`).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('zonder instelling geldt het advies: 16 per uur, dus 16 sets in 60 minuten', () => {
    const week = weekFromRules(INPUTS[0]);
    expect(Math.max(...week.days.map(setsOfDay))).toBe(16);
  });

  it('een hogere instelling geeft per training niet minder sets', () => {
    for (const input of INPUTS) {
      const total = (sps: number) => weekFromRules({ ...input, setsPerSession: sps }).days.reduce((n, d) => n + setsOfDay(d), 0);
      const totals = SETS_PER_SESSION.map(total);
      expect(totals, `${input.aim}`).toEqual([...totals].sort((a, b) => a - b));
      expect(totals[0]).toBeLessThan(totals.at(-1)!);
    }
  });

  it('de minuten zijn een plafond: de training duurt nooit langer dan je koos', () => {
    for (const input of INPUTS) for (const d of weekFromRules(input).days) expect(d.minutes).toBeLessThanOrEqual(input.minutes);
  });

  it('wat niet past is nooit stil: elke spier onder zijn ondergrens staat in short', () => {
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

  it('de duur van een gemaakte training is wat de regel plant, met je minuten als plafond', () => {
    const draft: KrachtblokDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 90, weeks: 8, levels: {} };
    const { week } = draftPreview(draft);
    const templates = draftTemplates({ draft, week, blockId: 'b', existingIds: [] });
    templates.forEach((t, i) => {
      expect(t.durationVariants.full).toBeLessThanOrEqual(90);
      expect(t.durationVariants.full).toBeGreaterThanOrEqual(week.days[i].minutes);
      expect(t.durationVariants.full - week.days[i].minutes).toBeLessThan(5);
      expect(t.durationVariants.short).toBeLessThanOrEqual(t.durationVariants.full);
    });
    // Bij 90 minuten en 16 sets per uur past er 24 sets in een training: dat kost minder dan 90 minuten.
    expect(Math.max(...templates.map((t) => t.durationVariants.full))).toBeLessThan(90);
  });
});

describe('de woorden bij een tekort (I-418 stap 3)', () => {
  it('6,5 van 7 is geen tekort, 5,5 van 7 wel', () => {
    expect(isRealShortfall(6.5, 7)).toBe(false);
    expect(isRealShortfall(5.6, 7)).toBe(false);
    expect(isRealShortfall(5.5, 7)).toBe(true);
  });
  it('onder de ondergrens van 4 is altijd een tekort, tenzij het doel zelf lager is', () => {
    expect(isRealShortfall(3.75, 4)).toBe(true);
    expect(isRealShortfall(3.9, 15)).toBe(true);
    expect(isRealShortfall(2, 2)).toBe(false);
    expect(isRealShortfall(3, 3)).toBe(false);
    expect(isRealShortfall(2.75, 3)).toBe(true);
    expect(isRealShortfall(0, 0)).toBe(false);
  });
  it('de week meldt alleen echte tekorten, maar houdt elk klein tekort in short', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, setsPerSession: 20 });
    expect(w.short).toContain('hamstrings');
    expect(w.low).not.toContain('hamstrings');
    expect(w.notes.some((n) => n.includes('hamstrings'))).toBe(false);
  });
  it('de romp op zijn eigen doel 2 staat niet op te weinig of amber', () => {
    const preview = draftPreview({ aim: 'lopen_bergen', days: 4, layout: 'auto', minutes: 75, weeks: 8, levels: {} }, { runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] });
    const romp = preview.lines.find((l) => l.group === 'romp')!;
    expect(romp.asked).toBe(2);
    expect(romp.sets).toBe(2);
    expect(romp).toMatchObject({ short: false, warn: false });
    expect(romp.verdict).not.toBe('te_weinig');
    expect(romp.text).not.toContain('te weinig');
  });
});

describe('cijfer en woord botsen niet in het voorbeeld', () => {
  it('een groep die "meer past niet" zegt toont minder sets dan het doel, nooit "4 van 4"', () => {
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
