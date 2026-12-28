import { describe, expect, it } from 'vitest';
import { awaitsLine, doneScreen, type DoneScreenInput } from './doneScreen';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RunDetail, RunLap } from '../../../models/runDetail';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { fatigueWord, legFatigueOn } from '../../body/legFatigue';
import { zoneBpm } from '../../body/heartRateZones';
import { runDetailFingerprint } from '../../running/detail/buildRunDetail';
import { coachReaction } from '../../today/coach';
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
    legs: { logs, plannedSessions, templates, today: TODAY }, today: TODAY, counting: { program: null, planChangeLog: [], illnessEpisodes: undefined, leavePeriods: undefined, openDraft: undefined }, hr: HR, judge: EASY_JUDGE_ADVICE, settings: {}, easyPace: undefined, detailsOn: true, series: 'idle', testWaits: false, ...over,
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
  it('a run under three kilometres before the rise names a decimal, never 0 km', () => {
    const short = screen(longRun({
      cardioData: cardio(1.8, 14, LOW + 5), durationMinutes: 14, runDetail: detail(1.8, 14, (s) => (s > 0.25 ? TOP + 6 : LOW + 4)), hrTime: undefined,
    }));
    expect(short.next?.text).toContain('Na 0,5 km');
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
  it('holds the place of the advice only while it can still come', () => {
    expect(screen(waiting).nextWaits).toBe(true);
    expect(screen({ ...waiting, painReports: [{ area: 'Knie', score: 6 }] }).nextWaits).toBe(false);
    expect(screen(waiting, { series: 'failed' }).nextWaits).toBe(false);
    expect(screen(longRun()).nextWaits).toBe(false);
  });
  it('is not awaited when there is none to come', () => {
    const tried = { ...waiting, runDetailTried: runDetailFingerprint(10, 80) };
    expect(awaitsLine(tried, true)).toBe(false);
    expect(screen(tried)).toMatchObject({ line: 'none', lessData: 'Je horloge gaf alleen de totalen door, dus er is geen grafiek.' });
    expect(screen(waiting, { series: 'totals' })).toMatchObject({ line: 'none', lessData: 'Je horloge gaf alleen de totalen door, dus er is geen grafiek.' });
    // A source that is not connected: nobody knows what the watch has.
    expect(screen(waiting, { series: 'none' }).lessData).toBeUndefined();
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

const lap = (index: number, kind: RunLap['kind'], paceSecKm: number, distanceM: number, extra: Partial<RunLap> = {}): RunLap => ({ index, kind, paceSecKm, distanceM, startSec: 0, endSec: 0, startM: index * 500, endM: index * 500 + distanceM, sec: 100, ...(kind === 'work' ? { hrMax: 170 } : {}), ...extra });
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
    // No duration: that is the same for every repeat.
    expect(s.repeats?.[0]).toEqual({ index: 1, top: 170, drop: 30 });
    expect(s.next).toBeUndefined();
  });
  it('hills count as blocks too, although they have no role', () => {
    const l = log('tpl_hill_intervals', { source: 'garmin', externalId: 'x4', durationMinutes: 40, cardioData: cardio(6, 40, 150), runDetail: detail(6, 40, () => 150, { laps: blockLaps([300, 300, 300], 200) }) });
    expect(screen(l)).toMatchObject({ verdict: { title: 'Drie keer omhoog' }, zones: undefined });
    expect(screen(l).chart?.band?.zone).toBe(4);
    // Done on the flat there was no hill.
    expect(screen({ ...l, cardioData: { ...cardio(6, 40, 150), modality: 'hill_blocks_flat' } }).verdict.title).toBe('3 herhalingen gedaan');
  });
  it('says it when the heart rate came down clearly less after the last hill', () => {
    const hills = (drops: number[]) => screen(log('tpl_hill_intervals', { source: 'garmin', externalId: 'x5', durationMinutes: 40, cardioData: cardio(6, 40, 150), runDetail: detail(6, 40, () => 150, { laps: drops.flatMap((d, i) => [lap(i * 2 + 1, 'work', 300, 200), lap(i * 2 + 2, 'recovery', 600, 200, { hrDropFirstMinute: d })]) }) })).verdict;
    expect(hills([32, 30, 31, 29, 18])).toEqual({ tone: 'plain', title: 'Vijf keer omhoog', text: 'Na de laatste zakte je hartslag 18 slagen, daarvoor rond de 31.' });
    expect(hills([32, 30, 31, 29, 27])).toEqual({ tone: 'good', title: 'Vijf keer omhoog', text: undefined });
  });
  it('a last block that was broken off is not called slower', () => {
    const laps = blockLaps([285, 292, 299, 300, 315]);
    laps[8] = { ...laps[8], distanceM: 450 };
    const s = blocks(laps);
    expect(s.verdict.title).toBe('5 herhalingen gedaan');
    expect(s.next).toBeUndefined();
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
  const asks = (name: string, sets = 3) => ({ id: name, exerciseName: name, sets, reps: '8', priority: 'core' });
  const plain = templates.map((t) => (t.id === 'tpl_upper_a' ? { ...t, exercises: [asks('Bankdrukken'), asks('Kabelroeien')] as never } : t));
  const sets = (kg: number | undefined, reps = [8, 8, 8], asked: number | undefined = 8) => reps.map((r) => ({ reps: r, ...(kg !== undefined ? { weightKg: kg } : {}), ...(asked ? { repsAsked: asked } : {}) }));
  // The rows as Forge wrote them, in the slot of the training.
  const did = (name: string, list: ReturnType<typeof sets>, id = name, slot = name) => ({ exerciseId: id, exerciseName: name, sets: list.map((s, i) => ({ ...s, rowId: `${slot}:s${i}` })) });
  const both = (press: number, row: number) => [did('Bankdrukken', sets(press)), did('Kabelroeien', sets(row, [8, 8, 7]))];
  const before = log('tpl_upper_a', { completedDate: '2026-10-14', completedAt: '2026-10-14T10:00:00Z', strengthData: both(60, 50) as never });
  const now = (extra: Partial<SessionLog> = {}) => log('tpl_upper_a', { durationMinutes: 52, plannedSessionId: 'p1', strengthData: both(62.5, 50) as never, ...extra });
  const show = (l: SessionLog, logs = [before, l]) => screen(l, { logs, templates: plain });

  it('names what went up since last time', () => {
    const s = show(now());
    expect(s.verdict).toEqual({ tone: 'good', title: 'Alles gedaan, één keer zwaarder', text: '2 oefeningen · 6 sets · 52 minuten' });
    expect(s.sets?.map((r) => [r.asked, r.reps, r.heavier])).toEqual([['3 × 8', '8 · 8 · 8', true], ['3 sets', '8 · 8 · 7', false]]);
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
  it('one of the asked sets missing is not everything', () => {
    const some = now({ strengthData: [did('Bankdrukken', sets(60)), did('Kabelroeien', sets(50, [8]))] as never });
    expect(show(some).verdict).toEqual({ tone: 'plain', title: '4 van 6 sets gedaan', text: '2 van 2 oefeningen · 52 minuten' });
    expect(show(some).sets?.map((r) => r.asked)).toEqual(['3 × 8', '1 van 3 sets']);
    const one = now({ strengthData: [did('Bankdrukken', sets(60, [8]))] as never, leftOut: [{ slot: 'Kabelroeien', name: 'Kabelroeien' }] });
    expect(show(one).verdict).toEqual({ tone: 'plain', title: '1 van 6 sets gedaan', text: '1 van 2 oefeningen · 52 minuten' });
  });
  it('an exercise swapped for today still fills its place', () => {
    const swapped = now({ strengthData: [did('Bankdrukken', sets(60)), did('Iets anders', sets(20), 'Iets anders', 'Kabelroeien')] as never });
    expect(show(swapped).verdict.title).toBe('Alles gedaan');
  });
  it('without knowing what was asked it only counts, and names the exercises once', () => {
    const count = { title: '6 sets gedaan, één keer zwaarder', text: '2 oefeningen · 52 minuten' };
    expect(show(now({ plannedSessionId: undefined })).verdict).toMatchObject(count);
    // Another app asked its own sets.
    expect(show(now({ source: 'macrofactor' as never })).verdict.title).toMatch(/^6 sets gedaan/);
  });
  it('an exercise you left out is not everything', () => {
    const l = now({ strengthData: [did('Bankdrukken', sets(60))] as never, leftOut: [{ slot: 'Kabelroeien', name: 'Kabelroeien' }] });
    expect(show(l).verdict).toEqual({ tone: 'plain', title: '3 van 6 sets gedaan', text: '1 van 2 oefeningen · 52 minuten' });
    expect(show(l).sets?.map((r) => r.asked)).toEqual(['3 × 8', '0 van 3 sets']);
  });
  it('an extra exercise never fills the place of one you did a part of', () => {
    const extra = did('Extra', sets(20, [8, 8, 8, 8, 8]), 'Extra', 'erbij:curl');
    const s = show(now({ strengthData: [did('Bankdrukken', sets(60)), did('Kabelroeien', sets(50, [8])), extra] as never }));
    expect(s.verdict.title).toBe('4 van 6 sets gedaan');
    expect(s.sets?.map((r) => r.asked)).toEqual(['3 × 8', '1 van 3 sets', '5 sets extra']);
  });
  it('a log that does not fit the plan only counts its sets', () => {
    const neutral = /^\d+ sets? gedaan/;
    const bench = did('Bankdrukken', sets(60));
    // An asked exercise that was neither done nor left out: Forge did not show it.
    expect(show(now({ strengthData: [bench] as never })).verdict.title).toMatch(neutral);
    // A slot, or a row, that this plan does not have.
    expect(show(now({ strengthData: [bench, did('Kabelroeien', sets(50)), did('Derde', sets(20))] as never })).verdict.title).toMatch(neutral);
    expect(show(now({ strengthData: [bench, did('Kabelroeien', sets(50, [8, 8, 8, 8]))] as never })).verdict.title).toMatch(neutral);
    // Made by hand: nobody saw the plan of Forge.
    const byHand = both(60, 50).map((e) => ({ ...e, sets: e.sets.map(({ rowId: _r, ...s }) => { void _r; return s; }) }));
    expect(show(now({ strengthData: byHand as never })).verdict).toMatchObject({ tone: 'plain', title: '6 sets gedaan' });
  });
  it('never says that everything is done above a row that is short, or with something left out', () => {
    const data = [0, 1, 2, 3, 4].flatMap((a) => [0, 1, 2, 3, 4].flatMap((b) => [0, 5].map((c) => ({ a, b, c }))));
    for (const { a, b, c } of data) {
      const strengthData = ([['Bankdrukken', a], ['Kabelroeien', b], ['erbij:curl', c]] as const).filter(([, k]) => k > 0).map(([slot, k]) => did(slot, sets(50, Array(k).fill(8)), slot, slot));
      for (const leftOut of [undefined, [...(a ? [] : ['Bankdrukken']), ...(b ? [] : ['Kabelroeien'])].map((slot) => ({ slot, name: slot }))]) {
        const s = show(now({ strengthData: strengthData as never, ...(leftOut?.length ? { leftOut } : {}) }));
        // Every exercise that counts in the title stands in a row.
        const total = / van (\d+) oefening/.exec(s.verdict.text ?? '')?.[1];
        if (total) expect(s.sets?.filter((r) => r.name !== 'erbij:curl')).toHaveLength(Number(total));
        if (s.verdict.title.startsWith('Alles gedaan')) {
          expect(s.sets?.some((r) => / van /.test(r.asked ?? ''))).toBe(false);
          expect(leftOut?.length ?? 0).toBe(0);
          expect([a, b]).toEqual([3, 3]);
        }
      }
    }
  });
  it('less help is heavier, more help is not', () => {
    const chins = (kg: number, over: Partial<SessionLog> = {}) => now({ strengthData: [did('Optrekken met hulp', sets(kg), 'assisted-pull-up')] as never, ...over });
    const earlier = (kg: number) => chins(kg, { completedDate: '2026-10-14', completedAt: '2026-10-14T10:00:00Z' });
    const heavier = (from: number, to: number) => { const l = chins(to); return show(l, [earlier(from), l]).sets?.[0]; };
    expect(heavier(20, 30)?.heavier).toBe(false);
    expect(heavier(30, 20)?.heavier).toBe(true);
    // The help may also be stored with a minus.
    expect(heavier(-20, -30)?.heavier).toBe(false);
    expect(heavier(-30, -20)?.heavier).toBe(true);
    // Another help per set: every set says its own, with the word once.
    const l = chins(0, { strengthData: [did('Optrekken met hulp', [...sets(20, [8]), ...sets(30, [8])], 'assisted-pull-up')] as never });
    expect(show(l).sets?.[0].weight).toBeUndefined();
    expect(show(l).sets?.[0].weights).toEqual({ lead: 'hulp', unit: 'kg', sets: [{ reps: '8', kg: '20' }, { reps: '8', kg: '30' }] });
  });
  it('a log made by hand shows the reps when they were all the same', () => {
    const byHand = now({ plannedSessionId: undefined, strengthData: [{ ...did('Bankdrukken', []), sets: [8, 8, 8].map((reps) => ({ reps, weightKg: 60 })) }, { ...did('Kabelroeien', []), sets: [8, 7].map((reps) => ({ reps, weightKg: 50 })) }] as never });
    expect(show(byHand).sets?.map((r) => r.asked)).toEqual(['3 × 8', '2 sets']);
  });
  it('without sets it says how long', () => {
    const s = show(log('tpl_upper_a', { durationMinutes: 45 }));
    expect(s.verdict.title).toBe('Je trainde 45 minuten');
    expect(s.sets).toBeUndefined();
  });
});

describe('the sets on the screen add up to the title', () => {
  const asks = (name: string, sets = 3) => ({ id: name, exerciseName: name, sets, reps: '6', priority: 'core' });
  const names = ['Een', 'Twee', 'Drie', 'Vier'];
  const plain = templates.map((t) => (t.id === 'tpl_upper_a' ? { ...t, exercises: names.map((n) => asks(n)) as never } : t));
  const row = (slot: string, reps: number[], kg: (number | undefined)[] = reps.map(() => 30), over: { name?: string; ids?: string[] } = {}) => ({
    exerciseId: slot, exerciseName: over.name ?? slot,
    sets: reps.map((r, i) => ({ reps: r, repsAsked: 6, ...(kg[i] !== undefined ? { weightKg: kg[i] } : {}), rowId: `${slot}:${over.ids?.[i] ?? `s${i}`}` })),
  });
  const show = (strengthData: unknown[], extra: Partial<SessionLog> = {}) => {
    const l = log('tpl_upper_a', { durationMinutes: 40, plannedSessionId: 'p1', strengthData: strengthData as never, ...extra });
    return screen(l, { templates: plain });
  };
  // The counts as a reader adds them: "a van b sets", "n sets (en e extra)", "n x r" and "n sets extra".
  const byEye = (labels: (string | undefined)[]) => labels.reduce((sum, label = '') => {
    const part = /^(\d+) van (\d+) sets?(?: en \d+ extra)?$/.exec(label);
    if (part) return { done: sum.done + Number(part[1]), asked: sum.asked + Number(part[2]) };
    if (/^\d+ sets? extra$/.test(label)) return sum;
    const n = Number(/^(\d+)/.exec(label)?.[1] ?? 0);
    return { done: sum.done + n, asked: sum.asked + n };
  }, { done: 0, asked: 0 });
  const title = (s: ReturnType<typeof show>) => /^(\d+) van (\d+) sets? gedaan$/.exec(s.verdict.title)?.slice(1).map(Number);

  it('with full, partial, left out, extra, swapped, corrected and warm up sets', () => {
    const one = row('Een', [6, 6, 6, 6], undefined, { ids: ['s0', 's1', 's2', 'a1'] });
    const two = row('Twee', [8, 6], [20, 18]);
    const swapped = { ...row('Drie', [6, 6, 6]), exerciseId: 'ander', exerciseName: 'Ander' };
    const warm = { ...swapped, sets: [{ reps: 8, weightKg: 10, kind: 'warmup', rowId: 'Drie:a0' }, ...swapped.sets] };
    const added = row('erbij:curl', [10, 10]);
    const s = show([one, two, warm, added], {
      leftOut: [{ slot: 'Vier', name: 'Vier' }],
      exerciseCorrections: [{ entryIndex: 1, fromId: 'Twee', fromName: 'Twee', id: 'barbell-row', name: 'Barbell Row', at: `${TODAY}T12:00:00Z` }] as never,
    });
    expect(s.verdict).toEqual({ tone: 'plain', title: '8 van 12 sets gedaan', text: '3 van 4 oefeningen · 40 minuten' });
    expect(s.sets?.map((r) => r.asked)).toEqual(['3 sets en 1 extra', '2 van 3 sets', '3 × 6', '2 sets extra', '0 van 3 sets']);
    const sum = byEye(s.sets!.map((r) => r.asked));
    expect([sum.done, sum.asked]).toEqual(title(s));
  });
  it('two entries in one place count its asked sets once', () => {
    const first = row('Een', [6, 6]);
    const second = { ...row('Een', [6], undefined, { ids: ['s2'] }), exerciseId: 'ander', exerciseName: 'Ander' };
    const short = show([first, row('Twee', [6, 6]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]);
    expect(short.verdict.title).toBe('10 van 12 sets gedaan');
    const all = show([first, second, row('Twee', [6, 6]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]);
    const sum = byEye(all.sets!.map((r) => r.asked));
    expect([sum.done, sum.asked]).toEqual(title(all));
    expect(title(all)).toEqual([11, 12]);
  });
  it('more sets than asked never count above what was asked', () => {
    const extra = row('Een', [6, 6, 6, 6, 6], undefined, { ids: ['s0', 's1', 's2', 'a1', 'a2'] });
    const s = show([extra, row('Twee', [6]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]);
    expect(s.verdict.title).toBe('10 van 12 sets gedaan');
    expect(s.sets?.[0].asked).toBe('3 sets en 2 extra');
    expect(show([extra, row('Twee', [6, 6, 6]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]).verdict).toMatchObject({ title: 'Alles gedaan', text: '4 oefeningen · 14 sets · 40 minuten' });
  });
  it('a set you added is in neither number, also beside a set of the plan you skipped', () => {
    const s = show([row('Een', [6, 6], undefined, { ids: ['s0', 'a1'] }), row('Twee', [6, 6, 6]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]);
    expect(s.verdict.title).toBe('10 van 12 sets gedaan');
    expect(s.sets?.[0].asked).toBe('1 van 3 sets en 1 extra');
    const sum = byEye(s.sets!.map((r) => r.asked));
    expect([sum.done, sum.asked]).toEqual(title(s));
  });
  it('a set without a known weight keeps an empty place, never zero', () => {
    const one = (slot: string, kg: (number | undefined)[]) => screen(log('tpl_upper_a', { durationMinutes: 40, strengthData: [{ exerciseId: slot, exerciseName: slot, sets: kg.map((k, i) => ({ reps: 8 - i * 2, ...(k !== undefined ? { weightKg: k } : {}) })) }] as never })).sets?.[0];
    expect(one('assisted-pull-up', [-30, undefined])?.weights).toEqual({ lead: 'hulp', unit: 'kg', sets: [{ reps: '8', kg: '30' }, { reps: '6', kg: '' }] });
    expect(one('assisted-pull-up', [0, undefined])).toMatchObject({ reps: '8 · 6' });
    expect(one('assisted-pull-up', [0, undefined])?.weight).toBeUndefined();
    expect(one('assisted-pull-up', [0, undefined])?.weights).toBeUndefined();
    expect(one('push-up', [0, undefined])?.weights).toBeUndefined();
    expect(one('push-up', [0, undefined])?.weight).toBe('eigen gewicht');
    // Filled in by hand, one weight forgotten.
    expect(one('barbell-row', [40, undefined, 40])?.weights?.sets.map((x) => x.kg)).toEqual(['40', '', '40']);
  });
  it('names the size only when every set did what was asked', () => {
    const s = show([row('Een', [8, 6, 6]), row('Twee', [8, 8, 8]), row('Drie', [6, 6, 6]), row('Vier', [6, 6, 6])]);
    expect(s.sets?.map((r) => r.asked)).toEqual(['3 sets', '3 sets', '3 × 6', '3 × 6']);
  });
  it('one weight stands once, different weights stand per set', () => {
    const s = show([row('Een', [7, 8, 7], [26, 24, 24]), row('Twee', [6, 6], [22.5, 22.5]), row('Drie', [6, 6], [30, undefined]), row('Vier', [6, 6], [undefined, undefined])]);
    expect(s.sets?.map((r) => [r.weight, r.weights?.sets.map((x) => `${x.reps}@${x.kg}`)])).toEqual([
      [undefined, ['7@26', '8@24', '7@24']], ['22,5 kg', undefined], [undefined, ['6@30', '6@']], [undefined, undefined],
    ]);
  });
});

describe('one voice about tomorrow', () => {
  const TOMORROW = '2026-10-22';
  const asks = (name: string) => ({ id: name, exerciseName: name, sets: 3, reps: '8', priority: 'core' });
  const plain = templates.map((t) => (t.id === 'tpl_upper_a' ? { ...t, exercises: [asks('Bankdrukken'), asks('Kuitheffen')] as never } : t.id === 'tpl_lower_a' ? { ...t, exercises: [asks('Squat')] as never } : t));
  const l = log('tpl_upper_a', { id: 'gedaan', plannedSessionId: 'p1', durationMinutes: 40, subjectiveFeel: 'worse', leftOut: [{ slot: 'Kuitheffen', name: 'Kuitheffen' }] });
  const host = (over: Partial<PlannedSession> = {}) => plan('p2', 'tpl_lower_a', TOMORROW, { forgeAdd: { kind: 'catchup', proposalId: 'c', at: TODAY, from: ['gedaan'], add: [{ slot: 'Kuitheffen', templateId: 'tpl_upper_a', sets: 3, fromId: 'gedaan', minutes: 7 }] }, ...over });
  const note = coachReaction(l, plain.find((t) => t.id === l.templateId), program);
  const show = (second: PlannedSession, coachNote = note) => screen(l, { templates: plain, plannedSessions: [plan('p1', 'tpl_upper_a', TODAY), second], coachNote });

  it('with something added to tomorrow the note drops its advice and the tile says what was added', () => {
    const s = show(host());
    expect(s.coachNote).toBe('Slechter dan normaal, dat hoort erbij. Goed slapen en eten kan helpen.');
    expect(s.tomorrow?.sessions.map((x) => x.added)).toEqual(['Kuitheffen erbij']);
    expect(s.tomorrow?.verdict).toBeUndefined();
    // The sentence about progress behind it stays.
    expect(show(host(), `${note} Je wordt sneller.`).coachNote).toBe('Slechter dan normaal, dat hoort erbij. Goed slapen en eten kan helpen. Je wordt sneller.');
  });
  it('without it, or after taking it off again, everything stays as it was', () => {
    const s = show(plan('p2', 'tpl_lower_a', TOMORROW));
    expect(s.coachNote).toBe(note);
    expect(s.tomorrow?.sessions[0].added).toBeUndefined();
  });
  it('what an earlier training left in tomorrow was not added by this screen', () => {
    const monday = log('tpl_upper_a', { id: 'maandag', plannedSessionId: 'p0', completedDate: '2026-10-19', completedAt: '2026-10-19T10:00:00Z', leftOut: [{ slot: 'Kuitheffen', name: 'Kuitheffen' }] });
    const run = log('tpl_easy_run', { id: 'vandaag', plannedSessionId: 'p1', durationMinutes: 30, subjectiveFeel: 'worse' });
    const second = plan('p2', 'tpl_lower_a', TOMORROW, { forgeAdd: { kind: 'catchup', proposalId: 'c', at: TODAY, from: ['maandag'], add: [{ slot: 'Kuitheffen', templateId: 'tpl_upper_a', sets: 3, fromId: 'maandag', minutes: 7 }] } });
    const rows = { templates: plain, logs: [monday, run], plannedSessions: [plan('p0', 'tpl_upper_a', '2026-10-19'), plan('p1', 'tpl_easy_run', TODAY), second] };
    const said = coachReaction(run, templates.find((t) => t.id === run.templateId), program);
    const s = screen(run, { ...rows, coachNote: said });
    expect(said).toContain('Houd het morgen rustig');
    expect(s.coachNote).toBe(said);
    expect(s.tomorrow?.sessions[0].added).toBeUndefined();
    expect(screen(run, rows).tomorrow?.verdict?.kind).toBe('easy');
  });
  it('added to a later day changes nothing about tomorrow', () => {
    expect(show(host({ scheduledDate: '2026-10-24' })).coachNote).toBe(note);
  });
});

describe('tomorrow', () => {
  const TOMORROW = '2026-10-22';
  const l = log('tpl_easy_run', { durationMinutes: 30, plannedSessionId: 'p1' });
  const after = (days: number, extra: Partial<SessionLog> = {}) => log('tpl_mountain_hike', { type: 'hiking', completedDate: `2026-10-${21 - days}`, completedAt: `2026-10-${21 - days}T10:00:00Z`, durationMinutes: 420, outdoorData: { durationMinutes: 420, distanceKm: 25, elevationGainM: 1500, elevationLossM: 1500, source: 'manual' }, ...extra });
  const heavy = [after(2), after(1), after(0)];
  const verdict = (logs: SessionLog[], templateId: string) => screen(logs[logs.length - 1], { logs, plannedSessions: [plan('p2', templateId, TOMORROW)] }).tomorrow?.verdict;

  it('fresh legs just go on, whatever stands there', () => {
    const s = screen(l, { plannedSessions: [plan('p1', 'tpl_easy_run', TODAY), plan('p2', 'tpl_lower_a', TOMORROW)] });
    expect(s.tomorrow?.title).toBe('Morgen · donderdag');
    expect(s.tomorrow?.sessions.map((x) => [x.id, x.note])).toEqual([['p2', 'kracht']]);
    expect(s.tomorrow?.verdict).toEqual({ kind: 'go', title: 'Je kunt morgen gewoon trainen.' });
  });
  it('loaded legs and an easy training: keep it easy', () => {
    expect(verdict(heavy, 'tpl_easy_run')).toEqual({ kind: 'easy', title: 'Je kunt morgen trainen, maar houd het rustig.' });
  });
  it('loaded legs and a hard one: it says so, by name', () => {
    for (const id of ['tpl_lower_a', 'tpl_intervals', 'tpl_test_run', 'tpl_race']) {
      const name = templates.find((t) => t.id === id)?.name;
      expect(verdict(heavy, id)).toEqual({ kind: 'notFresh', title: 'Je benen zijn morgen nog niet fris.', text: `Dan staat ${name} klaar.` });
    }
  });
  it('a race asks fresher legs than a hard training', () => {
    const some = [after(1, { durationMinutes: 150, outdoorData: { durationMinutes: 150, distanceKm: 10, elevationGainM: 300, elevationLossM: 300, source: 'manual' } }), l];
    expect(verdict(some, 'tpl_intervals')?.kind).toBe('go');
    expect(verdict(some, 'tpl_race')).toMatchObject({ kind: 'notFresh', title: 'Je benen zijn morgen nog niet fris genoeg voor je wedstrijd.' });
  });
  it('a training that spares the legs can go on with tired ones', () => {
    expect(verdict(heavy, 'tpl_upper_a')?.kind).toBe('go');
  });
  it('two trainings the planner keeps apart: never just go on, also with a low index', () => {
    // Heavy enough legs to clash by the spacing rules, not by the index.
    const legs = log('tpl_lower_a', { durationMinutes: 45, rpe: 7, strengthData: [{ exerciseId: 'a', exerciseName: 'Squat', sets: [1, 2, 3].map(() => ({ reps: 6, weightKg: 80, rir: 3 })) }] as never });
    for (const id of ['tpl_lower_a', 'tpl_lower_b', 'tpl_intervals']) {
      for (const l of [legs, { ...legs, plannedSessionId: 'p1' }]) expect(verdict([l], id)).toEqual({ kind: 'notFresh', title: 'Je benen zijn morgen nog niet fris.', text: `Dan staat ${templates.find((t) => t.id === id)?.name} klaar.` });
    }
    // Upper body twice is no matter of the legs, so it says nothing.
    expect(verdict([log('tpl_upper_a', { durationMinutes: 45 })], 'tpl_upper_b')?.kind).not.toBe('go');
  });
  it('an easy long run and then heavy legs: too close for the planner, but Je stand calls the legs fresh', () => {
    const run = log('tpl_long_run', { sport: 'running', durationMinutes: 95, rpe: 3 });
    expect(fatigueWord(legFatigueOn(TOMORROW, { logs: [run], plannedSessions: [], templates, today: TODAY }).index).word).toBe('Fris');
    expect(verdict([run], 'tpl_lower_a')).toEqual({ kind: 'notFresh', title: 'Je benen krijgen weinig rust tot morgen.', text: `Dan staat ${templates.find((t) => t.id === 'tpl_lower_a')?.name} klaar.` });
  });
  it('holds tomorrow against everything of the last days, not only the training on this screen', () => {
    const legs = log('tpl_lower_a', { durationMinutes: 45, rpe: 7, completedAt: `${TODAY}T08:00:00Z` });
    const ride = log('tpl_bike', { durationMinutes: 20, completedAt: `${TODAY}T17:00:00Z` });
    for (const id of ['tpl_lower_b', 'tpl_intervals']) expect(verdict([legs, ride], id)?.kind).toBe('notFresh');
    const hike = after(1, { durationMinutes: 180, outdoorData: { durationMinutes: 180, distanceKm: 10, elevationGainM: 400, elevationLossM: 400, source: 'manual' } });
    const upper = log('tpl_upper_a', { durationMinutes: 45 });
    // The planner asks 72 hours after a hike.
    expect(verdict([hike, upper], 'tpl_lower_a')?.kind).toBe('notFresh');
    // Longer ago it keeps nothing apart.
    expect(verdict([{ ...legs, completedDate: '2026-10-18', completedAt: '2026-10-18T08:00:00Z' }, upper], 'tpl_lower_b')?.kind).toBe('go');
  });
  it('it felt worse or much heavier than asked: easy, and nothing when the coach says so already', () => {
    const plannedSessions = [plan('p2', 'tpl_easy_run', TOMORROW)];
    for (const [felt, beside] of [[{ subjectiveFeel: 'worse' as const }, undefined], [{ rpe: 9 }, 'easy']] as const) {
      const bad = { ...l, ...felt };
      expect(screen(bad, { plannedSessions }).tomorrow?.verdict?.kind).toBe('easy');
      const coachNote = coachReaction(bad, templates.find((t) => t.id === l.templateId), program);
      const s = screen(bad, { plannedSessions, coachNote });
      expect(s.tomorrow?.sessions).toHaveLength(1);
      // The note after a high effort is about the next time, not about tomorrow.
      expect(s.tomorrow?.verdict?.kind).toBe(beside);
    }
    expect(screen(l, { plannedSessions, coachNote: coachReaction(l, templates.find((t) => t.id === l.templateId), program) }).tomorrow?.verdict?.kind).toBe('go');
  });
  it('recent pain, on this log or an earlier one: only the trainings', () => {
    const hurt = { painReports: [{ area: 'Knie' as const, score: 6 }] };
    expect(verdict([{ ...l, ...hurt }], 'tpl_easy_run')).toBeUndefined();
    const s = screen(l, { logs: [after(2, { ...hurt, durationMinutes: 30, outdoorData: undefined }), l], plannedSessions: [plan('p2', 'tpl_easy_run', TOMORROW)] });
    expect(s.tomorrow?.sessions).toHaveLength(1);
    expect(s.tomorrow?.verdict).toBeUndefined();
  });
  it('nothing planned is rest, with what comes after it this week', () => {
    expect(screen(l).tomorrow).toEqual({ title: 'Morgen · donderdag', sessions: [], verdict: { kind: 'rest', title: 'Morgen heb je rust.' } });
    const plannedSessions = [plan('p2', 'tpl_long_run', '2026-10-24'), plan('p3', 'tpl_easy_run', '2026-10-23', { status: 'skipped' }), plan('p4', 'tpl_easy_run', '2026-10-27')];
    expect(screen(l, { plannedSessions }).tomorrow?.verdict?.text).toBe('Zaterdag staat Lange duurloop klaar.');
  });
  it('is not there for a training of another day', () => {
    expect(screen({ ...l, completedDate: '2026-10-19' }).tomorrow).toBeUndefined();
  });
});

describe('the advice for next time, looking back', () => {
  const later = (templateId: string) => log(templateId, { completedDate: '2026-10-22', completedAt: '2026-10-22T10:00:00Z', sport: 'running' });
  const old = longRun();

  it('stands while this is your newest run of its kind', () => {
    expect(screen(old, { lookBack: true }).next).toBeDefined();
    expect(screen(old, { lookBack: true, logs: [old, later('tpl_easy_run'), later('tpl_upper_a')] }).next).toBeDefined();
  });
  it('goes when a later run of the same template or kind is there, with its shade on the chart', () => {
    for (const id of ['tpl_long_run', 'tpl_mountain_hike']) {
      const s = screen(old, { lookBack: true, logs: [old, later(id)] });
      expect(s.next, id).toBeUndefined();
      expect(s.chart?.shade).toBeUndefined();
      expect(s.nextWaits).toBe(false);
    }
  });
  it('is as it was right after a training', () => {
    expect(screen(old, { logs: [old, later('tpl_long_run')] }).next).toBeDefined();
  });
});
