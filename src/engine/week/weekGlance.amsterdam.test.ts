(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mondayOfWeek, todayISO } from '../../utils/dates';
import { buildWeekReview } from './weekReview';
import { elsewhereNotes, hasWeekTally, onlyElsewhereText, weekCardCount, weekCardLine, weekCountLine } from './weekGlance';
import { weekNoticeText } from '../core/deviceNotices';
import { weekSoFarRow } from './weekList';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog } from '../../models/training';
import { plannedByIdOf } from '../history/logDay';

const { templates } = buildDefaultProgramData();
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }] };
const sun = (id: string): PlannedSession => ({ id, templateId: 'tpl_long_run', scheduledDate: '2026-10-11', weekStartDate: '2026-10-05', status: 'planned', order: 0 });

describe('the week boundary around 00:00 Europe/Amsterdam', () => {
  afterEach(() => vi.useRealTimers());

  it('Sunday 23:59 is still the same week and the long run of today is not left undone', () => {
    vi.useFakeTimers();
    // 23:59 in Amsterdam, in summer time.
    vi.setSystemTime(new Date('2026-10-11T21:59:00Z'));
    const today = todayISO();
    expect(today).toBe('2026-10-11');
    expect(mondayOfWeek(today)).toBe('2026-10-05');
    const r = buildWeekReview({ weekStart: mondayOfWeek(today), plannedSessions: [sun('s')], logs: [], templates, program, planChangeLog: [], asOf: today })!;
    expect(r.running).toBe(true);
    expect(r.missed).toEqual([]);
    expect(weekCountLine(r)).toBe('0 gedaan');
  });

  it('Monday 00:00 is a new week; the previous one is past and what was open was left undone', () => {
    vi.useFakeTimers();
    // Monday 00:00 in Amsterdam.
    vi.setSystemTime(new Date('2026-10-11T22:00:00Z'));
    const today = todayISO();
    expect(today).toBe('2026-10-12');
    expect(mondayOfWeek(today)).toBe('2026-10-12');
    const r = buildWeekReview({ weekStart: '2026-10-05', plannedSessions: [sun('s')], logs: [], templates, program, planChangeLog: [], asOf: today })!;
    expect(r.running).toBe(false);
    expect(r.missed).toHaveLength(1);
    expect(weekCountLine(r)).toBe('Geen trainingen deze week. Volgende week volgt het plan.');
  });
});

describe('Forge and the week review calculate the proposal with the same week', () => {
  afterEach(() => vi.useRealTimers());

  it('Sunday 23:59 and Monday 00:00: one week for both, and the review of this and the previous week shows it', async () => {
    const { muscleProposalWeek, reviewShowsMuscleProposal } = await import('../forge/muscles/mountainMuscles');
    vi.useFakeTimers();
    // Sunday 23:59 in Amsterdam.
    vi.setSystemTime(new Date('2026-10-11T21:59:00Z'));
    let today = todayISO();
    expect(muscleProposalWeek(today)).toBe('2026-09-28');
    expect(reviewShowsMuscleProposal(mondayOfWeek(today), today)).toBe(true);
    expect(reviewShowsMuscleProposal('2026-09-28', today)).toBe(true);
    expect(reviewShowsMuscleProposal('2026-09-21', today)).toBe(false);
    // Monday 00:00 in Amsterdam.
    vi.setSystemTime(new Date('2026-10-11T22:00:00Z'));
    today = todayISO();
    expect(muscleProposalWeek(today)).toBe('2026-10-05');
    expect(reviewShowsMuscleProposal('2026-10-12', today)).toBe(true);
    expect(reviewShowsMuscleProposal('2026-10-05', today)).toBe(true);
    expect(reviewShowsMuscleProposal('2026-09-28', today)).toBe(false);
  });
});

