import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlanChangeProposal } from '../../../models/planChange';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { mergeForgePlan } from '../../../storage/forge/strengthBlockAccept';
import {
  RAMP_ASK_GAP_DAYS, rampProposal, rampProposalAccepted, rampProposalDeclined, rampProposalFor, rampProposalText, rampRowUndone, rampStatus,
} from './rampProposal';
import { strengthDoneWeeks } from './strengthDoneWeeks';
import { draftStrengthModel } from './strengthBlockDraft';
import { moveForgePlanEntry } from './strengthBlockMerge';
import { activeRampRow, rampOn } from './strengthRamp';
import { cleanForgePlan, type RampEntry } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { leftOutOfCount } from '../../week/weekLogs';

const { templates } = buildDefaultProgramData();
const IDS = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
const strategy = { id: 'blk', startDate: '2026-11-02', sessionTemplateIds: IDS, sessionsPerWeek: 3 };
// A Wednesday; the weeks before it are made up.
const TODAY = '2026-12-16';
const NOW = '2026-12-16T08:00:00.000Z';

const plannedWeek = (monday: string): PlannedSession[] => IDS.map((templateId, i) => ({
  id: `p-${monday}-${i}`, templateId, scheduledDate: addDays(monday, i * 2), weekStartDate: monday, status: 'planned', order: i,
} as PlannedSession));

const logFor = (p: PlannedSession, sets: number): SessionLog => ({
  id: `log-${p.id}`, plannedSessionId: p.id, templateId: p.templateId, type: 'strength', completedDate: p.scheduledDate, completedAt: `${p.scheduledDate}T18:00:00.000Z`, variant: 'full', durationMinutes: 50,
  strengthData: [{ exerciseId: 'bench_press', exerciseName: 'Bankdrukken', sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60 })) }],
} as unknown as SessionLog);

const MONDAYS = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
const planned = MONDAYS.flatMap(plannedWeek);
const of = (monday: string) => planned.filter((p) => p.weekStartDate === monday);

// Per week how many trainings were done and with how many working sets.
function logsWith(perWeek: Record<string, number[]>): SessionLog[] {
  return Object.entries(perWeek).flatMap(([monday, sets]) => sets.map((n, i) => logFor(of(monday)[i], n)));
}

const leftOutFor = (logs: SessionLog[], changes: PlanChangeProposal[] = []) =>
  leftOutOfCount(planned, changes, undefined, TODAY, '2026-11-02', { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });

const propose = (model: StrengthSettings | undefined, logs: SessionLog[], extra: { changes?: PlanChangeProposal[]; today?: string; restWeek?: (m: string) => boolean } = {}) =>
  rampProposalFor({ program: undefined, model, strategy, planned, logs, templates, leftOut: leftOutFor(logs, extra.changes), today: extra.today ?? TODAY, now: NOW, ...(extra.restWeek ? { restWeek: extra.restWeek } : {}) });

// Three weeks with strength logs, each with one training of 8 sets out of the three.
const LOW = logsWith({ '2026-11-23': [8], '2026-11-30': [8], '2026-12-07': [8] });

