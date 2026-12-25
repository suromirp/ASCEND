import { describe, expect, it } from 'vitest';
import { BODY_SPOTS } from '../../data/bodySpots';
import { careForSpot, spotById } from './bodyMap';
import { resolveBodyCheck } from './bodyCheckSettings';
import type { InjuryNote } from '../../models/injury';
import type { WeeklyHealthCheck } from '../../models/checkIn';
import type { SessionLog } from '../../models/training';
import {
  answerWeek, bodyCheckEvents, bodyCheckReasons, isReviewDay, suggestionFor, bodyCheckRows, bodyCheckState, checkWeekStart, heavyWeekLine, weekHandled, weekHotSpots, weekLoad,
  AFTER_EVENT_FROM_DAYS, DESCENT_LEVELS, HEAVY_LEG_INDEX, type BodyCheckInput,
} from './bodyCheck';

// A made-up week; this day is a Wednesday.
const TODAY = '2026-10-28';

function log(over: Partial<SessionLog> & { gain?: number; loss?: number; kg?: number; km?: number; minutes?: number }): SessionLog {
  const { gain, loss, kg, km, minutes, ...rest } = over;
  return {
    id: `l-${Math.random()}`, templateId: 'tpl_x', type: 'hiking', completedDate: '2026-10-27', completedAt: '2026-10-27T10:00:00Z', variant: 'full',
    durationMinutes: minutes ?? 60, source: 'manual',
    outdoorData: { durationMinutes: minutes ?? 60, elevationGainM: gain, elevationLossM: loss, backpackWeightKg: kg, distanceKm: km },
    ...rest,
  } as SessionLog;
}

const pain = (over: Partial<InjuryNote> = {}): InjuryNote => ({ id: 'n1', date: '2026-10-20', bodyPart: 'Knie rechts', severity: 'matig', ...over });

function input(over: Partial<BodyCheckInput> = {}): BodyCheckInput {
  return { today: TODAY, logs: [], notes: [], legIndexOn: () => 0, events: [], ...over };
}

describe('the setting', () => {
  it('counts as Alleen als er reden is, and reads an unknown value defensively', () => {
    expect(resolveBodyCheck({})).toBe('reden');
    expect(resolveBodyCheck(undefined)).toBe('reden');
    expect(resolveBodyCheck({ bodyCheck: 'elke-week' })).toBe('elke-week');
    expect(resolveBodyCheck({ bodyCheck: 'uit' })).toBe('uit');
    expect(resolveBodyCheck({ bodyCheck: 'soms' })).toBe('reden');
  });
});

describe('what worked hardest this week', () => {
  it('counts descending, climbing and backpack of the last seven days and leaves older ones out', () => {
    const load = weekLoad([log({ loss: 1000, gain: 600, kg: 9, minutes: 120 }), log({ loss: 400, kg: 9, minutes: 60 }), log({ completedDate: '2026-10-20', loss: 5000 })], TODAY);
    expect(load.descentM).toBe(1400);
    expect(load.climbM).toBe(600);
    expect(load.packHours).toBe(3);
    expect(load.packKg).toBe(9);
  });

  it('counts a less heavy descent with poles', () => {
    const l = log({ loss: 1000 });
    l.outdoorData!.poles = true;
    expect(weekLoad([l], TODAY).descentM).toBe(850);
  });

  it('gives nothing for a calm week', () => {
    expect(weekHotSpots([log({ loss: 300, gain: 200, minutes: 45 })], TODAY)).toEqual([]);
  });

  it('puts descending with backpack at upper legs, knees and shoulders, with one fact per place', () => {
    const hot = weekHotSpots([log({ loss: 1240, kg: 9, minutes: 210 })], TODAY);
    expect(hot.map((h) => h.group.id)).toEqual(['bovenbenen', 'knieen', 'schouders']);
    expect(hot[0].fact).toBe('1.240 m omlaag');
    expect(hot[1].fact).toBe('dalen met 9 kg rugzak');
    expect(hot[2].fact).toBe('3,5 uur met 9 kg');
  });

  it('takes at most three places, the heaviest first', () => {
    const hot = weekHotSpots([log({ loss: 2000, gain: 2200, kg: 12, minutes: 400 })], TODAY);
    expect(hot.length).toBe(3);
    expect(hot[0].level).toBeGreaterThanOrEqual(hot[1].level);
    expect(hot[1].level).toBeGreaterThanOrEqual(hot[2].level);
  });

  it('without backpack a descent counts one level lighter for the knees', () => {
    const at = DESCENT_LEVELS[1];
    const hot = weekHotSpots([log({ loss: at })], TODAY);
    expect(hot.find((h) => h.group.id === 'bovenbenen')?.level).toBe(2);
    expect(hot.find((h) => h.group.id === 'knieen')?.level).toBe(1);
  });

  it('puts a running week well above your own average at the calves, only from 15 km', () => {
    const runs = (date: string, km: number) => log({ completedDate: date, type: 'cardio', km, minutes: 60 });
    const before = [runs('2026-10-21', 10), runs('2026-10-14', 10), runs('2026-10-07', 10), runs('2026-09-30', 10)];
    const week = [runs('2026-10-27', 25)];
    const hot = weekHotSpots([...before, ...week], TODAY);
    expect(hot[0].group.id).toBe('kuiten');
    expect(hot[0].fact).toBe('25 km hardlopen');
    expect(weekHotSpots([...before, runs('2026-10-27', 12)], TODAY)).toEqual([]);
  });
});

