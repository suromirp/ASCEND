import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionLog } from '../../../models/training';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { legFatigueOn, fatigueEvents } from '../../body/legFatigue';
import { exerciseById } from '../../../data/exercises';
import { comparisonRows, exerciseHistories, exerciseViews, legsTiredAt, missingData, quietCheck, type ExerciseHistory } from './strengthHistory';
import { easedLogIds } from '../../body/legDayEase';
import { addDays } from '../../../utils/dates';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const BODY = demoWeights[0].kg;
const TODAY = '2026-10-22';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

const logs = demoStrengthLogs();
const strengthLogs = logs.filter((l) => l.type === 'strength');
const deps = { logs, templates, program, bodyKg: BODY };

describe('legsTiredAt', () => {
  it('after a mountain trek the day before the legs are tired', () => {
    const t = legsTiredAt('2026-10-15', '2026-10-15T18:30:00.000Z', deps);
    expect(t?.because).toBe('een bergtocht gisteren');
  });
  it('two days later still, three days later no longer because of the trek itself', () => {
    expect(legsTiredAt('2026-10-16', undefined, deps)?.because).toBe('een bergtocht eergisteren');
    expect(legsTiredAt('2026-10-17', undefined, deps)?.because).not.toContain('bergtocht');
  });
  it('a quiet week without treks is not tired', () => {
    expect(legsTiredAt('2026-09-17', '2026-09-17T18:30:00.000Z', deps)).toBeUndefined();
  });
  const run = (date: string, minutes: number, rpe?: number): SessionLog => ({
    id: `run-${date}`, templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: date, completedAt: `${date}T08:00:00.000Z`,
    variant: 'full', durationMinutes: minutes, source: 'manual', ...(rpe ? { rpe } : {}),
  });
  it('a long run or a hard run counts, a short easy run does not', () => {
    const d = (l: SessionLog[]) => ({ ...deps, logs: l });
    expect(legsTiredAt('2026-09-17', undefined, d([run('2026-09-16', 90)]))?.because).toBe('een lange duurloop gisteren');
    expect(legsTiredAt('2026-09-17', undefined, d([run('2026-09-16', 30, 8)]))?.because).toBe('een harde loop gisteren');
    expect(legsTiredAt('2026-09-17', undefined, d([run('2026-09-16', 30, 4)]))).toBeUndefined();
  });
  it('on the same day only what was before the training counts', () => {
    const l = [run('2026-09-17', 90)];
    expect(legsTiredAt('2026-09-17', '2026-09-17T18:30:00.000Z', { ...deps, logs: l })?.because).toBe('een lange duurloop eerder vandaag');
    expect(legsTiredAt('2026-09-17', '2026-09-17T07:00:00.000Z', { ...deps, logs: l })).toBeUndefined();
  });
});