describe('Opbouw starten in a block without a ramp', () => {
  it('proposes after three weeks with strength logs below 70 percent of the planned sets', () => {
    const p = propose({}, LOW)!;
    expect(p.kind).toBe('start');
    expect(p.blockId).toBe('blk');
    expect(p.weekStart).toBe('2026-12-14');
    expect(p.doneSets).toBe(8);
    expect(p.askSets).toBeGreaterThan(15);
    expect(p.ramp?.perTraining?.start).toBe(8);
    const text = rampProposalText(p);
    expect(text.title).toBe('Opbouw starten');
    expect(text.lines.join(' ')).toContain('Opbouwen vanaf 8? Elke week komt er iets bij. Je doel blijft je doel.');
  });

  it('not with two weeks below the plan; a week without a strength log does not count', () => {
    const full = (monday: string) => of(monday).map(() => 23);
    // The week before last has no strength log (vacation), so the three weeks are the two before it and
    // the one after it.
    const logs = logsWith({ '2026-11-16': full('2026-11-16'), '2026-11-23': [8], '2026-12-07': [8] });
    expect(propose({}, logs)).toBeUndefined();
  });

  it('what the plan itself removed does not count as dropout (leftOutOfCount)', () => {
    // Every week had one training of 18 sets; the plan took away the other two.
    const logs = logsWith({ '2026-11-23': [18], '2026-11-30': [18], '2026-12-07': [18] });
    expect(propose({}, logs)?.kind).toBe('start');
    const removedIds = new Set(['2026-11-23', '2026-11-30', '2026-12-07'].flatMap((m) => of(m).slice(1).map((p) => p.id)));
    const after = planned.map((p) => (removedIds.has(p.id) ? { ...p, status: 'skipped' as const } : p));
    const run = (trigger: string) => {
      const change = { id: 'c1', trigger, resolution: 'accepted', changes: [...removedIds].map((id) => ({ action: 'remove', plannedSessionId: id })) } as unknown as PlanChangeProposal;
      const leftOut = leftOutOfCount(after, [change], undefined, TODAY, '2026-11-02', { loggedIds: new Set(logs.map((l) => l.plannedSessionId)) });
      return rampProposalFor({ program: undefined, model: {}, strategy, planned: after, logs, templates, leftOut, today: TODAY, now: NOW });
    };
    expect(run('week_floor')).toBeUndefined();
    // Skipped by yourself does count: planned and not done.
    expect(run('session_skipped')?.kind).toBe('start');
  });

  it('a light week or a rest week of the running program does not count', () => {
    expect(propose({}, LOW, { restWeek: (m) => m === '2026-11-30' })).toBeUndefined();
    const light: StrengthSettings = { forgePlan: { blk: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde', at: '2026-12-06T10:00:00.000Z' }] } } };
    expect(propose(light, LOW)).toBeUndefined();
  });

  it('not with the setting Rustig opbouwen off', () => {
    expect(propose({ rampOn: false }, LOW)).toBeUndefined();
  });

  it('Liever niet: four weeks nothing, after that again', () => {
    const declined = rampProposalDeclined({}, 'blk', addDays(TODAY, -(RAMP_ASK_GAP_DAYS - 1)));
    expect(propose(declined, LOW)).toBeUndefined();
    const older = rampProposalDeclined({}, 'blk', addDays(TODAY, -RAMP_ASK_GAP_DAYS));
    expect(propose(older, LOW)?.kind).toBe('start');
  });

  it('Akkoord sets a ramp that Forge and Week per spier read; Opbouw stoppen puts it back, the row stays', () => {
    const p = propose({}, LOW)!;
    const accepted = rampProposalAccepted({}, p, NOW);
    expect(accepted.forgePlan?.blk.rampRows).toHaveLength(1);
    // A second tap adds no second row.
    expect(rampProposalAccepted(accepted, p, NOW).forgePlan?.blk.rampRows).toHaveLength(1);
    const week = rampOn({ program: undefined, model: accepted, strategyId: 'blk', logs: LOW, date: TODAY, templateId: 'tpl_upper_a' })!;
    expect(week.week).toBe(1);
    // The limit per training: 8 plus the step.
    expect(week.cap).toBe(10);
    expect(rampStatus(accepted, 'blk', LOW, TODAY, undefined)?.button).toBe('Opbouw stoppen');
    // No new proposal this soon after Akkoord.
    expect(propose(accepted, LOW)).toBeUndefined();
    const stopped = rampRowUndone(accepted, 'blk', 'start', '2026-12-17T08:00:00.000Z');
    expect(rampOn({ program: undefined, model: stopped, strategyId: 'blk', logs: LOW, date: TODAY })).toBeUndefined();
    expect(stopped.forgePlan?.blk.rampRows?.[0].undoneAt).toBe('2026-12-17T08:00:00.000Z');
    expect(rampStatus(stopped, 'blk', LOW, TODAY, undefined)).toBeUndefined();
  });
});

describe('Vastzetten in a block with a ramp', () => {
  const ramp: RampEntry = { from: '2026-11-23', start: { chest: 2, quadriceps: 2, lats: 2 }, full: { chest: 12, quadriceps: 12, lats: 12 }, at: '2026-11-23T08:00:00.000Z', perTraining: { start: 6 } };
  const model: StrengthSettings = { forgePlan: { blk: { ramp } } };
  // Every training done, but with fewer sets than the build-up asked. Only skipping trainings is no reason to fix it,
  // because then you already did per training what it said.
  const SHORT = logsWith({ '2026-11-23': [4, 4, 4], '2026-11-30': [4, 4, 4], '2026-12-07': [4, 4, 4] });

  it('not when per training you did what was there and only skipped trainings', () => {
    expect(propose(model, LOW)).toBeUndefined();
  });

  it('proposes after three weeks below 70 percent of the ramp goal, only weeks of the ramp', () => {
    const p = propose(model, SHORT)!;
    expect(p.kind).toBe('vast');
    expect(p.doneSets).toBe(4);
    expect(p.ramp).toBeUndefined();
    expect(rampProposalText(p).lines.join(' ')).toContain('Vastzetten op 4? Het blok groeit dan niet verder tot je Opbouw hervatten tikt.');
  });

  it('Akkoord: every training at most the pinned number, the goal per muscle does not grow; Opbouw hervatten puts it back', () => {
    const p = propose(model, SHORT)!;
    const fixed = rampProposalAccepted(model, p, NOW);
    const now = rampOn({ program: undefined, model: fixed, strategyId: 'blk', logs: SHORT, date: TODAY, templateId: 'tpl_upper_a' })!;
    expect(now.cap).toBe(4);
    expect(now.week).toBe(4);
    // Weeks later, also when you did more: the target stands still.
    const more = [...SHORT, ...logsWith({ '2026-12-14': [20, 20, 20] })];
    const later = rampOn({ program: undefined, model: fixed, strategyId: 'blk', logs: more, date: '2026-12-23', templateId: 'tpl_upper_a' })!;
    expect(later.targets).toEqual(now.targets);
    expect(later.cap).toBe(4);
    expect(later.week).toBe(5);
    expect(rampStatus(fixed, 'blk', SHORT, TODAY, undefined)?.button).toBe('Opbouw hervatten');
    const resumed = rampRowUndone(fixed, 'blk', 'vast', '2026-12-24T08:00:00.000Z');
    expect(activeRampRow(resumed.forgePlan?.blk, 'vast')).toBeUndefined();
    const again = rampOn({ program: undefined, model: resumed, strategyId: 'blk', logs: more, date: '2026-12-23', templateId: 'tpl_upper_a' })!;
    expect(again.cap).not.toBe(4);
  });

  it('never at once: with a running pin no new proposal', () => {
    const p = propose(model, SHORT)!;
    // An Akkoord from long ago and a fixing after it, older than four weeks: only the fixing stops the proposal.
    const early: StrengthSettings = { forgePlan: { blk: { ramp: { ...ramp, at: '2026-10-01T08:00:00.000Z' } } } };
    const fixed = rampProposalAccepted(early, p, '2026-10-02T08:00:00.000Z');
    expect(propose(rampRowUndone(fixed, 'blk', 'vast', '2026-10-03T08:00:00.000Z'), SHORT)?.kind).toBe('vast');
    expect(propose(fixed, SHORT)).toBeUndefined();
  });
});

describe('strengthDoneWeeks: the shared count', () => {
  it('counts per week the planned trainings of the block and what you did', () => {
    const weeks = strengthDoneWeeks({ planned, logs: LOW, templateIds: new Set(IDS), leftOut: () => false, plannedSetsOf: () => 20, from: '2026-11-02', before: TODAY });
    expect(weeks.map((w) => w.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeks[0].plannedSets).toBe(60);
    expect(weeks[0].doneSets).toBe(8);
    expect(weeks[0].sessions.filter((s) => s.logged)).toHaveLength(1);
  });
});

describe('storage: only added, from storage and never from the draft', () => {
  const row = { kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 8 } as const;

  it('an old back-up reads in unchanged; a broken row drops out', () => {
    const old = { blk: { rampFull: ['2026-12-07'] } };
    expect(cleanForgePlan(old)).toEqual(old);
    const withRows = { blk: { rampRows: [row, { kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 0 }, { kind: 'raar', weekStart: '2026-12-14', at: NOW }], rampAsked: '2026-12-01' } };
    expect(cleanForgePlan(withRows)).toEqual({ blk: { rampRows: [row], rampAsked: '2026-12-01' } });
  });

  it('Akkoord on a new block takes the rows from storage, not from the draft', () => {
    const fresh = { blk: { rampRows: [row] } };
    const merged = mergeForgePlan(fresh, { blk: {} }, { blk: { rampRows: [], focus: { muscles: [], from: TODAY } } }) as Record<string, Record<string, unknown>>;
    expect(merged.blk.rampRows).toEqual([row]);
  });

  it('merging blocks keeps the rows of the block that stays', () => {
    const model: StrengthSettings = { forgePlan: { nieuw: { rampRows: [] }, blk: { rampRows: [row] } } };
    expect(moveForgePlanEntry(model, 'nieuw', 'blk')?.forgePlan?.blk.rampRows).toEqual([row]);
  });

  it('rampProposal without enough weeks: nothing', () => {
    expect(rampProposal({ program: undefined, model: {}, blockId: 'blk', blockStart: '2026-11-02', weeks: [], logs: [], volume: [], full: {} as never, today: TODAY, now: NOW })).toBeUndefined();
  });
});

describe('a row applies only within the Akkoord in which it arose', () => {
  const draft = { days: 3, minutes: 60, aim: 'hypertrofie', levels: { rug: 'normaal' }, layout: 'auto' } as unknown as Parameters<typeof draftStrengthModel>[1];
  const later = '2026-12-20T09:00:00.000Z';

  it('Meteen vol after an accepted Opbouw starten: no more ramp, the row stays', () => {
    const started = rampProposalAccepted({}, propose({}, LOW)!, NOW);
    expect(rampOn({ program: undefined, model: started, strategyId: 'blk', logs: LOW, date: TODAY })).toBeDefined();
    const full = draftStrengthModel(started, draft, 'blk', '2026-12-20', null, undefined, later);
    expect(rampOn({ program: undefined, model: full, strategyId: 'blk', logs: LOW, date: '2026-12-21' })).toBeUndefined();
    expect(full.forgePlan?.blk.rampRows).toHaveLength(1);
    expect(rampStatus(full, 'blk', LOW, '2026-12-21', undefined)).toBeUndefined();
  });

  it('a new ramp on Akkoord while an old pin was running: the new ramp applies', () => {
    const old: RampEntry = { from: '2026-11-23', start: { chest: 2 }, full: { chest: 12 }, at: '2026-11-23T08:00:00.000Z' };
    const fixed: StrengthSettings = { forgePlan: { blk: { ramp: old, rampRows: [{ kind: 'vast', weekStart: '2026-12-14', at: NOW, sets: 4 }] } } };
    expect(rampOn({ program: undefined, model: fixed, strategyId: 'blk', logs: [], date: TODAY, templateId: 'tpl_upper_a' })?.cap).toBe(4);
    const fresh: RampEntry = { from: '2026-12-21', start: { chest: 4 }, full: { chest: 12 }, at: later, perTraining: { start: 10 } };
    const next = draftStrengthModel(fixed, draft, 'blk', '2026-12-20', fresh, undefined, later);
    const week = rampOn({ program: undefined, model: next, strategyId: 'blk', logs: [], date: '2026-12-21', templateId: 'tpl_upper_a' })!;
    expect(week.week).toBe(1);
    expect(week.cap).toBe(12);
    expect(activeRampRow(next.forgePlan?.blk, 'vast')).toBeUndefined();
    expect(next.forgePlan?.blk.rampRows).toHaveLength(1);
  });

  it('merging with a new Akkoord without a ramp: the old row of the block that stays steers nothing', () => {
    const started = rampProposalAccepted({}, propose({}, LOW)!, NOW);
    const model: StrengthSettings = { forgePlan: { ...started.forgePlan, nieuw: { acceptedAt: later } } };
    const moved = moveForgePlanEntry(model, 'nieuw', 'blk')!;
    expect(moved.forgePlan?.blk.rampRows).toHaveLength(1);
    expect(rampOn({ program: undefined, model: moved, strategyId: 'blk', logs: LOW, date: '2026-12-21' })).toBeUndefined();
  });

  it('acceptedAt reads in and out of a back-up', () => {
    expect(cleanForgePlan({ blk: { acceptedAt: later } })).toEqual({ blk: { acceptedAt: later } });
    expect(cleanForgePlan({ blk: { acceptedAt: 'gisteren' } })).toEqual({ blk: {} });
  });
});
