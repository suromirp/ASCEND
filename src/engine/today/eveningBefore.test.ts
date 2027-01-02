// The clock is fixed to Europe/Amsterdam, because the evening and the dark depend on it.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { buildTemplates } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { climbHikes } from '../../test/fixtures/climbLogs';
import { dayOrder } from '../week/dayOrder';
import { routeTarget, walkShortText } from '../route/routeTarget';
import {
  DEFAULT_EVENING_TIME,
  EVENING_NOTICE_ID,
  MAX_LINES,
  cleanEveningTime,
  eveningBefore,
  eveningNotice,
  eveningNoticeAt,
  isEveningNow,
  lampLine,
  resolveEveningBefore,
  type EveningInput,
} from './eveningBefore';

const PLACE = { lat: 52.1, lon: 5.1 };
// A Wednesday; tomorrow is Thursday.
const TODAY = '2026-11-11';
const TOMORROW = '2026-11-12';
const at = (date: string, h: number, m = 0) => {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m);
};

const LONG_RUN: SessionTemplate = { id: 'tpl_long_run', name: 'Lange duurloop', type: 'cardio', durationVariants: { full: 100 } };
const EASY_RUN: SessionTemplate = { id: 'tpl_easy_run', name: 'Rustige duurloop', type: 'cardio', durationVariants: { full: 40 } };
const UPPER: SessionTemplate = { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', durationVariants: { full: 50 } };
const REST: SessionTemplate = { id: 'tpl_rest', name: 'Rustdag', type: 'recovery', durationVariants: { full: 0 } };
const RUCK: SessionTemplate = { id: 'tpl_ruck_walk', name: 'Rugzakwandeling', type: 'hiking', durationVariants: { full: 60 }, outdoorTarget: { backpackWeightKg: 8 } };

const plan = (id: string, templateId: string, date = TOMORROW, order = 0): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-11-09', status: 'planned', order,
});

const byId = new Map([LONG_RUN, EASY_RUN, UPPER, REST, RUCK].map((t) => [t.id, t]));

function input(over: Partial<EveningInput> = {}): EveningInput {
  return {
    now: at(TODAY, 20, 30),
    settings: resolveEveningBefore({}),
    planned: [plan('p1', 'tpl_long_run')],
    logs: [],
    templateById: byId,
    program: null,
    forecast: makeForecast(TODAY, () => ({ tempC: 6, feelsC: 3 }), { sunrise: '07:52', sunset: '16:53' }),
    weatherOn: true,
    clothingOn: true,
    place: PLACE,
    showWatchStatus: true,
    routeOn: false,
    ...over,
  };
}

describe('the setting', () => {
  it('is on by default from 20:00, the notification off', () => {
    expect(resolveEveningBefore({})).toEqual({ on: true, time: '20:00', notice: false });
    expect(DEFAULT_EVENING_TIME).toBe('20:00');
  });
  it('reads any time from noon on', () => {
    expect(cleanEveningTime('21:00')).toBe('21:00');
    expect(cleanEveningTime('20:37')).toBe('20:37');
    expect(cleanEveningTime('11:59')).toBeUndefined();
    expect(resolveEveningBefore({ eveningBeforeTime: 'kapot' }).time).toBe('20:00');
  });
});

describe('the limit of 20:00 and midnight in Europe/Amsterdam', () => {
  it('19:59 not yet, 20:00 yes, 23:59 still', () => {
    expect(eveningBefore(input({ now: at(TODAY, 19, 59) }))).toBeUndefined();
    expect(eveningBefore(input({ now: at(TODAY, 20, 0) }))?.date).toBe(TOMORROW);
    expect(eveningBefore(input({ now: at(TODAY, 23, 59) }))?.date).toBe(TOMORROW);
  });
  it('after midnight tomorrow is today: no card anymore', () => {
    // At midnight the training is on today, on the mission card.
    expect(eveningBefore(input({ now: at(TOMORROW, 0, 0) }))).toBeUndefined();
    expect(isEveningNow(at(TOMORROW, 0, 30), '20:00')).toBe(false);
  });
  it('follows the chosen time', () => {
    const settings = resolveEveningBefore({ eveningBeforeTime: '22:00' });
    expect(eveningBefore(input({ settings, now: at(TODAY, 21, 30) }))).toBeUndefined();
    expect(eveningBefore(input({ settings, now: at(TODAY, 22, 0) }))).toBeDefined();
  });
  it('off is off', () => {
    expect(eveningBefore(input({ settings: resolveEveningBefore({ eveningBefore: false }) }))).toBeUndefined();
  });
});

