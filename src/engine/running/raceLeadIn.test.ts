import { afterEach, describe, expect, it } from 'vitest';
import { applyRaceBlocks, raceBlocks } from './raceBlock';
import { parseRaceLeadIn, setRaceLeadIn } from './raceLeadIn';
import { prepTempoBlocks } from './racePrep';
import { raceLeadInAdvice, raceLeadInOfferId } from './raceLeadInOffer';
import { racePrepText } from '../../text/racePrep';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

// A made up 10 km with a goal time 12 weeks away, no main goal or ladder: the race steers, the planning knows
// only the eight week block.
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
// A week with `runs` runs: easy, Saturday, long, plus easy runs with strides.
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

describe('step 3: the lead-up to the race block', () => {
  afterEach(() => setRaceLeadIn(undefined));

  it('without a register the lead-up changes nothing (the race without Akkoord)', () => {
    setRaceLeadIn(undefined);
    const settled = settle(weeks(3));
    expect(kinds(settled, '2026-12-14')).toEqual(['hill_intervals']);
    expect(kinds(settled, '2026-12-21')).not.toContain('tempo_run');
  });

  for (const runs of [3, 4, 5]) {
    it(`${runs} runs: two weeks of threshold, a week of hills, then the test run, always one solid training`, () => {
      setRaceLeadIn(LEAD_IN);
      const settled = settle(weeks(runs));
      expect(kinds(settled, '2026-12-14')).toEqual(['tempo_run']);
      expect(kinds(settled, '2026-12-21')).toEqual(['tempo_run']);
      expect(kinds(settled, '2026-12-28')).toEqual(['hill_intervals']);
      expect(kinds(settled, '2027-01-04')).toEqual(['test_run']);
      // The easy and long run stay.
      expect(settled.filter((s) => s.templateId === 'tpl_long_run')).toHaveLength(4);
      // Ping-pong: a second round changes nothing.
      expect(applyRaceBlocks(settled, blocks, templates, newId, null, settled)).toEqual({ update: [], add: [], remove: [] });
    });
  }

  it('without a register the old plan again after that: the register is the only switch', () => {
    setRaceLeadIn(LEAD_IN);
    const on = settle(weeks(3));
    setRaceLeadIn(undefined);
    const off = settle(on);
    expect(kinds(off, '2026-12-14')).toEqual(['hill_intervals']);
    expect(kinds(off, '2026-12-21')).toEqual(['hill_intervals']);
  });

  it('a week with the light position gets strides instead of a solid training', () => {
    setRaceLeadIn({ ...LEAD_IN, from: '2026-12-07' });
    const open = ['2026-12-14', '2026-12-21', '2026-12-28'].flatMap((m) => week(m, 3));
    const settled = settle(open);
    // Position 1 is threshold, 2 hills, 3 light.
    expect(kinds(settled, '2026-12-14')).toEqual(['tempo_run']);
    expect(kinds(settled, '2026-12-21')).toEqual(['hill_intervals']);
    expect(kinds(settled, '2026-12-28')).toEqual([]);
    expect(settled.some((s) => s.scheduledDate === '2027-01-02' && s.templateId === 'tpl_strides_run')).toBe(true);
  });

  it('two runs: the lead-up does nothing in that week', () => {
    setRaceLeadIn(LEAD_IN);
    const two = ['2026-12-14', '2026-12-21'].flatMap((m) => week(m, 3).filter((s) => s.templateId !== 'tpl_hill_intervals'));
    expect(kinds(settle(two), '2026-12-14')).toEqual([]);
  });

  it('a training you pinned counts as the solid training and none is added', () => {
    setRaceLeadIn(LEAD_IN);
    const open = week('2026-12-14', 3).map((s) => (s.templateId === 'tpl_hill_intervals' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
    expect(kinds(settle(open), '2026-12-14')).toEqual(['hill_intervals']);
  });

  it('a register for another race date or another goal does not count', () => {
    setRaceLeadIn({ ...LEAD_IN, raceDate: '2027-04-10' });
    expect(kinds(settle(weeks(3)), '2026-12-14')).toEqual(['hill_intervals']);
    setRaceLeadIn({ ...LEAD_IN, goalId: 'ander' });
    expect(kinds(settle(weeks(3)), '2026-12-14')).toEqual(['hill_intervals']);
  });

  it('the register reads only a real Monday and the choice drempel', () => {
    expect(parseRaceLeadIn(LEAD_IN)).toEqual(LEAD_IN);
    expect(parseRaceLeadIn({ ...LEAD_IN, from: '2026-12-15' })).toBeUndefined();
    expect(parseRaceLeadIn({ ...LEAD_IN, choice: 'x' })).toBeUndefined();
    expect(parseRaceLeadIn('kapot')).toBeUndefined();
  });

  describe('the whole preparation in a block week', () => {
    const PREP = { ...LEAD_IN, choice: 'opbouw' as const, km: 10 };
    const hard = (rows: PlannedSession[]) => rows.filter((s) => ['tpl_tempo_run', 'tpl_intervals'].includes(s.templateId)).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();

    it('one hard run with three runs, a second one well clear of it with four', () => {
      setRaceLeadIn(PREP);
      expect(hard(settle(week('2027-01-18', 3)))).toEqual(['2027-01-23 tpl_intervals']);
      expect(hard(settle(week('2027-01-18', 4)))).toEqual(['2027-01-19 tpl_tempo_run', '2027-01-23 tpl_intervals']);
    });

    it('doing the first hard run leaves the second as it was', () => {
      setRaceLeadIn(PREP);
      const rows = settle(week('2027-01-18', 4));
      const open = rows.filter((s) => s.scheduledDate > '2027-01-19');
      expect(applyRaceBlocks(open, blocks, templates, newId, null, rows)).toEqual({ update: [], add: [], remove: [] });
    });

    it('a race on Monday counts its last days back into the week before', () => {
      const monday = { ...race, targetDate: '2027-03-15' } as TrainingGoal;
      setRaceLeadIn({ ...PREP, raceDate: '2027-03-15' });
      const c = applyRaceBlocks(week('2027-03-08', 3), raceBlocks([monday], undefined, undefined, TODAY), templates, newId, null);
      expect(c.update.filter((s) => s.templateId === 'tpl_strides_run').map((s) => s.scheduledDate)).toEqual(['2027-03-13']);
      expect(hard(c.update)).toEqual([]);
    });
  });

  describe('the proposal', () => {
    const planned = weeks(3);
    const offer = (over: Partial<Parameters<typeof raceLeadInAdvice>[0]> = {}) => raceLeadInAdvice({
      blocks, today: TODAY, mode: 'drempel', register: undefined, planned, templates, responded: () => false, ...over,
    });

    it('starts in the next whole week, with an id per goal and date', () => {
      const [a] = offer();
      expect(a.id).toBe(raceLeadInOfferId('race', '2027-03-13'));
      expect(a.raceLeadIn).toEqual({ goalId: 'race', raceDate: '2027-03-13', from: '2026-12-21', choice: 'opbouw', km: 10, steady: '2026-12-21' });
      expect(a.brief).toContain('Je eerste tempoloop is op za 26 dec');
      expect(a.effect).toContain(racePrepText.keeps);
      expect(offer({ today: '2026-12-21' })[0].raceLeadIn?.from).toBe('2026-12-21');
    });

    it('a holiday week with two runs does not hide it: it starts in the first week with room', () => {
      const thin = planned.filter((s) => !(s.weekStartDate === '2026-12-21' && s.templateId === 'tpl_hill_intervals'));
      expect(offer({ planned: thin })[0].raceLeadIn?.from).toBe('2026-12-28');
    });

    it('comes again for the whole preparation after an Akkoord on the older lead-in, not after one on itself', () => {
      expect(offer({ register: LEAD_IN })).toHaveLength(1);
      const own = offer()[0].raceLeadIn!;
      expect(offer({ register: own })).toEqual([]);
      expect(offer({ register: { ...own, km: 5 } })).toHaveLength(1);
    });

    it('does not come without target time, with Zoals het plan, after an answer, shortly before the race or for a trek', () => {
      const noTime = { ...race, requirements: race.requirements.filter((r) => r.kind !== 'targetTime') } as TrainingGoal;
      expect(offer({ blocks: raceBlocks([noTime], undefined, undefined, TODAY) })).toEqual([]);
      expect(offer({ mode: 'plan' })).toEqual([]);
      expect(offer({ responded: () => true })).toEqual([]);
      expect(offer({ today: '2027-02-23' })).toEqual([]);
      expect(offer({ anchor: '2027-08-01', blocks: raceBlocks([race], 'gr5', '2027-08-01', TODAY) })).toEqual([]);
    });

    it('does not come when nothing would change', () => {
      expect(offer({ planned: [] })).toEqual([]);
    });
  });

  it('the mark for better days counts only on a whole preparation, and an older one keeps its blocks', () => {
    const prep = { goalId: 'race', raceDate: '2027-03-13', from: '2026-12-21', choice: 'opbouw' as const, km: 10 };
    expect(parseRaceLeadIn({ ...prep, steady: '2026-12-21' })).toEqual({ ...prep, steady: '2026-12-21' });
    // Only a Monday counts.
    for (const steady of [true, 'ja', '2026-12-22']) expect(parseRaceLeadIn({ ...prep, steady })).toEqual(prep);
    expect(parseRaceLeadIn({ ...LEAD_IN, steady: '2026-12-21' })).toEqual(LEAD_IN);
    setRaceLeadIn(prep);
    expect(prepTempoBlocks('2027-01-13')).toBeUndefined();
    setRaceLeadIn({ ...prep, steady: '2026-12-21' });
    const blocksOf = ['2026-12-24', '2026-12-31', '2027-01-14', '2027-02-25'].map(prepTempoBlocks);
    expect(blocksOf).toEqual([2, 2, 3, 3]);
    // Accepted halfway: what you ran keeps its blocks, and the next one is not the first again.
    setRaceLeadIn({ ...prep, steady: '2027-01-11' });
    expect(['2026-12-31', '2027-01-14'].map(prepTempoBlocks)).toEqual([undefined, 3]);
    expect([prepTempoBlocks('2026-12-20'), prepTempoBlocks('2027-03-13')]).toEqual([undefined, undefined]);
  });
});