// A training counts on the day of doing. The boundary is Monday 00:00 in Amsterdam, by the day of the log (`logDay`),
// which is the same day as that of the minutes.
describe('done in another week, around 00:00 Europe/Amsterdam', () => {
  const mon = (id: string): PlannedSession => ({ id, templateId: 'tpl_long_run', scheduledDate: '2026-10-12', weekStartDate: '2026-10-12', status: 'planned', order: 0 });
  const logOf = (s: PlannedSession, completedAt: string, source: SessionLog['source'], completedDate?: string): SessionLog => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(completedAt));
    const day = completedDate ?? todayISO();
    vi.useRealTimers();
    return { id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: 'hiking', completedDate: day, completedAt, variant: 'full', durationMinutes: 90, source };
  };
  const review = (weekStart: string, plan: PlannedSession[], logs: SessionLog[]) =>
    buildWeekReview({ weekStart, plannedById: plannedByIdOf(plan), plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: '2026-10-20' })!;

  it('case 3: planned Sunday, logged Monday 00:30 Amsterdam: counts in the week after, the planned week says so', () => {
    const plan = [sun('s'), mon('m')];
    const logs = [logOf(plan[0], '2026-10-11T22:30:00Z', 'manual')];
    expect(logs[0].completedDate).toBe('2026-10-12');
    const planned = review('2026-10-05', plan, logs);
    expect(planned).toMatchObject({ done: 0, planned: 0, minutes: 0 });
    expect(weekCountLine(planned)).toBe('1 gedaan in de week erna');
    const next = review('2026-10-12', plan, logs);
    expect(next).toMatchObject({ done: 1, planned: 2, minutes: 90 });
    expect(weekCountLine(next)).toBe('1 van 2 gedaan, 1 uit de week ervoor · 1:30 uur');
  });

  it('the day itself: logged Sunday 23:59 Amsterdam for Sunday stays in the same week, without a remark', () => {
    const plan = [sun('s')];
    const logs = [logOf(plan[0], '2026-10-11T21:59:00Z', 'manual')];
    expect(weekCountLine(review('2026-10-05', plan, logs))).toBe('1 van 1 gedaan · 1:30 uur');
  });

  it('MacroFactor across midnight: started Sunday 23:30 for the training of Monday counts on Monday, no other week', () => {
    const plan = [mon('m')];
    const logs = [logOf(plan[0], '2026-10-11T21:30:00Z', 'macrofactor')];
    expect(logs[0].completedDate).toBe('2026-10-11');
    const r = review('2026-10-12', plan, logs);
    expect(r).toMatchObject({ done: 1, planned: 1, minutes: 90 });
    expect(r.doneElsewhere).toBeUndefined();
    expect(weekCountLine(r)).toBe('1 van 1 gedaan · 1:30 uur');
    expect(review('2026-10-05', plan, logs)).toMatchObject({ done: 0, minutes: 0 });
  });

  it('case 1: Forge open across the week boundary; the last set Sunday 23:50, Afronden on Monday: counts on Sunday', async () => {
    const { finishDayDefault } = await import('../forge/session/forgeSession');
    const { toISODate } = await import('../../utils/dates');
    const plan = [mon('m')];
    // Sunday 23:50 in Amsterdam.
    const lastTickAt = new Date('2026-10-11T21:50:00Z').getTime();
    const dayOf = (ms: number) => toISODate(new Date(ms));
    const doneOn = finishDayDefault({ today: '2026-10-12', plannedSessionId: 'm', scheduledDate: '2026-10-12', lastTickAt, dayOf });
    expect(doneOn).toBe('2026-10-11');
    const logs = [logOf(plan[0], '2026-10-11T21:50:00Z', 'manual', doneOn)];
    expect(review('2026-10-05', plan, logs)).toMatchObject({ done: 1, planned: 1, minutes: 90, fromElsewhere: { count: 1, when: 'later' } });
    expect(review('2026-10-12', plan, logs)).toMatchObject({ done: 0, planned: 0, minutes: 0, doneElsewhere: { count: 1, when: 'earlier' } });
    // A set at 00:10 on Monday belongs to Monday, so it is the planned week.
    const late = finishDayDefault({ today: '2026-10-12', plannedSessionId: 'm', scheduledDate: '2026-10-12', lastTickAt: new Date('2026-10-11T22:10:00Z').getTime(), dayOf });
    expect(late).toBe('2026-10-12');
  });

  it('winter time: Sunday 25 October back at 02:00; Sunday 23:59 is still that week, Monday 00:30 the week after', () => {
    const autumn: PlannedSession = { id: 'w', templateId: 'tpl_long_run', scheduledDate: '2026-10-25', weekStartDate: '2026-10-19', status: 'planned', order: 0 };
    const after = (weekStart: string, logs: SessionLog[]) =>
      buildWeekReview({ weekStart, plannedById: plannedByIdOf([autumn]), plannedSessions: [autumn], logs, templates, program: { ...program, phases: [{ ...program.phases[0], weekCount: 8 }] }, planChangeLog: [], asOf: '2026-11-02' })!;
    // 23:59 in winter time (UTC+1).
    const sameDay = [logOf(autumn, '2026-10-25T22:59:00Z', 'manual')];
    expect(sameDay[0].completedDate).toBe('2026-10-25');
    expect(weekCountLine(after('2026-10-19', sameDay))).toBe('1 van 1 gedaan · 1:30 uur');
    // Monday 00:30 in winter time.
    const nextDay = [logOf(autumn, '2026-10-25T23:30:00Z', 'manual')];
    expect(nextDay[0].completedDate).toBe('2026-10-26');
    expect(weekCountLine(after('2026-10-19', nextDay))).toBe('1 gedaan in de week erna');
    expect(after('2026-10-26', nextDay)).toMatchObject({ done: 1, planned: 1, fromElsewhere: { count: 1, when: 'earlier' } });
  });
});