describe('the lines', () => {
  it('long run on a dark weekday evening: weather and clothing, lamp, drinking', () => {
    const view = eveningBefore(input())!;
    expect(view.title).toBe('Morgen 18:00, Lange duurloop, 100 min');
    expect(view.lines[0]).toMatch(/^6 graden, voelt als 3|^6 graden/);
    expect(view.lines.some((l) => /^Donker vanaf 16:\d\d, neem een lampje mee\.$/.test(l))).toBe(true);
    expect(view.lines.some((l) => l.startsWith('Drinken mee: je zweet ongeveer'))).toBe(true);
    expect(view.lines.length).toBeLessThanOrEqual(MAX_LINES);
  });
  it('an early start before sunrise: dark until', () => {
    // An own habit: three runs at 06:00 on a weekday.
    const logs: SessionLog[] = ['2026-11-03', '2026-11-05', '2026-11-10'].map((d, i) => ({
      id: `l${i}`, templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 60,
      completedDate: d, completedAt: at(d, 7, 0).toISOString(),
    }) as SessionLog);
    const view = eveningBefore(input({ logs, planned: [plan('p1', 'tpl_easy_run')] }))!;
    expect(view.title).toBe('Morgen 06:00, Rustige duurloop, 40 min');
    expect(view.lines.some((l) => /^Donker tot 0[78]:\d\d, neem een lampje mee\.$/.test(l))).toBe(true);
  });
  it('at most four lines, the dry fact first', () => {
    const view = eveningBefore(input({ routeOn: true, watchStatus: () => 'sent' }))!;
    expect(view.lines).toHaveLength(MAX_LINES);
    // The route drops off as the last in rank; the watch stays.
    expect(view.lines).toContain('Staat op je horloge.');
    expect(view.lines.some((l) => l.startsWith('Route'))).toBe(false);
  });
  it('no route if you chose Loopband for tomorrow; a broken or unknown choice is Buiten', () => {
    const treadmill = eveningBefore(input({ planned: [plan('p1', 'tpl_easy_run')], routeOn: true, watchStatus: () => 'sent', forecast: undefined, trainingPlaces: { p1: 'run_treadmill' } }))!;
    expect(treadmill.lines.some((l) => l.startsWith('Route '))).toBe(false);
    for (const broken of [{ p1: 42 }, { p1: 'bestaat_niet' }, { anders: 'run_treadmill' }]) {
      const view = eveningBefore(input({ planned: [plan('p1', 'tpl_easy_run')], routeOn: true, forecast: undefined, trainingPlaces: broken }))!;
      expect(view.lines.some((l) => l.startsWith('Route '))).toBe(true);
    }
  });

  it('the route if Route voorstellen is on', () => {
    const view = eveningBefore(input({ planned: [plan('p1', 'tpl_easy_run')], routeOn: true, forecast: undefined }))!;
    expect(view.lines.some((l) => /^Route [\d,]+ km: kies hem in de Briefing\.$/.test(l))).toBe(true);
  });
  it('a walking training outdoors gets the route too; a recovery walk (no Briefing) is never here', () => {
    const ruck = eveningBefore(input({ planned: [plan('p1', 'tpl_ruck_walk')], routeOn: true, forecast: undefined }))!;
    // 60 minutes by the hiking norm: 4 km.
    expect(ruck.lines).toContain('Route 1 uur, ongeveer 4 km: kies hem in de Briefing.');
    const recovery: SessionTemplate = { id: 'tpl_herstel', name: 'Herstelwandeling', type: 'recovery', durationVariants: { full: 45 } };
    const view = eveningBefore(input({ planned: [plan('p1', 'tpl_herstel')], templateById: new Map([...byId, [recovery.id, recovery]]), routeOn: true, forecast: undefined }));
    expect(view?.lines.some((l) => l.startsWith('Route ')) ?? false).toBe(false);
  });
  it('the route counts the backpack with your body weight and own climbing pace, just like the Briefing', () => {
    const heavy: SessionTemplate = { id: 'tpl_mountain_hike', name: 'Bergtocht', type: 'hiking', sport: 'hiking', durationVariants: { full: 180 }, outdoorTarget: { targetElevationM: 500, backpackWeightKg: 14 } };
    const logs = climbHikes(2);
    const line = (bodyKg?: number) => eveningBefore(input({ planned: [plan('p1', heavy.id)], templateById: new Map([...byId, [heavy.id, heavy]]), logs, routeOn: true, forecast: undefined, bodyKg }))!
      .lines.find((l) => l.startsWith('Route '));
    expect(line(75)).toBe(`Route ${walkShortText(routeTarget({ template: heavy, date: TOMORROW, logs, bodyKg: 75 }))}: kies hem in de Briefing.`);
    expect(line(75)).toBe('Route 3 uur, ongeveer 8 km: kies hem in de Briefing.');
    expect(line(undefined)).toBe('Route 3 uur, ongeveer 8,5 km: kies hem in de Briefing.');
  });
  it('backpack with weight for a backpack training', () => {
    const view = eveningBefore(input({ planned: [plan('p1', 'tpl_ruck_walk')] }))!;
    expect(view.lines).toContain('Rugzak 8 kg.');
  });
  it('the state on your watch, only if showing it is on', () => {
    expect(eveningBefore(input({ watchStatus: () => 'pending' }))!.lines).toContain('Nog niet op je horloge.');
    expect(eveningBefore(input({ watchStatus: () => 'pending', showWatchStatus: false }))!.lines).not.toContain('Nog niet op je horloge.');
    // Not connected: no line, the sheet "Je horloge" says so.
    expect(eveningBefore(input({ watchStatus: () => 'unlinked' }))!.lines.some((l) => /horloge/.test(l))).toBe(false);
  });
});

