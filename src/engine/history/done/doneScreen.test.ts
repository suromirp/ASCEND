import { describe, expect, it } from 'vitest';
import { awaitsLine, doneScreen, type DoneScreenInput } from './doneScreen';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RunDetail, RunLap } from '../../../models/runDetail';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { zoneBpm } from '../../body/heartRateZones';
import { runDetailFingerprint } from '../../running/detail/buildRunDetail';
import { EASY_JUDGE_ADVICE } from '../../running/easyRunVerdict';

// Everything here is made up. A Wednesday.
const TODAY = '2026-10-21';
const { templates, program } = buildDefaultProgramData();
const HR = { lthr: 170 };
const [LOW, TOP] = zoneBpm(2, HR) as [number, number];

let n = 0;
const log = (templateId: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: templates.find((t) => t.id === templateId)?.type ?? 'cardio', completedDate: TODAY, completedAt: `${TODAY}T10:00:00Z`, variant: 'full', durationMinutes: 80, source: 'manual', ...extra,
});
const plan = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order: 0, ...extra });

function detail(km: number, minutes: number, hr: (share: number) => number | null, over: Partial<RunDetail> = {}): RunDetail {
  const count = 100;
  const at = Array.from({ length: count }, (_, i) => i / (count - 1));
  const pace = (minutes * 60) / km;
  return {
    version: 1, wholeKm: km, wholeMinutes: minutes, builtAt: `${TODAY}T11:00:00Z`, totalM: km * 1000, movingSec: minutes * 60, pauseSec: 0,
    kms: Array.from({ length: Math.floor(km) }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: pace, paceSecKm: pace })),
    line: { n: count, distM: at.map((s) => s * km * 1000), timeSec: at.map((s) => s * minutes * 60), paceSecKm: at.map(() => pace), hr: at.map(hr), altitudeM: at.map((s) => 10 + 5 * Math.sin(s * 6)) },
    ...over,
  };
}
const beats = (km: number, minutes: number, bins: [number, number][]) => ({ version: 1 as const, wholeKm: km, wholeMinutes: minutes, builtAt: `${TODAY}T11:00:00Z`, bins });
const cardio = (km: number, minutes: number, avgHeartRate?: number) => ({ durationMinutes: minutes, distanceKm: km, source: 'garmin' as const, ...(avgHeartRate ? { avgHeartRate } : {}) });

const longRun = (extra: Partial<SessionLog> = {}) => log('tpl_long_run', {
  sport: 'running', source: 'garmin', externalId: 'x1', plannedSessionId: 'p1', cardioData: cardio(10, 80, LOW + 5),
  runDetail: detail(10, 80, (s) => (s > 0.75 ? TOP + 6 : LOW + 4)),
  hrTime: beats(10, 80, [[LOW + 4, 3600], [TOP + 6, 1200]]),
  ...extra,
});

function screen(l: SessionLog, over: Partial<DoneScreenInput> = {}) {
  const logs = over.logs ?? [l];
  const plannedSessions = over.plannedSessions ?? [plan('p1', l.templateId, TODAY)];
  return doneScreen({
    log: l, logs, title: 'Lange duurloop', templates, program, plannedSessions, goals: [], goalMilestones: [], goalMilestoneProgress: [], strategies: [],
    legs: { logs, plannedSessions, templates, today: TODAY }, today: TODAY, hr: HR, judge: EASY_JUDGE_ADVICE, easyPace: undefined, detailsOn: true, series: 'idle', testWaits: false, ...over,
  });
}