describe('when the card comes', () => {
  it('not without reason', () => {
    expect(bodyCheckReasons(input())).toEqual([]);
  });

  it('comes with an open pain report, but not with muscle soreness or stiffness', () => {
    expect(bodyCheckReasons(input({ notes: [pain()] })).map((r) => r.kind)).toEqual(['pijn']);
    expect(bodyCheckReasons(input({ notes: [pain({ kind: 'spierpijn', date: TODAY })] }))).toEqual([]);
    expect(bodyCheckReasons(input({ notes: [pain({ resolvedDate: '2026-10-22' })] }))).toEqual([]);
  });

  it('comes with pain that a training gave this week', () => {
    const l = log({ completedDate: '2026-10-27' });
    l.painReports = [{ area: 'Knie', score: 4 }];
    expect(bodyCheckReasons(input({ logs: [l] })).map((r) => r.kind)).toEqual(['pijn']);
    l.painReports = [{ area: 'Knie', score: 1 }];
    expect(bodyCheckReasons(input({ logs: [l] }))).toEqual([]);
  });

  it('comes with an outlier in the leg index, not with a normally heavy build week', () => {
    // Every week around 12.5: no peak.
    expect(bodyCheckReasons(input({ legIndexOn: () => 12.5 }))).toEqual([]);
    // Earlier weeks 8 and this week 12.5: a quarter above it and over the limit.
    expect(bodyCheckReasons(input({ legIndexOn: (d) => (d >= '2026-10-22' ? 12.5 : 8) })).map((r) => r.kind)).toEqual(['zwaar']);
    // Over the limit, but not a quarter above your own median.
    expect(bodyCheckReasons(input({ legIndexOn: (d) => (d >= '2026-10-22' ? HEAVY_LEG_INDEX : 11) }))).toEqual([]);
    // Below the limit it never counts.
    expect(bodyCheckReasons(input({ legIndexOn: (d) => (d >= '2026-10-22' ? 11 : 2) }))).toEqual([]);
  });

  it('comes with a load at the highest level, also when the index is calm', () => {
    const reasons = bodyCheckReasons(input({ logs: [log({ loss: 2000, kg: 10, minutes: 300 })] }));
    expect(reasons.map((r) => r.kind)).toEqual(['zwaar']);
    expect(reasons[0].line).toBe('Een zware week: 2.000 m omlaag, 5 uur met 10 kg rugzak.');
  });

  it('comes the second morning after a trek and stays five days', () => {
    const events = [{ date: '2026-10-24', kind: 'tocht' as const }];
    const on = (today: string) => bodyCheckReasons(input({ today, events })).map((r) => r.kind);
    expect(on('2026-10-25')).toEqual([]);
    expect(on('2026-10-26')).toEqual(['tocht']);
    expect(on('2026-10-30')).toEqual(['tocht']);
    expect(on('2026-10-31')).toEqual([]);
    expect(AFTER_EVENT_FROM_DAYS).toBe(2);
  });

  it('recognizes a race, a trek period and a long mountain trek as event', () => {
    const events = bodyCheckEvents({
      leavePeriods: [{ id: 'p1', kind: 'trek', startDate: '2026-10-10', endDate: '2026-10-14' }, { id: 'p2', kind: 'free_days', startDate: '2026-10-01', endDate: '2026-10-03' }],
      logs: [log({ templateId: 'tpl_race', completedDate: '2026-10-18', type: 'cardio' }), log({ templateId: 'tpl_mountain_hike', completedDate: '2026-10-20', minutes: 300 }), log({ templateId: 'tpl_mountain_hike', completedDate: '2026-10-21', minutes: 90 })],
    });
    expect(events).toEqual([{ date: '2026-10-14', kind: 'tocht' }, { date: '2026-10-18', kind: 'wedstrijd' }, { date: '2026-10-20', kind: 'tocht' }]);
  });

  it('puts the pain reason first', () => {
    const reasons = bodyCheckReasons(input({ notes: [pain()], logs: [log({ loss: 2000, kg: 10, minutes: 300 })] }));
    expect(reasons.map((r) => r.kind)).toEqual(['pijn', 'zwaar']);
  });
});