describe('randgevallen', () => {
  it('the day itself after the training of today: the card is about tomorrow', () => {
    const planned = [plan('t1', 'tpl_upper_a', TODAY), plan('p1', 'tpl_long_run')];
    const logs = [{ id: 'l1', plannedSessionId: 't1', templateId: 'tpl_upper_a', type: 'strength', variant: 'full', durationMinutes: 50, completedDate: TODAY, completedAt: at(TODAY, 18).toISOString() } as SessionLog];
    expect(eveningBefore(input({ planned, logs }))?.date).toBe(TOMORROW);
    // Before the evening starts the finished card already says "Morgen: ...", so nothing here.
    expect(eveningBefore(input({ planned, logs, now: at(TODAY, 19, 0) }))).toBeUndefined();
  });
  it('tomorrow nothing planned or a rest day: no card', () => {
    expect(eveningBefore(input({ planned: [] }))).toBeUndefined();
    expect(eveningBefore(input({ planned: [plan('r', 'tpl_rest')] }))).toBeUndefined();
  });
  it('tomorrow vacation: no card', () => {
    const leavePeriods: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: TOMORROW, endDate: '2026-11-15' }];
    expect(eveningBefore(input({ leavePeriods }))).toBeUndefined();
  });
  it('tomorrow vacation with a training you put there yourself: the card of that training', () => {
    const leavePeriods: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: TOMORROW, endDate: '2026-11-15' }];
    const planned = [{ ...plan('mine', 'tpl_easy_run'), status: 'moved' as const, lock: { by: 'user' as const, at: '2026-11-01T08:00:00.000Z' } }];
    expect(eveningBefore(input({ leavePeriods, planned }))).toMatchObject({ kind: 'training', date: TOMORROW });
  });
  it('tomorrow a trek: the backpack if it is known', () => {
    const leavePeriods: LeavePeriod[] = [{ id: 't', kind: 'trek', startDate: TOMORROW, endDate: '2026-11-13', trek: { name: 'Veluwetocht', packKg: 11 } } as LeavePeriod];
    expect(eveningBefore(input({ leavePeriods }))).toEqual({ kind: 'trek', date: TOMORROW, title: 'Morgen: Veluwetocht', lines: ['Rugzak 11 kg.'] });
    const bare: LeavePeriod[] = [{ id: 't', kind: 'trek', startDate: TOMORROW, endDate: '2026-11-13', trek: { name: 'Veluwetocht' } } as LeavePeriod];
    expect(eveningBefore(input({ leavePeriods: bare }))).toBeUndefined();
  });
  it('sick: no card', () => {
    expect(eveningBefore(input({ illnessEpisodes: [{ id: 'z', kind: 'below_neck', startDate: '2026-11-10' }] }))).toBeUndefined();
  });
  it('tomorrow two trainings: both in the heading, the lines together', () => {
    const view = eveningBefore(input({ planned: [plan('p1', 'tpl_long_run', TOMORROW, 0), plan('p2', 'tpl_ruck_walk', TOMORROW, 1)] }))!;
    expect(view.title).toBe('Morgen 18:00, Lange duurloop, 100 min en later Rugzakwandeling, 60 min');
    expect(view.lines.length).toBeLessThanOrEqual(MAX_LINES);
    // The lamp shows once, also when both trainings fall in the dark.
    expect(view.lines.filter((l) => l.includes('lampje'))).toHaveLength(1);
  });
  it('no weather or no network: the weather line drops out, the rest stays', () => {
    const view = eveningBefore(input({ forecast: undefined }))!;
    expect(view.lines.some((l) => /graden/.test(l))).toBe(false);
    expect(view.lines.some((l) => l.includes('lampje'))).toBe(true);
    expect(view.lines).toContain('Drinken mee voor 100 min.');
  });
  it('never an empty card: indoors without watch and without weather there is nothing', () => {
    expect(eveningBefore(input({ planned: [plan('p1', 'tpl_upper_a')], forecast: undefined }))).toBeUndefined();
  });
  it('a training of tomorrow that is already logged does not count', () => {
    const logs = [{ id: 'l1', plannedSessionId: 'p1', templateId: 'tpl_long_run', type: 'cardio', variant: 'full', durationMinutes: 100, completedDate: TOMORROW, completedAt: at(TOMORROW, 8).toISOString() } as SessionLog];
    expect(eveningBefore(input({ logs }))).toBeUndefined();
  });
  it('a skipped training of tomorrow does not count', () => {
    expect(eveningBefore(input({ planned: [{ ...plan('p1', 'tpl_long_run'), status: 'skipped' }] }))).toBeUndefined();
  });
  it('no dashes in the lines', () => {
    const view = eveningBefore(input({ routeOn: true, watchStatus: () => 'failed' }))!;
    for (const l of [view.title, ...view.lines]) expect(l).not.toMatch(/[–—]/);
  });
});

