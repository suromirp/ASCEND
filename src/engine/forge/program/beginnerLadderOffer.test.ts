import { describe, expect, it } from 'vitest';
import { BEGINNER_LADDER_RULE, beginnerLadderAdvice, beginnerLadderLines, beginnerLadderOfferId } from './beginnerLadderOffer';
import { REST_DAY_COPY } from '../../../data/restDayCopy';
import { layoutWaves } from '../../planning/programLayout';
import { WALK_JOG_LINE } from '../../planning/beginnerStart';
import type { Program } from '../../../models/program';
import { addDays } from '../../../utils/dates';

const START = '2026-10-26';
const program = (beginnerWeeks = 4, length = 4): Program => ({
  id: 'p', name: 'P', startDate: START,
  phases: layoutWaves(START, START, 12, START, beginnerWeeks, { length, light: true }),
});
const day = (week: number, weekday = 3) => addDays(START, (week - 1) * 7 + weekday - 1);
const offer = (settings: Record<string, unknown>, today = day(1), p: Program | null = program()) =>
  beginnerLadderAdvice({ settings: { directionStart: START, ...settings }, program: p, today });
const NO_GHOST_HYPHENS = /[–—]/;

describe('the proposal for who is already in a start', () => {
  it('a running start without a choice and a start on very light from before the ladder get it', () => {
    for (const settings of [{}, { beginnerBuild: 'licht' }]) {
      const a = offer(settings);
      expect(a).toHaveLength(1);
      expect(a[0].ruleId).toBe(BEGINNER_LADDER_RULE);
      expect(a[0].beginnerLadder).toBe(true);
      expect(a[0].effect).toMatch(/^Je start wordt lichter\. Kracht 35 minuten, wandelen en joggen 20 en 30 minuten\./);
    }
  });

  it('not with Gewoon, not with Akkoord on the ladder, not outside the start or after the ladder', () => {
    expect(offer({ beginnerBuild: 'gewoon' })).toEqual([]);
    expect(offer({ beginnerBuild: 'licht', beginnerLadder: 'agreed' })).toEqual([]);
    expect(offer({}, day(5))).toEqual([]);
    expect(offer({}, day(5), program(4, 3))).toEqual([]);
    expect(offer({}, addDays(START, -1))).toEqual([]);
    expect(offer({}, day(1), null)).toEqual([]);
    expect(offer({}, day(1), program(0))).toEqual([]);
  });

  it('one id per start: the start Monday of the direction, not the day of asking', () => {
    const ids = [1, 2, 3, 4].flatMap((w) => [1, 4, 7].map((d) => offer({}, day(w, d))[0].id));
    expect(new Set(ids)).toEqual(new Set([beginnerLadderOfferId(START)]));
    // A direction that started on a Wednesday: the same Monday.
    expect(offer({ directionStart: addDays(START, 2) })[0].id).toBe(beginnerLadderOfferId(START));
  });

  it('Liever niet or Akkoord: it does not come back, not in a later week of the same start either', () => {
    const answered = new Set([beginnerLadderOfferId(START)]);
    for (const w of [1, 2, 3, 4]) {
      expect(beginnerLadderAdvice({ settings: { directionStart: START }, program: program(), today: day(w), responded: (id) => answered.has(id) })).toEqual([]);
    }
    // An answer to another start does not stop this proposal.
    const other = new Set([beginnerLadderOfferId(addDays(START, -70))]);
    expect(beginnerLadderAdvice({ settings: { directionStart: START }, program: program(), today: day(1), responded: (id) => other.has(id) })).toHaveLength(1);
  });

  it('the numbers come from the ladder of this week', () => {
    expect(offer({}, day(3))[0].effect).toMatch(/Kracht 55 minuten, wandelen en joggen 30 en 40 minuten/);
  });

  it('what changes: walking and jogging only when that is new, and the Herstelwandeling', () => {
    const fromNormal = beginnerLadderLines({}, 1);
    const fromLight = beginnerLadderLines({ beginnerBuild: 'licht' }, 1);
    expect(fromNormal).toContain(WALK_JOG_LINE);
    expect(fromLight).not.toContain(WALK_JOG_LINE);
    expect(fromLight.join(' ')).toMatch(/kracht 35 minuten/);
    expect(fromLight.join(' ')).toMatch(/Wandelen op je rustdag: hoogstens 20 minuten/);
    expect(beginnerLadderLines({}, 4).join(' ')).not.toMatch(/Elke week iets meer/);
  });

  it('texts without dashes', () => {
    const a = offer({})[0];
    for (const text of [a.title, a.brief ?? '', a.effect, a.why, ...beginnerLadderLines({}, 1)]) expect(text).not.toMatch(NO_GHOST_HYPHENS);
  });
});

describe('beginnerLadderLines: the word for the rest day', () => {
  it('follows Op je rustdag, in both positions', () => {
    expect(beginnerLadderLines({}, 1).some((l) => l.startsWith('Wandelen op je rustdag: hoogstens'))).toBe(true);
    expect(beginnerLadderLines({ restDayMode: 'rest' }, 1).some((l) => l.startsWith('Wandelen op je rustdag: hoogstens'))).toBe(true);
    const active = beginnerLadderLines({ restDayMode: 'active' }, 1);
    expect(active.some((l) => l.startsWith('Wandelen op je hersteldag: hoogstens'))).toBe(true);
    expect(active.join(' ')).not.toMatch(/rustdag/);
    expect(REST_DAY_COPY.active.title).toBe('Hersteldag');
  });
});