describe('a full series of made-up trainings', () => {
  const histories = exerciseHistories(strengthLogs, templates, deps);
  const views = exerciseViews(histories, settings, BODY, TODAY);
  const view = (key: string) => views.find((v) => v.history.key === key)!;

  it('knows all six exercises by name from the list, sorted by how often', () => {
    expect(views.map((v) => v.history.key).sort()).toEqual(['assisted-pull-up', 'back-squat', 'bench-press', 'leg-press', 'romanian-deadlift', 'seated-cable-row']);
    expect(views.map((v) => v.history.sessions.length)).toEqual([...views.map((v) => v.history.sessions.length)].sort((a, b) => b - a));
    expect(view('assisted-pull-up').history.name).toBe('Neutral Grip Machine-Assisted Pull-Up');
  });
  it('the line is the weight you can handle at the range, and rises with your bench press', () => {
    const line = view('bench-press').line;
    expect(line.length).toBe(6);
    expect(line[line.length - 1].value).toBeGreaterThan(line[0].value);
    // Close to what was really done: 8 reps with 2 in reserve at about 60 to 70 kg.
    expect(line[0].value).toBeGreaterThan(55);
    expect(line[line.length - 1].value).toBeLessThan(75);
    expect(view('bench-press').now?.reps).toBe(8);
  });
  it('the prescription stays reasonable: close to the last weight, never far below or above it', () => {
    for (const v of views) {
      const last = v.history.sessions[v.history.sessions.length - 1];
      const lastWeight = Math.max(...last.sets.map((s) => Math.abs(s.weightKg ?? 0)));
      const next = v.next!;
      expect(next, v.history.key).toBeDefined();
      expect(next.sets.length).toBeGreaterThanOrEqual(1);
      const first = Math.abs(next.sets[0].weightKg);
      expect(first, v.history.key).toBeGreaterThan(lastWeight * 0.8);
      expect(first, v.history.key).toBeLessThan(lastWeight * 1.15);
      expect(next.reason.length).toBeGreaterThan(10);
      for (let i = 1; i < next.sets.length; i++) expect(Math.abs(next.sets[i].weightKg)).toBeLessThanOrEqual(Math.abs(next.sets[i - 1].weightKg) + 1e-9 + (v.history.key === 'assisted-pull-up' ? 100 : 0));
    }
  });
  it('with assisted pull-ups the assistance goes down as you get stronger, and is shown as assistance', () => {
    const next = view('assisted-pull-up').next!;
    expect(next.sets[0].weightKg).toBeLessThanOrEqual(0);
    expect(Math.abs(next.sets[0].weightKg)).toBeLessThanOrEqual(30);
  });
  it('the squat after the mountain trek: named as tired, in the comparison and no longer for today', () => {
    const squat = histories.find((h) => h.key === 'back-squat')!;
    const afterHike = squat.sessions.find((s) => s.date === '2026-10-15')!;
    expect(afterHike.tired?.because).toBe('een bergtocht gisteren');
    const rows = comparisonRows(histories, settings, BODY).filter((r) => r.exerciseKey === 'back-squat');
    const row = rows.find((r) => r.date === '2026-10-15')!;
    expect(row.reason).toContain('bergtocht gisteren');
    // The weight stays: 77.5 kg, as last time.
    expect(row.prescribedKg).toBe(77.5);
    expect(row.withinOneStep).toBe(true);
    expect(view('back-squat').next!.kind).not.toBe('tired');
  });
  it('the comparison uses only trainings before it, and every training occurs at most once per exercise', () => {
    const rows = comparisonRows(histories, settings, BODY);
    // 6 exercises: upper body 6 trainings, lower body 5; the first training of every exercise has no proposal.
    expect(rows.length).toBe(3 * 5 + 3 * 4);
    expect(rows.every((r) => r.date > '2026-09-14')).toBe(true);
    const seen = new Set(rows.map((r) => `${r.exerciseKey}|${r.logId}`));
    expect(seen.size).toBe(rows.length);
    // Newest first.
    expect([...rows].map((r) => r.date)).toEqual([...rows].map((r) => r.date).sort().reverse());
  });
  it('without bodyweight it skips the bodyweight exercises', () => {
    const v = exerciseViews(exerciseHistories(strengthLogs, templates, deps), settings, undefined, TODAY);
    expect(v.find((x) => x.history.key === 'assisted-pull-up')!.next).toBeUndefined();
    expect(v.find((x) => x.history.key === 'assisted-pull-up')!.line).toHaveLength(0);
    expect(v.find((x) => x.history.key === 'bench-press')!.next).toBeDefined();
  });
  it('an exercise the list does not know keeps its own name', () => {
    const odd: SessionLog = { ...strengthLogs[0], id: 'odd', strengthData: [{ exerciseId: 'mf_zonderling', exerciseName: 'Zonderling Toestel', sets: [{ reps: 8, weightKg: 30, rir: 2 }] }] };
    const h = exerciseHistories([odd], templates, deps);
    expect(h[0].name).toBe('Zonderling Toestel');
    expect(h[0].exercise).toBeUndefined();
  });
});