describe('the parts the card draws', () => {
  const HILLS: SessionTemplate = { id: 'tpl_hill_intervals', name: 'Heuvelintervallen', type: 'cardio', durationVariants: { full: 35 } };
  // Felt temperature 7: an easy run counts as 13 and intervals as 16, on both sides of a limit at one degree colder.
  const cool = makeForecast(TODAY, () => ({ tempC: 11, feelsC: 6, windKmh: 30 }), { sunrise: '07:52', sunset: '23:00' });
  const two = (over: Partial<EveningInput> = {}) => eveningBefore(input({
    planned: [plan('easy', 'tpl_easy_run', TOMORROW, 0), plan('hills', HILLS.id, TOMORROW, 2)],
    templateById: new Map([...byId, [HILLS.id, HILLS]]), forecast: cool, clothingAdjust: () => -1, ...over,
  }))!;

  it('two runs: the order of the day plan, one hour, and the weather once', () => {
    const view = two();
    expect(view.parts!.map((p) => p.template.name)).toEqual(['Heuvelintervallen', 'Rustige duurloop']);
    expect(view.parts!.map((p) => p.later)).toEqual([false, true]);
    expect(view.title).toBe('Morgen 18:00, Heuvelintervallen, 35 min en later Rustige duurloop, 40 min');
    expect(view.weather).toMatchObject({ tempC: 11, feelsC: 6, wind: { text: '30 km/u', warn: false }, rain: { text: 'droog', warn: false } });
    expect(view.parts!.every((p) => p.weather === undefined)).toBe(true);
  });
  it('each training has its own clothes, and the notice says which belong to which', () => {
    const view = two();
    expect(view.parts!.map((p) => p.wear)).toEqual([['thinLongSleeves', 'shorts', 'warmUpJacket'], ['thinLongSleeves', 'longTights', 'windJacket']]);
    expect(view.lines.filter((l) => l.includes('graden'))).toHaveLength(1);
    expect(view.lines).toContain('Heuvelintervallen: dun shirt met lange mouwen en korte broek. Warm op met een jack aan en trek dat uit voor de eerste serie.');
    expect(view.lines.some((l) => l.startsWith('Rustige duurloop: dun shirt met lange mouwen en lange tight.'))).toBe(true);
  });
  it('the second training says how many hours after the first', () => {
    expect(two().parts!.map((p) => p.gapHours)).toEqual([undefined, 5]);
    expect(two().tooMuch).toBeUndefined();
  });
  it('for every pair the card follows the day plan: the hours between, and a warning when it is too much', () => {
    const all = buildTemplates();
    const templateById = new Map(all.map((t) => [t.id, t]));
    let gaps = 0;
    let warned = 0;
    for (const a of all) for (const b of all) {
      const planned = [plan('a', a.id, TOMORROW, 0), plan('b', b.id, TOMORROW, 1)];
      const view = two({ planned, templateById, forecast: undefined });
      if (view?.parts?.length !== 2) continue;
      const advice = dayOrder(planned, [], templateById);
      expect(view.tooMuch === true, `${a.id} ${b.id}`).toBe(advice?.avoid === true);
      if (advice) expect(view.parts.map((p) => p.session.id)).toEqual(advice.order);
      expect(view.parts[1].gapHours).toBe(advice?.gapHours);
      if (view.parts[1].gapHours !== undefined) gaps++;
      if (view.tooMuch) warned++;
    }
    expect(gaps).toBeGreaterThan(10);
    expect(warned).toBeGreaterThan(5);
  });
  it('a run before seven in the morning has a sky too', () => {
    const logs = ['2026-11-03', '2026-11-05', '2026-11-10'].map((d, i) => ({ id: `l${i}`, templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 40, completedDate: d, completedAt: at(d, 6, 40).toISOString() }) as SessionLog);
    const view = eveningBefore(input({ logs, planned: [plan('p1', 'tpl_easy_run')] }))!;
    expect(view.parts![0].start).toBe('06:00');
    expect(view.weather).toMatchObject({ night: true });
    expect(view.weather!.sky).toBeDefined();
  });
  it('with the weather line off the card still says which place the clothes are for', () => {
    const failed = two({ weatherOn: false, placeWeather: { sessionId: 'hills', name: 'Verwegdal', state: 'failed' } });
    expect(failed.parts![0].place).toEqual({ name: 'Verwegdal', failed: true });
    const shown = two({ weatherOn: false, placeWeather: { sessionId: 'hills', name: 'Verwegdal', state: 'shown', forecast: cool } });
    expect(shown.lines.find((l) => l.startsWith('Heuvelintervallen'))).toMatch(/^Heuvelintervallen, in Verwegdal: /);
  });
  it('strength beside a walk: weather and clothes stay one line, so the notice keeps the watch', () => {
    const strength = [...byId.values()].find((t) => t.type === 'strength')!;
    const view = eveningBefore(input({ planned: [plan('s', strength.id, TOMORROW, 0), plan('w', 'tpl_ruck_walk', TOMORROW, 1)], watchStatus: (s) => (s.id === 'w' ? 'pending' : undefined) }))!;
    expect(view.lines[0]).toMatch(/graden.*\. \S/);
    expect(view.lines).toContain('Nog niet op je horloge.');
  });
  it('a usual hour before the one of the training above it is later too', () => {
    const logs = ['2026-11-03', '2026-11-05', '2026-11-10'].map((d, i) => ({ id: `l${i}`, templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 40, completedDate: d, completedAt: at(d, 6, 40).toISOString() }) as SessionLog);
    const view = two({ logs });
    expect(view.parts!.map((p) => p.later)).toEqual([false, true]);
  });
  it('on a treadmill nothing of the weather is drawn', () => {
    const view = two({ trainingPlaces: { easy: 'run_treadmill' } });
    expect(view.parts![1]).toMatchObject({ wear: [], later: false });
    expect(view.parts![1].start).toBeUndefined();
    expect(view.parts![1].lamp).toBeUndefined();
    const long = two({ planned: [plan('p1', 'tpl_long_run')], trainingPlaces: { p1: 'long_run_treadmill' } });
    expect(long.parts![0].drink).toEqual({});
    expect(long.lines).toEqual(['Drinken mee voor 100 min.']);
  });
  it('the climb of a saved route stands on the card', () => {
    const points = [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0.01 }];
    const view = two({ routeOn: true, routeOf: () => ({ points, distanceM: 6000, ascentM: 212 }) });
    expect(view.parts![0].route?.ascentM).toBe(210);
  });
  it('another place gives that training its own weather, so nothing is shared', () => {
    const there = makeForecast(TODAY, () => ({ tempC: 2, feelsC: 2 }), { sunrise: '07:52', sunset: '23:00' });
    const view = two({ placeWeather: { sessionId: 'hills', name: 'Verwegdal', state: 'shown', forecast: there } });
    expect(view.weather).toBeUndefined();
    expect(view.parts!.map((p) => p.weather?.tempC)).toEqual([2, 11]);
    expect(view.parts![0].weather?.place).toEqual({ name: 'Verwegdal', failed: false });
  });
  it('bad weather is marked, and a clear evening after sunset is a night', () => {
    const storm = makeForecast(TODAY, () => ({ tempC: 6, feelsC: 1, windKmh: 60, gustKmh: 95, precipMm: 3 }), { sunrise: '07:52', sunset: '16:53' });
    const w = eveningBefore(input({ forecast: storm }))!.weather!;
    expect(w.wind).toEqual({ text: 'storm, vlagen tot 95 km/u', warn: true });
    expect(w.rain.warn).toBe(true);
    expect(eveningBefore(input())!.weather!.night).toBe(true);
    expect(two().weather!.night).toBe(false);
  });
  it('a saved route gives its line and length; without one only the length to look for', () => {
    const points = [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0.01 }, { lat: 0, lon: 0.02 }];
    const saved = two({ routeOn: true, routeOf: (s) => (s.id === 'easy' ? { points, distanceM: 5630, ascentM: 12 } : undefined) });
    expect(saved.parts![1].route).toEqual({ points, km: 5.6 });
    expect(saved.parts![0].route?.points).toBeUndefined();
    expect(saved.parts![0].route?.km).toBeGreaterThan(0);
  });
  it('the lamp, the pack and the drink are facts of their own', () => {
    const [run] = eveningBefore(input())!.parts!;
    expect(run.lamp).toEqual({ word: 'vanaf', time: '16:53' });
    expect(run.drink?.liters).toBeGreaterThan(0);
    expect(eveningBefore(input({ planned: [plan('p1', 'tpl_ruck_walk')] }))!.parts![0].packKg).toBe(8);
  });
});