describe('a long run with data of the watch', () => {
  const s = screen(longRun());
  it('has the day, the verdict and the numbers', () => {
    expect(s.eyebrow).toContain('gedaan');
    expect(s.verdict).toEqual({ tone: 'good', title: 'Rustig gebleven', text: 'Je liep 60 van de 80 minuten in zone 2 of lager.' });
    expect(s.figures.main.map((f) => `${f.value} ${f.unit}`)).toEqual(['1:20 uur', '10 km', '8:00 per km']);
    expect(s.figures.fromWatch).toBe(true);
    expect(s.lessData).toBeUndefined();
  });
  it('has a chart in the colours of the zone, shaded where the advice is about', () => {
    expect(s.line).toBe('ready');
    expect(s.chart?.hr.map((p) => p.tone)).toEqual(['in', 'above']);
    expect(s.chart?.band?.zone).toBe(2);
    expect(s.chart?.axis).toEqual(['Start', '5 km', '10 km']);
    expect(s.chart?.paceStart?.text).toBe('8:00 per km');
    expect(s.chart?.shade?.to).toBe(1);
    expect(s.chart?.shade?.from).toBeCloseTo(0.76, 1);
  });
  it('names one thing to do next time', () => {
    expect(s.next?.title).toBe('Volgende Lange duurloop');
    expect(s.next?.headline).toBe('Begin op 8:15 per km');
    expect(s.next?.text).toContain('boven zone 2');
  });
  it('has the time per zone with the target', () => {
    expect(s.zones?.parts.map((p) => [p.zone, p.minutes])).toEqual([[2, 60], [3, 20]]);
    expect(s.zones?.target).toBe(2);
  });
  it('says nothing about next time with pain, and leaves the shade out', () => {
    const hurt = screen(longRun({ painReports: [{ area: 'Knie', score: 6 }] }));
    expect(hurt.next).toBeUndefined();
    expect(hurt.chart?.shade).toBeUndefined();
    expect(hurt.tomorrow?.verdict?.kind).not.toBe('go');
  });
  it('without time per heart rate the zones are gone and the average speaks', () => {
    const bare = screen(longRun({ hrTime: undefined }));
    expect(bare.zones).toBeUndefined();
    expect(bare.verdict.text).toContain('gemiddeld');
  });
  it('time per heart rate of other totals does not count', () => {
    expect(screen(longRun({ hrTime: beats(9, 80, [[LOW + 4, 3600]]) })).zones).toBeUndefined();
  });
  it('without heart rate settings there is no zone and no judgement', () => {
    const none = screen(longRun(), { hr: undefined });
    expect(none.zones).toBeUndefined();
    expect(none.next).toBeUndefined();
    expect(none.chart?.band).toBeUndefined();
    expect(none.chart?.hr.map((p) => p.tone)).toEqual(['in']);
    expect(none.verdict.title).toBe('Je liep 80 minuten');
  });
});

describe('the verdict of an easy run', () => {
  const easy = (bins: [number, number][], extra: Partial<SessionLog> = {}) => screen(longRun({ hrTime: beats(10, 80, bins), ...extra })).verdict;
  it('almost the whole run in the zone, or lower', () => {
    expect(easy([[LOW + 4, 4700], [TOP + 5, 100]]).text).toBe('Je bleef bijna de hele loop in zone 2.');
    expect(easy([[LOW - 4, 2400], [LOW + 4, 2400]]).text).toBe('Je bleef bijna de hele loop in zone 2 of lager.');
  });
  it('a good part above is not easy all the way', () => {
    expect(easy([[LOW + 4, 2880], [TOP + 5, 1920]])).toMatchObject({ tone: 'plain', title: 'Niet overal rustig' });
  });
  it('an average over the limit is harder than easy', () => {
    expect(easy([[TOP + 12, 4800]], { cardioData: cardio(10, 80, TOP + 12) })).toEqual({ tone: 'warn', title: 'Harder dan rustig', text: 'Je liep 80 van de 80 minuten boven zone 2.' });
  });
  it('and so is one that felt heavy', () => {
    expect(easy([[LOW + 4, 4800]], { rpe: 9 })).toMatchObject({ tone: 'warn', title: 'Het voelde zwaar' });
  });
});

describe('the chart that is still coming', () => {
  const waiting = longRun({ runDetail: undefined, hrTime: undefined });
  it('says so, and keeps its place when it fails', () => {
    expect(awaitsLine(waiting, true)).toBe(true);
    expect(screen(waiting)).toMatchObject({ line: 'loading', verdict: { tone: 'waiting', title: 'Je grafiek komt er zo aan' }, lessData: undefined });
    expect(screen(waiting, { series: 'failed' }).line).toBe('failed');
    expect(screen(waiting, { series: 'failed' }).verdict.tone).not.toBe('waiting');
  });
  it('is not awaited when there is none to come', () => {
    const tried = { ...waiting, runDetailTried: runDetailFingerprint(10, 80) };
    expect(awaitsLine(tried, true)).toBe(false);
    expect(screen(tried)).toMatchObject({ line: 'none', lessData: 'Je horloge gaf alleen de totalen door, dus er is geen grafiek.' });
    expect(screen(waiting, { series: 'none' }).line).toBe('none');
    expect(awaitsLine(waiting, false)).toBe(false);
    expect(awaitsLine({ ...waiting, externalId: undefined }, true)).toBe(false);
  });
  it('with the details switched off there is no line about it', () => {
    expect(screen(waiting, { detailsOn: false })).toMatchObject({ line: 'none', lessData: undefined });
  });
  it('a run detail of other totals is not drawn', () => {
    expect(screen(longRun({ runDetail: detail(9, 80, () => 140) })).chart).toBeUndefined();
  });
});

