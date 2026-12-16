import { afterEach, describe, expect, it } from 'vitest';
import { applyRaceBlocks, raceBlocks } from './raceBlock';
import { parseRaceLeadIn, setRaceLeadIn, RACE_LEAD_IN_MIN_RUNS } from './raceLeadIn';
import { raceLeadInAdvice, raceLeadInOfferId } from './raceLeadInOffer';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { TrainingGoal } from '../models/goals';
import type { PlannedSession } from '../models/training';
import { addDays } from '../utils/dates';

// Een nagemaakte 10 km met doeltijd, 12 weken weg, zonder hoofddoel en zonder ladder: de wedstrijd stuurt, de
// planning kent alleen het wedstrijdblok van acht weken (blockStart 2027-01-11).
const { templates } = buildDefaultProgramData();
const TODAY = '2026-12-16';
const race = {
  id: 'race', name: 'Tienkamp', status: 'active', targetDate: '2027-03-13', createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
    { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' },
  ],
} as TrainingGoal;
const blocks = raceBlocks([race], undefined, undefined, TODAY);
const LEAD_IN = { goalId: 'race', raceDate: '2027-03-13', from: '2026-12-14', choice: 'drempel' as const };

let n = 0;
const newId = () => `new${++n}`;
// Een week met `runs` loopjes: rustige loop, zaterdag, lange duurloop, en daarbij rustige duurlopen met versnellingen.
function week(monday: string, runs: number): PlannedSession[] {
  const ids = ['tpl_lower_a', 'tpl_easy_run', 'tpl_upper_a', 'tpl_strides_run', 'tpl_strides_run', 'tpl_hill_intervals', 'tpl_long_run'];
  const picked = runs === 3 ? [0, 1, 5, 6] : runs === 4 ? [0, 1, 3, 5, 6] : [0, 1, 3, 4, 5, 6];
  return picked.map((i) => ({ id: `${monday}-${i}`, templateId: ids[i], scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned' as const, order: i }));
}
const weeks = (runs: number) => ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'].flatMap((m) => week(m, runs));
function settle(open: PlannedSession[]): PlannedSession[] {
  let current = open;
  for (let i = 0; i < 4; i++) {
    const c = applyRaceBlocks(current, blocks, templates, newId, null, current);
    if (c.update.length + c.add.length + c.remove.length === 0) return current;
    const upd = new Map(c.update.map((u) => [u.id, u]));
    const gone = new Set(c.remove.map((r) => r.id));
    current = [...current.filter((s) => !gone.has(s.id)).map((s) => upd.get(s.id) ?? s), ...c.add];
  }
  throw new Error('niet stabiel');
}
const kinds = (sessions: PlannedSession[], monday: string) => sessions.filter((s) => s.scheduledDate >= monday && s.scheduledDate < addDays(monday, 7)).map((s) => s.templateId.replace('tpl_', '')).filter((t) => ['tempo_run', 'hill_intervals', 'hills_descent', 'intervals', 'test_run'].includes(t));

describe('I-450 stap 3: de aanloop naar het wedstrijdblok', () => {
  afterEach(() => setRaceLeadIn(undefined));

  it('zonder register verandert de aanloop niets (de wedstrijd zonder Akkoord)', () => {
    setRaceLeadIn(undefined);
    const settled = settle(weeks(3));
    expect(kinds(settled, '2026-12-14')).toEqual(['hill_intervals']);
    expect(kinds(settled, '2026-12-21')).not.toContain('tempo_run');
  });

  for (const runs of [3, 4, 5]) {
    it(`${runs} loopjes: twee weken drempel, een week heuvels, dan de testloop, steeds één stevige training`, () => {
      setRaceLeadIn(LEAD_IN);
      const settled = settle(weeks(runs));
      expect(kinds(settled, '2026-12-14')).toEqual(['tempo_run']);
      expect(kinds(settled, '2026-12-21')).toEqual(['tempo_run']);
      expect(kinds(settled, '2026-12-28')).toEqual(['hill_intervals']);
      expect(kinds(settled, '2027-01-04')).toEqual(['test_run']);
      // De rustige loop en de lange duurloop blijven wat ze zijn.
      expect(settled.filter((s) => s.templateId === 'tpl_long_run')).toHaveLength(4);
      // Pingpong: een tweede ronde verandert niets meer.
      expect(applyRaceBlocks(settled, blocks, templates, newId, null, settled)).toEqual({ update: [], add: [], remove: [] });
    });
  }

  it('zonder register daarna weer het oude plan: het register is de enige schakelaar', () => {
    setRaceLeadIn(LEAD_IN);
    const on = settle(weeks(3));
    setRaceLeadIn(undefined);
    const off = settle(on);
    expect(kinds(off, '2026-12-14')).toEqual(['hill_intervals']);
    expect(kinds(off, '2026-12-21')).toEqual(['hill_intervals']);
  });

  it('een week met de lichte positie krijgt versnellingen in plaats van een stevige training', () => {
    setRaceLeadIn({ ...LEAD_IN, from: '2026-12-07' });
    const open = ['2026-12-14', '2026-12-21', '2026-12-28'].flatMap((m) => week(m, 3));
    const settled = settle(open);
    // Positie 1 (14 dec) is drempel, positie 2 (21 dec) heuvels, positie 3 (28 dec) licht.
    expect(kinds(settled, '2026-12-14')).toEqual(['tempo_run']);
    expect(kinds(settled, '2026-12-21')).toEqual(['hill_intervals']);
    expect(kinds(settled, '2026-12-28')).toEqual([]);
    expect(settled.some((s) => s.scheduledDate === '2027-01-02' && s.templateId === 'tpl_strides_run')).toBe(true);
  });

  it('twee loopjes: de aanloop doet niets in die week', () => {
    setRaceLeadIn(LEAD_IN);
    const two = ['2026-12-14', '2026-12-21'].flatMap((m) => week(m, 3).filter((s) => s.templateId !== 'tpl_hill_intervals'));
    expect(kinds(settle(two), '2026-12-14')).toEqual([]);
  });

  it('een training die jij vastzette telt als de stevige training en er komt er geen bij', () => {
    setRaceLeadIn(LEAD_IN);
    const open = week('2026-12-14', 3).map((s) => (s.templateId === 'tpl_hill_intervals' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
    expect(kinds(settle(open), '2026-12-14')).toEqual(['hill_intervals']);
  });

  it('een register voor een andere wedstrijddatum of een ander doel telt niet', () => {
    setRaceLeadIn({ ...LEAD_IN, raceDate: '2027-04-10' });
    expect(kinds(settle(weeks(3)), '2026-12-14')).toEqual(['hill_intervals']);
    setRaceLeadIn({ ...LEAD_IN, goalId: 'ander' });
    expect(kinds(settle(weeks(3)), '2026-12-14')).toEqual(['hill_intervals']);
  });

  it('het register leest alleen een echte maandag en de keuze drempel', () => {
    expect(parseRaceLeadIn(LEAD_IN)).toEqual(LEAD_IN);
    expect(parseRaceLeadIn({ ...LEAD_IN, from: '2026-12-15' })).toBeUndefined();
    expect(parseRaceLeadIn({ ...LEAD_IN, choice: 'x' })).toBeUndefined();
    expect(parseRaceLeadIn('kapot')).toBeUndefined();
  });

  describe('het voorstel', () => {
    const planned = weeks(3);
    const offer = (over: Partial<Parameters<typeof raceLeadInAdvice>[0]> = {}) => raceLeadInAdvice({
      blocks, today: TODAY, mode: 'drempel', register: undefined, planned, templates, responded: () => false, ...over,
    });

    it('komt bij drie loopjes, met een id per doel en datum en zonder iets aan het doel te veranderen', () => {
      const [a] = offer();
      expect(a.id).toBe(raceLeadInOfferId('race', '2027-03-13'));
      expect(a.raceLeadIn).toEqual(LEAD_IN);
      expect(a.effect).toContain('ma 11 jan');
      // De tekst volgt wat de ronde echt doet: vanaf woensdag 16 december past er één drempelloop (di 22 dec), één
      // week heuvels en een lichte week (met de testloop erin), niet 'twee weken drempel'.
      expect(a.effect).toContain('één drempelloop (di 22 dec), één week heuvels en een lichte week');
      expect(a.effect).not.toContain('twee weken drempel');
      expect(a.effect).not.toMatch(/[–—]/);
      expect(a.proposal).toBeUndefined();
    });

    it('een vastgezette training in een drempelweek krijgt één regel: Staat vast, daarom later', () => {
      const held = weeks(3).map((x) => (x.id === '2026-12-21-1' ? { ...x, lock: { by: 'user' as const, at: '' } } : x));
      const [a] = offer({ today: '2026-12-14', planned: held });
      expect(a.effect).toContain('Staat vast, daarom later: je eigen training op di 22 dec.');
      expect(a.effect).toContain('één drempelloop (ma 15 dec)'.replace('ma 15', 'di 15'));
      expect(a.raceLeadInLines?.some((l) => l.startsWith('Staat vast'))).toBe(true);
    });

    it('zonder één drempelloop dat past is er geen voorstel', () => {
      const allHeld = weeks(3).map((x) => (x.templateId === 'tpl_easy_run' ? { ...x, lock: { by: 'user' as const, at: '' } } : x));
      expect(offer({ planned: allHeld })).toEqual([]);
    });

    it('de huidige week heeft te weinig loopjes: de volgende week beslist, en zonder volgende week de huidige', () => {
      const thin = week('2026-12-14', 2).filter((x) => x.templateId !== 'tpl_hill_intervals');
      expect(offer({ planned: [...thin, ...week('2026-12-21', 3)] })).toHaveLength(1);
      expect(offer({ planned: [...thin, ...week('2026-12-21', 3).filter((x) => x.templateId !== 'tpl_hill_intervals')] })).toEqual([]);
      expect(offer({ planned: thin })).toEqual([]);
    });

    it('komt niet bij twee loopjes, zonder doeltijd, met Zoals het plan, na een antwoord of met een Akkoord erop', () => {
      expect(RACE_LEAD_IN_MIN_RUNS).toBe(3);
      expect(offer({ planned: planned.filter((s) => s.templateId !== 'tpl_hill_intervals') })).toEqual([]);
      const noTime = { ...race, requirements: race.requirements.filter((r) => r.kind !== 'targetTime') } as TrainingGoal;
      expect(offer({ blocks: raceBlocks([noTime], undefined, undefined, TODAY) })).toEqual([]);
      expect(offer({ mode: 'plan' })).toEqual([]);
      expect(offer({ responded: () => true })).toEqual([]);
      expect(offer({ register: LEAD_IN })).toEqual([]);
    });

    it('komt niet als het blok binnen twee weken begint of als een tocht het hoofddoel is', () => {
      expect(offer({ today: '2026-12-30' })).toEqual([]);
      expect(offer({ anchor: '2027-08-01', blocks: raceBlocks([race], 'gr5', '2027-08-01', TODAY) })).toEqual([]);
    });
  });
});