describe('the notification', () => {
  it('today at the time of the switch, if it is still to come', () => {
    expect(eveningNoticeAt(at(TODAY, 18), '20:00')?.getTime()).toBe(at(TODAY, 20).getTime());
    expect(eveningNoticeAt(at(TODAY, 20, 1), '20:00')).toBeUndefined();
  });
  it('the same lines as the card, or nothing', () => {
    const view = eveningBefore(input())!;
    const n = eveningNotice(view, at(TODAY, 20), 'ascend-meldingen')!;
    expect(n.id).toBe(EVENING_NOTICE_ID);
    expect(n.title).toBe(view.title);
    expect(n.body).toBe(view.lines[0]);
    expect(n.largeBody).toBe(view.lines.join('\n'));
    expect(eveningNotice(undefined, at(TODAY, 20), 'ascend-meldingen')).toBeUndefined();
  });
});

// Summer and winter time in Europe/Amsterdam: one Sunday lasts 23 hours, another 25. The card calculates with
// calendar dates and the clock of the device, not by adding 24 hours.
describe('the day of summer and winter time', () => {
  const nodark = (date: string) => makeForecast(date, () => ({ tempC: 8, feelsC: 6 }), { sunrise: '07:00', sunset: '20:00' });
  const base = (today: string, over: Partial<EveningInput> = {}) => {
    const tomorrow = addDays(today, 1);
    return input({
      now: at(today, 20, 30),
      planned: [plan('p1', 'tpl_long_run', tomorrow)],
      forecast: nodark(today),
      ...over,
    });
  };

  it('the test really runs on Europe/Amsterdam', () => {
    expect(at('2026-03-28', 12).getTimezoneOffset()).toBe(-60);
    expect(at('2026-03-29', 12).getTimezoneOffset()).toBe(-120);
    expect(at('2026-10-24', 12).getTimezoneOffset()).toBe(-120);
    expect(at('2026-10-25', 12).getTimezoneOffset()).toBe(-60);
  });
  it('Saturday evening 28 March: tomorrow is the day of 23 hours', () => {
    expect(eveningBefore(base('2026-03-28'))?.date).toBe('2026-03-29');
  });
  it('Sunday evening 29 March: tomorrow is Monday 30 March', () => {
    expect(eveningBefore(base('2026-03-29'))?.date).toBe('2026-03-30');
  });
  it('Saturday evening 24 October: tomorrow is the day of 25 hours', () => {
    expect(eveningBefore(base('2026-10-24'))?.date).toBe('2026-10-25');
  });
  it('Sunday evening 25 October: tomorrow is Monday 26 October', () => {
    expect(eveningBefore(base('2026-10-25'))?.date).toBe('2026-10-26');
  });
  it('the limit of 20:00 and 23:59 also applies on the change day', () => {
    for (const today of ['2026-03-29', '2026-10-25']) {
      expect(eveningBefore(base(today, { now: at(today, 19, 59) }))).toBeUndefined();
      expect(eveningBefore(base(today, { now: at(today, 20, 0) }))).toBeDefined();
      expect(eveningBefore(base(today, { now: at(today, 23, 59) }))).toBeDefined();
    }
  });
  it('after midnight tomorrow is today: the training of the change day itself gets no card anymore', () => {
    // At midnight on the Sunday of 23 hours the training of that day is on the mission. The card is about Monday only
    // from 20:00.
    const planned = [plan('p1', 'tpl_long_run', '2026-03-29')];
    expect(eveningBefore(base('2026-03-28', { now: at('2026-03-29', 0, 0), planned }))).toBeUndefined();
    expect(eveningBefore(base('2026-03-28', { now: at('2026-03-29', 12, 0), planned }))).toBeUndefined();
    expect(eveningBefore(base('2026-03-28', { now: at('2026-03-28', 20, 0), planned }))?.date).toBe('2026-03-29');
  });
  it('the lamp follows the clock of that day, without forecast from the sun', () => {
    // Around 52.1 N, 5.1 E. The sun itself hardly shifts, the clock jumps an hour. On the Saturday before, in winter
    // time, sunset is just after 19:00.
    expect(lampLine('2026-03-28', 18 * 60, 100, PLACE)).toMatch(/^Donker vanaf 19:0\d, neem een lampje mee\.$/);
    // On the Monday after, in summer time, the same training ends before sunset (around 20:08), so no lamp.
    expect(lampLine('2026-03-30', 18 * 60, 100, PLACE)).toBeUndefined();
    // One start later shows that the sun follows the clock of summer time: around 20:08, not 19:08.
    expect(lampLine('2026-03-30', 19 * 60, 100, PLACE)).toMatch(/^Donker vanaf 20:0\d, neem een lampje mee\.$/);
    // Back to winter time: sunset around 18:29 on the Saturday before, around 17:25 on the Monday after.
    expect(lampLine('2026-10-24', 17 * 60, 100, PLACE)).toMatch(/^Donker vanaf 18:[23]\d, neem een lampje mee\.$/);
    expect(lampLine('2026-10-26', 16 * 60, 100, PLACE)).toMatch(/^Donker vanaf 17:[0-3]\d, neem een lampje mee\.$/);
  });
  it('the notification of that evening is at 20:00 on the clock, also on the change day', () => {
    for (const today of ['2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25']) {
      const t = eveningNoticeAt(at(today, 12), '20:00')!;
      expect(t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate()).toBe(Number(today.replaceAll('-', '')));
      expect([t.getHours(), t.getMinutes()]).toEqual([20, 0]);
    }
  });
});