describe('a training filled in by hand', () => {
  it('says what you did beside the plan and why there is no chart', () => {
    const s = screen(log('tpl_easy_run', { durationMinutes: 40, plannedSessionId: 'p1' }));
    expect(s.verdict.title).toBe('Je liep 40 minuten');
    expect(s.line).toBe('none');
    expect(s.lessData).toBe('Zonder horloge is er geen grafiek. Je training telt gewoon mee.');
    expect(s.chart).toBeUndefined();
    expect(s.figures.main).toEqual([{ id: 'time', value: '40', unit: 'min' }]);
  });
  it('outside the plan it says so', () => {
    expect(screen(log('tpl_easy_run')).verdict.text).toBe('Deze training stond niet in je planning.');
  });
  it('without a time it is only saved', () => {
    expect(screen(log('tpl_easy_run', { durationMinutes: 0 })).verdict.title).toBe('Je training is opgeslagen');
  });
  it('a loose sport has no chart and no line about one', () => {
    const s = screen(log('sport_swimming', { type: 'cardio', countedSport: 'swimming' as never }));
    expect(s.verdict.title).toBe('Je trainde 80 minuten');
    expect(s.lessData).toBeUndefined();
  });
});

const lap = (index: number, kind: RunLap['kind'], paceSecKm: number, distanceM: number, extra: Partial<RunLap> = {}): RunLap => ({ index, kind, paceSecKm, distanceM, startSec: 0, endSec: 0, startM: index * 500, endM: index * 500 + distanceM, sec: 100, ...extra });
const blockLaps = (paces: number[], metres = 800) => paces.flatMap((p, i) => [lap(i * 2 + 1, 'work', p, metres), lap(i * 2 + 2, 'recovery', 600, 300, { hrDropFirstMinute: 30 - i })]);
const blocks = (laps: RunLap[]) => screen(log('tpl_tempo_run', { source: 'garmin', externalId: 'x2', durationMinutes: 50, cardioData: cardio(8, 50, 150), runDetail: detail(8, 50, () => 175, { laps }) }));

describe('a run with blocks', () => {
  it('the last one slower, with the advice and a row per block', () => {
    const s = blocks(blockLaps([285, 292, 299, 300, 315]));
    expect(s.verdict).toMatchObject({ title: 'De laatste ging langzamer', text: 'De eerste vier liep je rond 4:54 per km, de laatste op 5:15.' });
    expect(s.next?.headline).toBe('Begin op 4:55 per km');
    expect(s.repeats?.map((r) => [r.index, r.pace, r.drop])).toEqual([[1, '4:45', 30], [2, '4:52', 29], [3, '4:59', 28], [4, '5:00', 27], [5, '5:15', 26]]);
    // Hard is what blocks are for.
    expect(s.chart?.hr.some((p) => p.tone === 'above')).toBe(false);
    expect(s.chart?.paceStart).toBeUndefined();
  });
  it('even blocks are named so, without advice', () => {
    const s = blocks(blockLaps([300, 302, 299, 301]));
    expect(s.verdict.title).toBe('Alle vier even snel');
    expect(s.next).toBeUndefined();
  });
  it('short hill repeats are counted and not judged on pace', () => {
    const s = blocks(blockLaps([285, 292, 299, 315], 200));
    expect(s.verdict.title).toBe('4 herhalingen gedaan');
    expect(s.repeats?.[0]).toEqual({ index: 1, time: '1:40', drop: 30 });
    expect(s.next).toBeUndefined();
  });
  it('hills count as blocks too, although they have no role', () => {
    const l = log('tpl_hill_intervals', { source: 'garmin', externalId: 'x4', durationMinutes: 40, cardioData: cardio(6, 40, 150), runDetail: detail(6, 40, () => 150, { laps: blockLaps([300, 300, 300], 200) }) });
    expect(screen(l)).toMatchObject({ verdict: { title: '3 herhalingen gedaan' }, zones: undefined });
    expect(screen(l).chart?.band?.zone).toBe(4);
  });
  it('without laps it says what you did', () => {
    expect(blocks([]).verdict.title).toBe('Je liep 50 minuten');
  });
});

describe('a test', () => {
  it('has no target zone and no advice, and asks for the answer while it waits', () => {
    const l = log('tpl_test_run', { source: 'garmin', externalId: 'x3', cardioData: cardio(10, 80, TOP + 9), runDetail: detail(10, 80, (s) => (s > 0.7 ? TOP + 9 : LOW + 2)) });
    const s = screen(l, { testWaits: true });
    expect(s.next).toBeUndefined();
    expect(s.chart?.band).toBeUndefined();
    expect(s.verdict.text).toBe('Kies hieronder of je test meetelt.');
  });
});