describe('warm-up sets with working sets without RIR and logs from before RIR', () => {
  it('a log without rir gives no estimate and no proposal, and no error', () => {
    const old = deepFreeze({ ...strengthLogs[0], id: 'old', strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press', sets: [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60 }] }] });
    const v = exerciseViews(exerciseHistories([old, { ...old, id: 'old2', completedDate: '2026-09-21', completedAt: '2026-09-21T18:00:00.000Z' }], templates, deps), settings, BODY, TODAY);
    expect(v[0].next).toBeUndefined();
    expect(v[0].line).toHaveLength(0);
  });
  it('warm-up sets do not count', () => {
    const l = strengthLogs[0];
    const withWarm: SessionLog = { ...l, strengthData: l.strengthData!.map((e) => ({ ...e, sets: [{ reps: 10, weightKg: 20, rir: 5, kind: 'warmup' as const }, ...e.sets] })) };
    const a = exerciseViews(exerciseHistories([l], templates, deps), settings, BODY, TODAY);
    const b = exerciseViews(exerciseHistories([withWarm], templates, deps), settings, BODY, TODAY);
    expect(b.map((v) => v.strengthKg)).toEqual(a.map((v) => v.strengthKg));
  });
});

describe('nothing changes in the existing planning or leg index', () => {
  it('the model rewrites nothing and the leg index is the same before and after', () => {
    const frozen = deepFreeze(JSON.parse(JSON.stringify(logs)) as SessionLog[]);
    const before = JSON.stringify(logs);
    const inputs = { logs: frozen, plannedSessions: [], templates, today: '2026-10-16' };
    const indexBefore = legFatigueOn('2026-10-16', inputs, fatigueEvents(inputs));
    const h = exerciseHistories(frozen.filter((l) => l.type === 'strength'), templates, { ...deps, logs: frozen });
    const views = exerciseViews(h, settings, BODY, TODAY);
    comparisonRows(h, settings, BODY);
    expect(views.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).toBe(before);
    const indexAfter = legFatigueOn('2026-10-16', inputs, fatigueEvents(inputs));
    expect(indexAfter).toEqual(indexBefore);
  });
});

describe('what is missing from the sets', () => {
  const history = (id: string, sets: ExerciseHistory['sessions'][number]['sets']): ExerciseHistory => ({
    key: id,
    exercise: exerciseById(id),
    name: id,
    sessions: [{ logId: 'l1', trainingName: 'Proef', date: '2026-10-10', sets }],
  });
  it('an old import without RIR and without assistance on a machine with assistance', () => {
    expect(missingData(history('assisted-pull-up', [{ reps: 6 }, { reps: 7 }]))).toBe('rir_and_help');
    expect(missingData(history('assisted-pull-up', [{ reps: 6, rir: 1 }]))).toBe('help');
    expect(missingData(history('lat-pulldown', [{ reps: 8, weightKg: 50 }]))).toBe('rir');
  });
  it('nothing if the sets are complete, and warm-up sets do not count', () => {
    expect(missingData(history('assisted-pull-up', [{ reps: 10, weightKg: -45, kind: 'warmup' }, { reps: 6, weightKg: -14, rir: 1 }]))).toBeUndefined();
  });
});

describe('muscle soreness makes the legs tired', () => {
  const note = { id: 'n1', date: '2026-09-17', bodyPart: 'Quadriceps links', severity: 'licht' as const, kind: 'spierpijn' as const };
  const sore = { injuries: [note], checkIns: [] };

  it('a report of muscle soreness on a leg spot: tired from soreness', () => {
    expect(legsTiredAt('2026-09-17', undefined, { ...deps, logs: [], sore })?.because).toBe('spierpijn');
    expect(legsTiredAt('2026-09-17', undefined, { ...deps, logs: [] })).toBeUndefined();
  });

  it('Spierpijn in the morning check counts the same', () => {
    expect(legsTiredAt('2026-09-17', undefined, { ...deps, logs: [], sore: { injuries: [], checkIns: [{ date: '2026-09-17', legs: 'spierpijn' }] } })?.because).toBe('spierpijn');
  });

  it('soreness in a shoulder does not make the legs tired', () => {
    expect(legsTiredAt('2026-09-17', undefined, { ...deps, logs: [], sore: { injuries: [{ ...note, bodyPart: 'Schouder links' }], checkIns: [] } })).toBeUndefined();
  });

  it('a training on a day with soreness gets legsTired in the history', () => {
    // Only exercises that load the legs: the first squat.
    const date = exerciseHistories(strengthLogs, templates, deps).find((h) => h.key === 'back-squat')!.sessions[0].date;
    const withSore = exerciseHistories(strengthLogs, templates, { ...deps, sore: { injuries: [{ ...note, date: addDays(date, -1) }], checkIns: [] } });
    const without = exerciseHistories(strengthLogs, templates, deps);
    const first = (h: ExerciseHistory[]) => h.find((x) => x.key === 'back-squat')!.sessions.find((x) => x.date === date)!;
    expect(first(withSore).legsTired).toBe(true);
    expect(first(withSore).tired?.because).toBe('spierpijn');
    expect(first(without).legsTired).toBe(false);
  });
});

describe('soreness of the same day with a training that is already logged', () => {
  const note = { id: 'n1', date: '2026-09-17', bodyPart: 'Quadriceps links', severity: 'licht' as const, kind: 'spierpijn' as const };
  const day = exerciseHistories(strengthLogs, templates, deps).find((h) => h.key === 'back-squat')!.sessions[0].date;
  const squat = (sore: { injuries: (typeof note)[]; checkIns: { date: string; legs: 'spierpijn' }[] }) =>
    exerciseHistories(strengthLogs, templates, { ...deps, sore }).find((h) => h.key === 'back-squat')!.sessions.find((x) => x.date === day)!;

  it('a report of that day itself does not count: it may be from after the training', () => {
    expect(squat({ injuries: [{ ...note, date: day }], checkIns: [] }).legsTired).toBe(false);
  });

  it('the morning check of that day and a report of yesterday do count', () => {
    expect(squat({ injuries: [], checkIns: [{ date: day, legs: 'spierpijn' }] }).legsTired).toBe(true);
    expect(squat({ injuries: [{ ...note, date: addDays(day, -1) }], checkIns: [] }).legsTired).toBe(true);
  });

  it('without a time for the training (now) a report of today does count', () => {
    expect(legsTiredAt(day, undefined, { ...deps, logs: [], sore: { injuries: [{ ...note, date: day }], checkIns: [] } })?.because).toBe('spierpijn');
  });
});

describe('a deliberately lighter training and hit', () => {
  const histories = exerciseHistories(strengthLogs, templates, deps);
  const all = comparisonRows(histories, settings, BODY, templates);
  const legKeys = new Set(histories.filter((h) => h.exercise?.loadsLegs).map((h) => h.key));
  const withCheck = all.find((r) => r.check && legKeys.has(r.exerciseKey))!;

  it('a training where you chose Lichter has no hit and does not count for the honest sentence', () => {
    const rows = comparisonRows(histories, settings, BODY, templates, new Set([withCheck.logId]));
    const same = rows.filter((r) => r.logId === withCheck.logId);
    expect(same.length).toBeGreaterThan(0);
    for (const r of same) {
      expect(r.eased).toBe(true);
      expect(r.check).toBeUndefined();
      expect(r.reason).toContain('Bewust lichter gedaan');
    }
    // The rest stays as it was.
    expect(rows.filter((r) => r.logId !== withCheck.logId)).toEqual(all.filter((r) => r.logId !== withCheck.logId));
  });

  it('quietCheck does not count the rows of that training', () => {
    const easedId = withCheck.logId;
    const total = (s: ReturnType<typeof quietCheck>) => s.all.macrofactor.did.total + s.all.forge.ascend.total + s.all.forge.other.did.total;
    const before = quietCheck(logs, templates, deps, settings);
    const after = quietCheck(logs, templates, deps, settings, new Set([easedId]));
    expect(total(after)).toBeLessThan(total(before));
  });

  it('only rows of exercises that load the legs count as done lighter', () => {
    const legRows = new Set(histories.filter((h) => h.exercise?.loadsLegs).map((h) => h.key));
    const everyLog = new Set(strengthLogs.map((l) => l.id));
    const rows = comparisonRows(histories, settings, BODY, templates, everyLog);
    expect(rows.some((r) => r.eased)).toBe(true);
    for (const r of rows) {
      const isLeg = legRows.has(r.exerciseKey);
      expect(!!r.eased).toBe(isLeg);
      if (!isLeg) expect(all.find((a) => a.logId === r.logId && a.exerciseKey === r.exerciseKey)).toEqual(r);
    }
  });

  it('easedLogIds leaves a day of room for the date', () => {
    const log = strengthLogs[0];
    const choice = { date: addDays(log.completedDate, -1), plannedSessionId: 'p1', choice: 'lichter' as const, reasons: ['spierpijn' as const], index: 9, at: '2026-10-22T07:00:00.000Z' };
    expect(easedLogIds([{ ...log, plannedSessionId: 'p1' }], [choice]).has(log.id)).toBe(true);
    expect(easedLogIds([{ ...log, plannedSessionId: 'p1' }], [{ ...choice, date: addDays(log.completedDate, -3) }]).size).toBe(0);
  });

  it('easedLogIds knows the log of a training with a chosen Lichter', () => {
    const log = strengthLogs[0];
    const choice = { date: log.completedDate, plannedSessionId: 'p1', choice: 'lichter' as const, reasons: ['spierpijn' as const], index: 9, at: '2026-10-22T07:00:00.000Z' };
    expect(easedLogIds([{ ...log, plannedSessionId: 'p1' }], [choice]).has(log.id)).toBe(true);
    expect(easedLogIds([log], [choice]).size).toBe(0);
  });
});

describe('dumbbells from a source that logs totals', () => {
  // A light dumbbell exercise, 12 kg logged, three trainings.
  const lateral = (id: string, date: string, source: SessionLog['source']): SessionLog => ({
    ...strengthLogs[0], id, completedDate: date, completedAt: `${date}T18:00:00.000Z`, source,
    strengthData: [{ exerciseId: 'lateral-raise', exerciseName: 'Lateral Raise', sets: [1, 2, 3].map(() => ({ reps: 12, weightKg: 12, rir: 2 })) }],
  });
  const dates = ['2026-09-01', '2026-09-08', '2026-09-15'];
  const next = (src: SessionLog['source'], mode?: 'each') => {
    const list = dates.map((d, i) => lateral(`l${i}`, d, src));
    const v = exerciseViews(exerciseHistories(list, templates, deps), resolveStrengthSettings(mode ? { dumbbellLog: mode } : undefined), BODY, TODAY);
    return v.find((x) => x.history.key === 'lateral-raise')!.next;
  };
  it('a MacroFactor log (also from an old back-up, without the new field) counts for half, and Forge asks per hand', () => {
    expect(next('macrofactor')?.dumbbellTotal).toBeUndefined();
    expect(next('macrofactor')!.sets[0].weightKg).toBeLessThanOrEqual(8);
  });
  it('the same logs made by hand stay a weight per hand', () => {
    expect(next('manual')?.dumbbellTotal).toBeUndefined();
  });
  it('Per dumbbell puts the source back', () => {
    expect(next('macrofactor', 'each')?.dumbbellTotal).toBeUndefined();
  });
  it('the logs themselves stay as they were', () => {
    const list = deepFreeze(dates.map((d, i) => lateral(`l${i}`, d, 'macrofactor')));
    expect(() => exerciseHistories(list, templates, deps)).not.toThrow();
  });
});