describe('once per week and the three modes', () => {
  const reasonInput = input({ notes: [pain()] });
  const state = (mode: 'reden' | 'elke-week' | 'uit', checks: WeeklyHealthCheck[] | undefined, extra: { today?: string; isReviewDay?: boolean } = {}) =>
    bodyCheckState({ ...reasonInput, today: extra.today ?? TODAY, mode, checks, isReviewDay: extra.isReviewDay ?? false });

  it('the Sunday and the Monday after it belong to the same week', () => {
    expect(checkWeekStart('2026-10-25')).toBe('2026-10-19');
    expect(checkWeekStart('2026-10-26')).toBe('2026-10-19');
    expect(checkWeekStart('2026-10-27')).toBe('2026-10-26');
    expect(checkWeekStart('2026-11-01')).toBe('2026-10-26');
  });

  it('Alleen als er reden is: shows with a reason, not without', () => {
    expect(state('reden', undefined).show).toBe(true);
    expect(bodyCheckState({ ...input(), mode: 'reden', checks: undefined, isReviewDay: true }).show).toBe(false);
  });

  it('Elke week: also without reason, but only on the day of the review', () => {
    const none = { ...input(), mode: 'elke-week' as const, checks: undefined };
    expect(bodyCheckState({ ...none, isReviewDay: true }).show).toBe(true);
    expect(bodyCheckState({ ...none, isReviewDay: false }).show).toBe(false);
  });

  it('Uit: never', () => {
    expect(state('uit', undefined, { isReviewDay: true }).show).toBe(false);
  });

  it('an answer closes the week, also if a second reason comes afterwards', () => {
    const answered: WeeklyHealthCheck[] = [{ weekStart: '2026-10-26', trouble: 'geen' }];
    expect(state('reden', answered).show).toBe(false);
    // Another week counts apart.
    expect(state('reden', answered, { today: '2026-11-03' }).show).toBe(true);
  });

  it('Niet nu hides it for today and brings it back tomorrow', () => {
    const later: WeeklyHealthCheck[] = [{ weekStart: '2026-10-26', trouble: 'geen', laterOn: TODAY }];
    expect(weekHandled(later, '2026-10-26', TODAY)).toBe(true);
    expect(weekHandled(later, '2026-10-26', '2026-10-29')).toBe(false);
    expect(state('reden', later).show).toBe(false);
    expect(state('reden', later, { today: '2026-10-29' }).show).toBe(true);
  });
});

describe('the rows of the card', () => {
  it('puts the place of an open pain report on top and fills up to three', () => {
    const logs = [log({ loss: 1240, kg: 9, minutes: 210 })];
    const reasons = bodyCheckReasons(input({ notes: [pain()], logs }));
    const rows = bodyCheckRows({ notes: [pain()], logs, today: TODAY, reasons });
    expect(rows.length).toBe(3);
    expect(rows[0]).toMatchObject({ label: 'Knie rechts', pain: true, spotId: 'knie-r' });
    // The knees as a group do not come in again.
    expect(rows.map((r) => r.label)).toEqual(['Knie rechts', 'Bovenbenen', 'Schouders']);
  });

  it('without a pain reason gives only what worked hardest', () => {
    const logs = [log({ loss: 1240, kg: 9, minutes: 210 })];
    const rows = bodyCheckRows({ notes: [pain()], logs, today: TODAY, reasons: [{ kind: 'zwaar', line: 'x' }] });
    expect(rows.every((r) => !r.pain)).toBe(true);
  });

  it('the line of a heavy week names at most two facts', () => {
    expect(heavyWeekLine(weekLoad([log({ loss: 1240, gain: 2500, kg: 9, minutes: 210 })], TODAY))).toBe('Een zware week: 1.240 m omlaag, 3,5 uur met 9 kg rugzak.');
    expect(heavyWeekLine(weekLoad([], TODAY))).toBe('Een zware week voor je benen.');
  });
});