describe('a freely chosen evening time', () => {
  for (const time of ['12:00', '19:00', '20:37', '23:59']) {
    const [h, m] = time.split(':').map(Number);
    const settings = resolveEveningBefore({ eveningBeforeTime: time });
    it(`${time}: a minute before nothing, at the time yes, until 23:59, after midnight no more`, () => {
      expect(isEveningNow(at(TODAY, h, m - 1), time)).toBe(false);
      expect(eveningBefore(input({ settings, now: at(TODAY, h, m - 1) }))).toBeUndefined();
      expect(eveningBefore(input({ settings, now: at(TODAY, h, m) }))?.date).toBe(TOMORROW);
      expect(eveningBefore(input({ settings, now: at(TODAY, 23, 59) }))?.date).toBe(TOMORROW);
      expect(isEveningNow(at(TOMORROW, 0, 0), time)).toBe(false);
    });
    it(`${time}: the notification comes at that time, and not anymore if it is past`, () => {
      expect(eveningNoticeAt(at(TODAY, h, m - 1), time)?.getTime()).toBe(at(TODAY, h, m).getTime());
      expect(eveningNoticeAt(at(TODAY, h, m), time)).toBeUndefined();
    });
  }
});

describe('De avond ervoor knows the place from the Briefing', () => {
  const there = makeForecast(TODAY, () => ({ tempC: -2, feelsC: -6 }), { sunrise: '07:52', sunset: '16:53' });
  it('with the weather of the place: the line names the place and reads the weather there', () => {
    const home = eveningBefore(input())!.lines[0];
    const away = eveningBefore(input({ placeWeather: { sessionId: 'p1', name: 'Verwegdal', state: 'shown', forecast: there } }))!.lines[0];
    expect(away.startsWith('In Verwegdal: ')).toBe(true);
    expect(away).not.toBe(home);
  });
  it('the place did not load: the fact first, then the weather from home', () => {
    const home = eveningBefore(input())!.lines[0];
    const failed = eveningBefore(input({ placeWeather: { sessionId: 'p1', name: 'Verwegdal', state: 'failed' } }))!.lines[0];
    expect(failed.startsWith('Weer in Verwegdal laadde niet. Thuis: ')).toBe(true);
    expect(failed.toLowerCase()).toContain(home.toLowerCase());
  });
  it('a place of another training does not change this line', () => {
    expect(eveningBefore(input({ placeWeather: { sessionId: 'pX', name: 'Verwegdal', state: 'shown', forecast: there } }))).toEqual(eveningBefore(input()));
  });
});