describe('the same words on the card, the row Je week and the notice', () => {
  const at = (id: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId: 'tpl_long_run', scheduledDate, weekStartDate, status: 'planned', order: 0 });
  const log = (s: PlannedSession, day: string): SessionLog => ({ id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: 'hiking', completedDate: day, completedAt: `${day}T10:00:00Z`, variant: 'full', durationMinutes: 45, source: 'manual' });
  const review = (weekStart: string, plan: PlannedSession[], logs: SessionLog[]) =>
    buildWeekReview({ weekStart, plannedById: plannedByIdOf(plan), plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: '2026-10-25' })!;

  // Four trainings in the week: two done, one done in the week before, and one of the next week done here.
  const plan = [
    at('a', '2026-10-12', '2026-10-12'), at('b', '2026-10-14', '2026-10-12'), at('c', '2026-10-16', '2026-10-12'), at('d', '2026-10-18', '2026-10-12'),
    at('e', '2026-10-20', '2026-10-19'),
  ];
  const logs = [log(plan[0], '2026-10-12'), log(plan[1], '2026-10-14'), log(plan[2], '2026-10-09'), log(plan[4], '2026-10-17')];

  it('the card Weekterugblik says both sides, just like the review', () => {
    const r = review('2026-10-12', plan, logs);
    expect(r).toMatchObject({ done: 3, planned: 4, plannedWeek: { done: 3, planned: 4 } });
    expect(weekCardCount(r)).toBe('3 van 4 trainingen, 1 in de week ervoor, 1 uit de week erna');
    expect(weekCountLine(r)).toBe('3 van 4 gedaan, 1 in de week ervoor, 1 uit de week erna · 2:15 uur');
    expect(weekCardLine(r)).toBe('3 van 4 trainingen, 1 in de week ervoor, 1 uit de week erna · 2 uur 15 min');
    expect(weekNoticeText(r)!.body).toBe('3 van 4 trainingen gedaan, 1 in de week ervoor, 1 uit de week erna, 2 uur 15 min.');
  });

  it('a week whose only training was done elsewhere does not disappear', () => {
    const only = [at('z', '2026-10-18', '2026-10-12')];
    const r = review('2026-10-12', only, [log(only[0], '2026-10-19')]);
    expect(r).toMatchObject({ done: 0, planned: 0, plannedWeek: { done: 1, planned: 1 } });
    expect(hasWeekTally(r)).toBe(true);
    expect(weekCardCount(r)).toBe('1 gedaan in de week erna');
    // No minutes, so no "· 0 min" after it.
    expect(weekCardLine({ ...r, minutes: 0 })).toBe('1 gedaan in de week erna');
    expect(weekCountLine(r)).toBe('1 gedaan in de week erna');
    expect(weekSoFarRow({ current: false, done: 0, total: 0, doneMinutes: 0, ...elsewhereNotes(r), only: onlyElsewhereText(r) }).sub).toBe('1 gedaan in de week erna');
    expect(weekNoticeText(r)!.body).toBe('1 gedaan in de week erna.');
    expect(hasWeekTally(review('2026-10-12', [], []))).toBe(false);
  });

  it('the course over the last weeks reads the planned week: done and the key training over the same trainings', async () => {
    const { recentAdherence } = await import('../route/onCourse');
    const a = recentAdherence({ today: '2026-10-26', program, plannedSessions: plan, logs, templates, planChangeLog: [], illnessEpisodes: [] });
    const week = a.reviews.find((r) => r.weekStart === '2026-10-12')!;
    expect(week).toMatchObject({ done: 3, planned: 4 });
    // Over the weeks together, every planned training counts once, in its own week.
    expect({ done: a.done, planned: a.planned }).toEqual({ done: 4, planned: 5 });
    // The first week had nothing planned, because c counts there only by the day of doing, so it is no week in the
    // trend. The last week is one: e was planned there and is done, although that was in the week before.
    expect(a.reviews.map((r) => r.weekStart).sort()).toEqual(['2026-10-12', '2026-10-19']);
    expect(a.reviews.find((r) => r.weekStart === '2026-10-19')!.plannedWeek).toEqual({ done: 1, planned: 1 });
  });
});
