// Vandaag, Week and the week strip read the same day from `weekPlan`. The mission is an open row of Week on that day,
// and the strip shows the same rows in the same order, except what the day of doing moves. Both name that difference
// with a word.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import { addDays } from '../../utils/dates';
import { isEmptyRest, hiddenFromDay, weekPlan } from './dayPlan';
import { dayOrder, orderDay } from './dayOrder';
import { doneOnOtherDay } from './weekRow';
import { isDraftOpen } from '../history/sessionStatus';
import { trainingRowsForYourDay } from '../today/yourDay';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const MONDAY = '2026-11-16';
const WEDNESDAY = '2026-11-18';

const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0, ...over });
const logFor = (s: PlannedSession, completedDate: string): SessionLog => ({
  id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templateById.get(s.templateId)!.type, completedDate, completedAt: `${completedDate}T07:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

describe('weekPlan', () => {
  it('puts two trainings on a day in the order of dayOrder, also in the bar', () => {
    const legs = row('legs', 'tpl_lower_a', WEDNESDAY, { order: 0 });
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY, { order: 1 });
    const day = weekPlan({ weekStart: MONDAY, sessions: [legs, tempo], logs: [], templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect(day.sessions.map((s) => s.id)).toEqual(['tempo', 'legs']);
    expect(day.strip.map((e) => e.session.id)).toEqual(['tempo', 'legs']);
    expect(day.primary?.id).toBe('tempo');
  });

  it('keeps a done training on its day in Week and puts it in the bar on the day it was done, with the planned day added', () => {
    const tempo = row('tempo', 'tpl_tempo_run', '2026-11-19');
    const plan = weekPlan({ weekStart: MONDAY, sessions: [tempo], logs: [logFor(tempo, WEDNESDAY)], templateById, today: WEDNESDAY });
    expect(plan.day('2026-11-19').sessions.map((s) => s.id)).toEqual(['tempo']);
    expect(plan.day('2026-11-19').strip).toEqual([]);
    expect(plan.day(WEDNESDAY).strip.map((e) => ({ id: e.session.id, done: e.done, plannedOn: e.plannedOn }))).toEqual([{ id: 'tempo', done: true, plannedOn: 'do 19' }]);
    expect(plan.day(WEDNESDAY).primary).toBeUndefined();
  });

  it('the card on Vandaag counts on the day it was done: a training of Thursday done on Wednesday', () => {
    // On Wednesday nothing is planned and the tempo run of Thursday was done, so the card says done, like the strip. On
    // Thursday nothing is left, so it is a free day and not "Vandaag zit erop" without a name.
    const tempo = row('tempo', 'tpl_tempo_run', '2026-11-19');
    const logs = [logFor(tempo, WEDNESDAY)];
    const wednesday = weekPlan({ weekStart: MONDAY, sessions: [tempo], logs, templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect({ allDone: wednesday.allDone, anyDone: wednesday.anyDone, primary: wednesday.primary }).toEqual({ allDone: true, anyDone: true, primary: undefined });
    const thursday = weekPlan({ weekStart: MONDAY, sessions: [tempo], logs, templateById, today: '2026-11-19' }).day('2026-11-19');
    expect({ allDone: thursday.allDone, anyDone: thursday.anyDone, primary: thursday.primary, rest: thursday.rest }).toEqual({ allDone: false, anyDone: false, primary: undefined, rest: undefined });
    expect(thursday.strip).toEqual([]);
  });

  it('the card on Vandaag: done on its own day, and an open training next to it', () => {
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY, { order: 0 });
    const upper = row('upper', 'tpl_upper_a', WEDNESDAY, { order: 1 });
    const one = weekPlan({ weekStart: MONDAY, sessions: [tempo], logs: [logFor(tempo, WEDNESDAY)], templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect([one.allDone, one.anyDone]).toEqual([true, true]);
    const two = weekPlan({ weekStart: MONDAY, sessions: [tempo, upper], logs: [logFor(tempo, WEDNESDAY)], templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect([two.allDone, two.anyDone, two.primary?.id]).toEqual([false, true, 'upper']);
  });

  it('leaves out a skipped rest day and what a period dropped, in one place', () => {
    const rest = row('rest', 'tpl_herstel', WEDNESDAY, { status: 'skipped' });
    const dropped = row('dropped', 'tpl_upper_a', WEDNESDAY, { status: 'skipped', leave: { periodId: 'p', role: 'dropped' } } as Partial<PlannedSession>);
    const skipped = row('skipped', 'tpl_tempo_run', WEDNESDAY, { status: 'skipped' });
    expect(hiddenFromDay(rest, templateById)).toBe(true);
    expect(hiddenFromDay(dropped, templateById)).toBe(true);
    expect(hiddenFromDay(skipped, templateById)).toBe(false);
    const day = weekPlan({ weekStart: MONDAY, sessions: [rest, dropped, skipped], logs: [], templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect(day.sessions.map((s) => s.id)).toEqual(['skipped']);
    expect(day.strip).toEqual([]);
    expect(day.primary).toBeUndefined();
  });

  it('with fever chooses no training as mission, and with a cold nothing heavy', () => {
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY);
    const fever: IllnessEpisode = { id: 'z', kind: 'below_neck', startDate: WEDNESDAY } as IllnessEpisode;
    const day = weekPlan({ weekStart: MONDAY, sessions: [tempo], logs: [], templateById, today: WEDNESDAY, illness: [fever] }).day(WEDNESDAY);
    expect(day.primary).toBeUndefined();
    // The row stays in Week and in the strip.
    expect(day.sessions.map((s) => s.id)).toEqual(['tempo']);
    expect(day.strip.map((e) => e.session.id)).toEqual(['tempo']);
  });

  it('gives the illness rule only for today; another day calculates without the illness of today', () => {
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY);
    // Tomorrow still falls in the current illness (`dayRules` sees it up to and including tomorrow), but the day plan
    // of tomorrow leaves the illness out.
    const later = row('later', 'tpl_tempo_run', addDays(WEDNESDAY, 1));
    const earlier = row('earlier', 'tpl_tempo_run', MONDAY);
    const fever: IllnessEpisode = { id: 'z', kind: 'below_neck', startDate: WEDNESDAY } as IllnessEpisode;
    const plan = weekPlan({ weekStart: MONDAY, sessions: [earlier, tempo, later], logs: [], templateById, today: WEDNESDAY, illness: [fever] });
    expect(plan.day(WEDNESDAY).primary).toBeUndefined();
    expect(plan.day(addDays(WEDNESDAY, 1)).primary?.id).toBe('later');
    expect(plan.day(MONDAY).primary?.id).toBe('earlier');
    expect(plan.day(addDays(WEDNESDAY, 1)).rest).toBeUndefined();
  });

  it('a rest row that was not ticked off is an empty day, one you ticked off stays', () => {
    const rest = row('rest', 'tpl_herstel', WEDNESDAY);
    const day = weekPlan({ weekStart: MONDAY, sessions: [rest], logs: [], templateById, today: WEDNESDAY }).day(WEDNESDAY);
    expect([day.sessions, day.rest, day.strip]).toEqual([[], undefined, []]);
    const log = { id: 'l', plannedSessionId: 'rest', templateId: 'tpl_herstel', completedDate: WEDNESDAY } as SessionLog;
    expect(weekPlan({ weekStart: MONDAY, sessions: [rest], logs: [log], templateById, today: WEDNESDAY }).day(WEDNESDAY).sessions.map((s) => s.id)).toEqual(['rest']);
  });
});

// The same invariants over random states: ill, two on a day, done on another day, skipped.
function rng(seed: number) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

function randomState(seed: number) {
  const pool = ['tpl_tempo_run', 'tpl_lower_a', 'tpl_upper_a', 'tpl_long_run', 'tpl_herstel', 'tpl_easy_run'];
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const sessions: PlannedSession[] = [];
  const logs: SessionLog[] = [];
  for (let i = 0; i < 10; i++) {
    const date = addDays(MONDAY, Math.floor(r() * 9) - 1);
    const s = row(`s${i}`, pick(pool), date, { order: Math.floor(r() * 3), status: r() < 0.15 ? 'skipped' : 'planned' });
    sessions.push(s);
    if (s.status !== 'skipped' && r() < 0.4) logs.push(logFor(s, addDays(date, pick([0, 0, -1, 1, 2]))));
  }
  const today = addDays(MONDAY, Math.floor(r() * 7));
  // An open draft: a training from before today with a draft in Forge and without a log.
  const draftable = sessions.filter((s) => s.scheduledDate < today && s.status !== 'skipped' && !logs.some((l) => l.plannedSessionId === s.id));
  const openDraft = draftable.length > 0 && r() < 0.5 ? pick(draftable).id : undefined;
  const illness: IllnessEpisode[] = r() < 0.2 ? [{ id: 'z', kind: pick(['above_neck', 'below_neck', 'stomach'] as const), startDate: today }] : [];
  return { sessions, logs, today, openDraft, plan: weekPlan({ weekStart: MONDAY, sessions, logs, templateById, today, illness }) };
}
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('invariant 3: one day, one answer', () => {
  it('the states hit every case: two on a day, moved by the day it was done, a mission', () => {
    const days = SEEDS.flatMap((seed) => randomState(seed).plan.days);
    expect(days.some((d) => d.strip.some((e) => e.plannedOn))).toBe(true);
    expect(days.some((d) => d.order)).toBe(true);
    expect(days.some((d) => d.primary)).toBe(true);
    expect(SEEDS.some((seed) => randomState(seed).openDraft)).toBe(true);
  });

  for (const seed of SEEDS) {
    it(`state ${seed}`, () => {
      const { sessions, logs, plan, today, openDraft } = randomState(seed);
      const logged = new Map(logs.map((l) => [l.plannedSessionId!, l]));
      const shown = (s: PlannedSession) => templateById.get(s.templateId)!.type !== 'recovery' && s.status !== 'skipped';

      // An open draft stays in Week on its day, is in the strip when it is a training, and is never the mission of
      // today.
      const draft = sessions.find((s) => s.id === openDraft);
      // A rest row has nothing to open, so it is no draft either.
      if (draft && !isEmptyRest(draft, templateById, new Set()) && isDraftOpen(draft, openDraft, today) && draft.scheduledDate >= MONDAY) {
        expect(plan.day(draft.scheduledDate).sessions).toContain(draft);
        if (shown(draft)) expect(plan.day(draft.scheduledDate).strip.map((e) => e.session)).toContain(draft);
        expect(plan.day(today).primary?.id).not.toBe(draft.id);
      }
      for (const day of plan.days) {
        // The mission is an open row of Week on that day.
        if (day.primary) {
          expect(day.sessions).toContain(day.primary);
          expect(logged.has(day.primary.id)).toBe(false);
          expect(day.primary.status).not.toBe('skipped');
        }
        // The card on Vandaag counts what the strip shows as done, by the day of doing.
        if (day.strip.some((e) => e.done)) expect(day.anyDone).toBe(true);
        // The order of Week is the one of Vandaag (`dayOrder`).
        const open = day.sessions.filter((s) => !logged.has(s.id));
        const tomorrow = sessions.filter((s) => s.scheduledDate === addDays(day.date, 1));
        expect(day.sessions).toEqual(orderDay([...day.sessions], dayOrder(open, tomorrow, templateById)));
        // The strip: the same trainings as Week in the same order, except what the day of doing moves.
        const stay = day.sessions.filter((s) => shown(s) && (logged.get(s.id)?.completedDate ?? day.date) === day.date);
        const own = day.strip.filter((e) => !e.plannedOn).map((e) => e.session);
        expect(own).toEqual(stay);
        // What the strip moves is named in both: the strip gives the planned day and Week the day of doing.
        for (const e of day.strip.filter((x) => x.plannedOn)) {
          expect(e.done).toBe(true);
          expect(doneOnOtherDay(e.session, logged.get(e.session.id))).toBeTruthy();
        }
        for (const s of day.sessions.filter((x) => shown(x) && logged.has(x.id) && logged.get(x.id)!.completedDate !== day.date)) {
          expect(doneOnOtherDay(s, logged.get(s.id))).toBeTruthy();
          expect(day.strip.some((e) => e.session.id === s.id)).toBe(false);
        }
      }
    });
  }
});

// From the third day of an illness the training of today is still an open row, because the proposal only took away the
// first two days. "Je dag" must not name it when the card says there is no training today.
describe('sick after the first two days', () => {
  const START = addDays(WEDNESDAY, -3);
  it('fever: the training of today is held back and is not in Je dag; tomorrow calculates without', () => {
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY);
    const later = row('later', 'tpl_tempo_run', addDays(WEDNESDAY, 1));
    const fever = { id: 'z', kind: 'below_neck', startDate: START } as IllnessEpisode;
    const plan = weekPlan({ weekStart: MONDAY, sessions: [tempo, later], logs: [], templateById, today: WEDNESDAY, illness: [fever] });
    const today = plan.day(WEDNESDAY);
    expect(today.primary).toBeUndefined();
    expect(today.illHeld.map((s) => s.id)).toEqual(['tempo']);
    expect(trainingRowsForYourDay(today.sessions, today.primary?.id, () => 'planned', today.illHeld)).toEqual([]);
    expect(plan.day(addDays(WEDNESDAY, 1)).illHeld).toEqual([]);
  });

  it('nose or throat: the heavy one is held back, the easy run stays the mission', () => {
    const easy = row('easy', 'tpl_easy_run', WEDNESDAY, { order: 0 });
    const intervals = row('hard', 'tpl_tempo_run', WEDNESDAY, { order: 1 });
    const cold = { id: 'k', kind: 'above_neck', startDate: START } as IllnessEpisode;
    const today = weekPlan({ weekStart: MONDAY, sessions: [easy, intervals], logs: [], templateById, today: WEDNESDAY, illness: [cold] }).day(WEDNESDAY);
    expect(today.primary?.id).toBe('easy');
    expect(today.illHeld.map((s) => s.id)).toEqual(['hard']);
    expect(trainingRowsForYourDay(today.sessions, today.primary?.id, () => 'planned', today.illHeld)).toEqual([]);
  });

  it('healthy: nothing held back', () => {
    const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY);
    expect(weekPlan({ weekStart: MONDAY, sessions: [tempo], logs: [], templateById, today: WEDNESDAY }).day(WEDNESDAY).illHeld).toEqual([]);
  });
});