describe('Minder hoogtemeters after Akkoord', () => {
  const hilly: SessionTemplate = { ...LONG_RUN, outdoorTarget: { targetElevationM: 300 } };
  const line = (ascentAsks?: EveningInput['ascentAsks'], trainingPlaces?: EveningInput['trainingPlaces']) =>
    eveningBefore(input({ trainingPlaces, templateById: new Map([...byId, [hilly.id, hilly]]), routeOn: true, forecast: undefined, ...(ascentAsks ? { ascentAsks } : {}) }))!.lines.find((l) => l.startsWith('Route '));
  it('the line Route names the lowered number', () => {
    expect(line()).toMatch(/300 hoogtemeters/);
    expect(line({ p1: { date: TOMORROW, lowered: { from: 300, to: 120 } } })).toMatch(/120 hoogtemeters/);
  });
  it('the flat version asks no climb', () => {
    expect(line(undefined, { p1: 'long_run_flat' })).not.toMatch(/hoogtemeters/);
  });
  it('a choice for another day or a Niet nu changes nothing', () => {
    expect(line({ p1: { date: TODAY, lowered: { from: 300, to: 120 } } })).toMatch(/300 hoogtemeters/);
    expect(line({ p1: { date: TOMORROW, declined: 300 } })).toMatch(/300 hoogtemeters/);
  });
});