describe('what can help', () => {
  const lowerBack = spotById('onderrug')!;
  const thigh = spotById('dij-r')!;

  it('gives for pain the care text of the place, two stretches and the physio lines', () => {
    const s = suggestionFor(lowerBack, 'pijn');
    expect(s.help).toBe(careForSpot(lowerBack).whenSore[0]);
    expect(s.stretches).toHaveLength(2);
    expect(s.minutes).toBeGreaterThanOrEqual(1);
    expect(s.physio.length).toBeGreaterThan(0);
  });

  it('keeps the red flag separate from the physio line', () => {
    expect(suggestionFor(spotById('nek')!, 'pijn').direct).toBeTruthy();
  });

  it('gives for muscle soreness and stiffness a sentence of its own with source and no physio lines', () => {
    for (const kind of ['spierpijn', 'stijf'] as const) {
      const s = suggestionFor(thigh, kind);
      expect(s.help).toMatch(/kan helpen|kunnen helpen/);
      expect(s.help).not.toMatch(/voorkom/i);
      expect(s.source).toMatch(/bewijs/);
      expect(s.physio).toEqual([]);
    }
  });

  it('says can help everywhere and never prevents', () => {
    for (const spot of BODY_SPOTS) for (const kind of ['spierpijn', 'stijf', 'pijn'] as const) expect(suggestionFor(spot, kind).help, `${spot.id} ${kind}`).not.toMatch(/voorkomt/i);
  });
});

describe('the day of the review', () => {
  it('follows the setting of the review', () => {
    expect(isReviewDay(7, 'both')).toBe(true);
    expect(isReviewDay(1, 'both')).toBe(true);
    expect(isReviewDay(3, 'both')).toBe(false);
    expect(isReviewDay(1, 'sunday')).toBe(false);
    expect(isReviewDay(7, 'monday')).toBe(false);
  });
});

describe('the mark of the week', () => {
  const week = '2026-10-26';

  it('Voel me fris closes the week, and removes an earlier Niet nu', () => {
    expect(answerWeek(undefined, week, { kind: 'fris' })).toEqual([{ weekStart: week, trouble: 'geen' }]);
    expect(answerWeek([{ weekStart: week, trouble: 'geen', laterOn: '2026-10-27' }], week, { kind: 'fris' })).toEqual([{ weekStart: week, trouble: 'geen' }]);
  });

  it('Niet nu adds the day, but leaves a given answer standing', () => {
    expect(answerWeek(undefined, week, { kind: 'later', today: TODAY })).toEqual([{ weekStart: week, trouble: 'geen', laterOn: TODAY }]);
    const done = [{ weekStart: week, trouble: 'geen' as const }];
    expect(answerWeek(done, week, { kind: 'later', today: TODAY })).toBe(done);
  });

  it('a pain report writes the place and the severity for the coach line, a second keeps the heaviest', () => {
    const first = answerWeek(undefined, week, { kind: 'melding', soreness: false, area: 'Knie', severity: 'matig' });
    expect(first).toEqual([{ weekStart: week, trouble: 'wel_gewoon', area: 'Knie', severity: 'matig' }]);
    const second = answerWeek(first, week, { kind: 'melding', soreness: false, area: 'Kuit', severity: 'licht' });
    expect(second[0]).toMatchObject({ area: 'Knie', severity: 'matig' });
    const third = answerWeek(first, week, { kind: 'melding', soreness: false, area: 'Kuit', severity: 'ernstig' });
    expect(third[0]).toMatchObject({ area: 'Kuit', severity: 'ernstig' });
  });

  it('a heavier answer of this week stays on a new pain report', () => {
    for (const trouble of ['niet_kunnen', 'minder'] as const) {
      const heavy = [{ weekStart: week, trouble, area: 'Rug', severity: 'mild' as const }];
      expect(answerWeek(heavy, week, { kind: 'melding', soreness: false, area: 'Knie', severity: 'ernstig' })).toEqual(heavy);
    }
  });

  it('muscle soreness and stiffness close the week without making it a complaint', () => {
    expect(answerWeek(undefined, week, { kind: 'melding', soreness: true, area: 'Quadriceps', severity: 'licht' })).toEqual([{ weekStart: week, trouble: 'geen' }]);
    const pain = answerWeek(undefined, week, { kind: 'melding', soreness: false, area: 'Knie', severity: 'matig' });
    expect(answerWeek(pain, week, { kind: 'fris' })).toEqual(pain);
  });

  it('keeps at most 26 weeks and sorts by week', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ weekStart: `2025-0${(i % 9) + 1}-01`, trouble: 'geen' as const }));
    const out = answerWeek(many, week, { kind: 'fris' });
    expect(out.length).toBeLessThanOrEqual(26);
    expect(out.at(-1)?.weekStart).toBe(week);
  });
});