describe('a hike', () => {
  const hike = (extra: Partial<SessionLog> = {}) => screen(log('tpl_mountain_hike', { type: 'hiking', plannedSessionId: 'p1', durationMinutes: 240, outdoorData: { durationMinutes: 240, distanceKm: 14.2, elevationGainM: 640, elevationLossM: 600, backpackWeightKg: 9, source: 'manual' }, ...extra }));
  it('holds the climb and the backpack against the plan', () => {
    const s = hike();
    expect(s.verdict.title).toBe('640 m omhoog met 9 kg');
    expect(s.verdict.text).toMatch(/^Gepland was \d+ m/);
    expect(s.figures.main.map((f) => f.id)).toEqual(['time', 'distance', 'gain']);
    expect(s.figures.extra.map((f) => f.id)).toEqual(['loss', 'pack']);
  });
  it('without a climb it says how long you walked', () => {
    expect(hike({ outdoorData: undefined }).verdict.title).toBe('Je wandelde 240 minuten');
  });
});

describe('strength', () => {
  const sets = (kg: number, reps = [8, 8, 8]) => reps.map((r) => ({ reps: r, weightKg: kg, repsAsked: 8 }));
  const data = (press: number, row: number) => [
    { exerciseId: 'a', exerciseName: 'Bankdrukken', sets: sets(press) },
    { exerciseId: 'b', exerciseName: 'Roeien', sets: sets(row, [8, 8, 7]) },
  ];
  const before = log('tpl_upper_a', { completedDate: '2026-10-14', completedAt: '2026-10-14T10:00:00Z', strengthData: data(60, 50) as never });
  const now = (extra: Partial<SessionLog> = {}) => log('tpl_upper_a', { durationMinutes: 52, strengthData: data(62.5, 50) as never, forgeLog: [], ...extra });
  const show = (l: SessionLog, logs = [before, l]) => screen(l, { logs });

  it('names what went up since last time', () => {
    const s = show(now());
    expect(s.verdict).toEqual({ tone: 'good', title: 'Alles gedaan, één keer zwaarder', text: '2 oefeningen · 6 sets · 52 minuten' });
    expect(s.sets?.map((r) => [r.name, r.asked, r.reps, r.heavier])).toEqual([['Bankdrukken', '3 × 8', '8 · 8 · 8', true], ['Roeien', '3 × 8', '8 · 8 · 7', false]]);
    expect(s.figures.main).toEqual([]);
    expect(s.lessData).toBeUndefined();
  });
  it('without an earlier log nothing is heavier', () => {
    const l = now();
    expect(show(l, [l]).verdict.title).toBe('Alles gedaan');
  });
  it('another gym is no last time', () => {
    const l = now({ gymProfileId: 'g2' });
    expect(show(l, [{ ...before, gymProfileId: 'g1' }, l]).sets?.[0].heavier).toBe(false);
  });
  it('only a training in Forge can say that everything is done', () => {
    expect(show(now({ forgeLog: undefined })).verdict.title).toBe('2 oefeningen gedaan, één keer zwaarder');
  });
  it('an exercise you left out is counted', () => {
    expect(show(now({ leftOut: [{ exerciseId: 'c' }] as never })).verdict).toMatchObject({ tone: 'plain', title: '2 van 3 oefeningen gedaan, één keer zwaarder' });
  });
  it('without sets it says how long', () => {
    const s = show(log('tpl_upper_a', { durationMinutes: 45 }));
    expect(s.verdict.title).toBe('Je trainde 45 minuten');
    expect(s.sets).toBeUndefined();
  });
});

describe('tomorrow', () => {
  const l = log('tpl_easy_run', { durationMinutes: 30, plannedSessionId: 'p1' });
  it('names the trainings of tomorrow, and whether they can go on', () => {
    const s = screen(l, { plannedSessions: [plan('p1', 'tpl_easy_run', TODAY), plan('p2', 'tpl_upper_b', '2026-10-22')] });
    expect(s.tomorrow?.title).toBe('Morgen · donderdag');
    expect(s.tomorrow?.sessions.map((x) => [x.id, x.note])).toEqual([['p2', 'kracht']]);
    expect(s.tomorrow?.verdict?.kind).toBe('go');
  });
  it('tired legs: go on, but easy', () => {
    const heavy = [1, 2, 3].map((d) => log('tpl_mountain_hike', { type: 'hiking', completedDate: `2026-10-${18 + d}`, completedAt: `2026-10-${18 + d}T10:00:00Z`, durationMinutes: 420, outdoorData: { durationMinutes: 420, distanceKm: 25, elevationGainM: 1500, elevationLossM: 1500, source: 'manual' } }));
    const s = screen(heavy[2], { logs: heavy, plannedSessions: [plan('p2', 'tpl_easy_run', '2026-10-22')] });
    expect(s.tomorrow?.verdict?.kind).toBe('easy');
  });
  it('nothing planned is rest', () => {
    expect(screen(l).tomorrow).toMatchObject({ sessions: [], verdict: { kind: 'rest' } });
  });
  it('is not there for a training of another day', () => {
    expect(screen({ ...l, completedDate: '2026-10-19' }).tomorrow).toBeUndefined();
  });
});