describe('an answer about the pain this morning softens the line', () => {
  const part = pain().bodyPart;
  const line = (checkIns: BodyCheckInput['checkIns'], over: Partial<BodyCheckInput> = {}) =>
    bodyCheckReasons(input({ notes: [pain()], checkIns, ...over }))[0]?.line;
  const asking = `Je meldde pijn aan je ${part.toLowerCase()}. Hoe is het nu?`;

  it('states the answer of today and no longer asks', () => {
    expect(line([{ date: TODAY, spot: { area: part.split(' ')[0], score: 3 } }])).toBe(`Pijn aan je ${part.split(' ')[0].toLowerCase()}: vanochtend gaf je 3 van 10 aan.`);
  });
  it('keeps asking after an answer of yesterday, about another spot, or without a spot', () => {
    expect(line([{ date: '2026-10-27', spot: { area: part.split(' ')[0], score: 3 } }])).toBe(asking);
    expect(line([{ date: TODAY, spot: { area: 'Schouder', score: 3 } }])).toBe(asking);
    expect(line([{ date: TODAY, allNormal: true }])).toBe(asking);
  });
  const area = part.split(' ')[0];
  const morning = [{ date: TODAY, spot: { area, score: 1 } }];
  const painOn = (date: string, at: string, score = 4) => {
    const l = log({ completedDate: date });
    l.painReports = [{ area: at, score }];
    return l;
  };
  it('names no side, because the score has none', () => {
    expect(line(morning)).toBe(`Pijn aan je ${area.toLowerCase()}: vanochtend gaf je 1 van 10 aan.`);
  });
  it('keeps asking about pain reported today, after the score', () => {
    expect(line(morning, { notes: [pain({ date: TODAY })] })).toBe(asking);
    expect(bodyCheckReasons(input({ logs: [painOn(TODAY, area, 7)], checkIns: morning }))[0].line).toBe('Een training gaf deze week pijn. Hoe voelt het nu?');
  });
  it('keeps asking when another spot or the other side hurts too', () => {
    expect(line(morning, { notes: [pain(), pain({ id: 'n2', bodyPart: 'Scheen links' })] })).not.toContain('vanochtend');
    expect(line(morning, { notes: [pain(), pain({ id: 'n2', bodyPart: `${area} links` })] })).not.toContain('vanochtend');
    expect(bodyCheckReasons(input({ logs: [painOn('2026-10-26', 'Scheen'), painOn('2026-10-27', area)], checkIns: morning }))[0].line).toBe('Een training gaf deze week pijn. Hoe voelt het nu?');
  });

  it('softens the line for pain from a training too', () => {
    const l = log({ completedDate: '2026-10-27' });
    l.painReports = [{ area: 'Knie', score: 4 }];
    expect(bodyCheckReasons(input({ logs: [l], checkIns: [{ date: TODAY, spot: { area: 'Knie', score: 0 } }] }))[0]).toEqual({ kind: 'pijn', line: 'Pijn aan je knie: vanochtend gaf je 0 van 10 aan.' });
  });
});
