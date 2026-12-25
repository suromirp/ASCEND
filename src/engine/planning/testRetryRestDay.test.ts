import { describe, it, expect, afterEach } from 'vitest';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { applyPlanChangeItems } from './proposalEngine';
import { planPass, patternDays } from './planPass';
import { setFreshnessContext } from './scheduler';
import { addDays } from '../../utils/dates';
import { previewProposal } from './proposalPreview';
import { weekConcerns } from '../week/weekConcerns';
import { weekNotice } from '../week/weekFixProposal';
import type { PlannedSession, SessionLog } from '../../models/training';

const { templates } = buildDefaultProgramData();
const lockProposal = { by: 'proposal' as const, at: '2026-11-04T08:00:00Z' };
const lockUser = { by: 'user' as const, at: '2026-10-27T08:00:00Z' };

// Made-up test of a Tuesday with 124 seconds of standing still in 4 stops.
const testLog = (): SessionLog => ({
  id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: '2026-11-03', completedAt: '2026-11-03T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual',
  cardioData: { durationMinutes: 38, distanceKm: 6.1, source: 'manual' },
  bestEffort: { km: 5, minutes: 27.25, wholeKm: 6.1, wholeMinutes: 38, accepted: true, v: 2, stops: 4, stoppedSec: 124 },
} as SessionLog);
const planned = (id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 });
const inputs = (plannedSessions: PlannedSession[], over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [testLog()], plannedSessions, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-04', ...over,
});
const retryOf = (sessions: PlannedSession[], over: Partial<AdviceInputs> = {}) => computeAdvice(inputs(sessions, over)).find((a) => a.ruleId === 'TEST-RETRY');

// Made-up week: the rest day on Monday is the recovery walk, and the rest of the week is full.
const exampleWeek = (over: Record<string, Partial<PlannedSession>> = {}): PlannedSession[] => [
  planned('upA', 'tpl_upper_a', '2026-11-04', '2026-11-02'),
  planned('legs', 'tpl_lower_a', '2026-11-05', '2026-11-02'),
  planned('upB', 'tpl_upper_b', '2026-11-06', '2026-11-02'),
  planned('hills', 'tpl_hill_intervals', '2026-11-07', '2026-11-02'),
  planned('long', 'tpl_long_run', '2026-11-08', '2026-11-02'),
  planned('walk', 'tpl_herstel', '2026-11-09', '2026-11-09'),
  planned('upA2', 'tpl_upper_a', '2026-11-10', '2026-11-09'),
  planned('legs2', 'tpl_lower_a', '2026-11-11', '2026-11-09'),
  planned('easy', 'tpl_easy_run', '2026-11-12', '2026-11-09'),
  planned('upB2', 'tpl_upper_b', '2026-11-13', '2026-11-09'),
  planned('sprints', 'tpl_hills_descent', '2026-11-14', '2026-11-09'),
  planned('long2', 'tpl_long_run', '2026-11-15', '2026-11-09'),
].map((s) => ({ ...s, ...(over[s.id] ?? {}) }));

// The same week, but the week after has no long run of its own. Then the long run still moves instead of dropping.
const noOwnLong = (over: Record<string, Partial<PlannedSession>> = {}): PlannedSession[] => exampleWeek()
  .map((s) => (s.id === 'long2' ? { ...s, id: 'easy2', templateId: 'tpl_easy_run' } : s))
  .map((s) => ({ ...s, ...(over[s.id] ?? {}) }));

const trainedDays = (list: PlannedSession[], monday: string) => {
  const typeOf = (s: PlannedSession) => templates.find((t) => t.id === s.templateId)?.type;
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return new Set(list.filter((s) => s.status !== 'skipped' && typeOf(s) !== 'recovery' && week.includes(s.scheduledDate)).map((s) => s.scheduledDate)).size;
};

afterEach(() => setFreshnessContext(undefined));

describe('TEST-RETRY takes the rest day of a week only when that week gets another one', () => {
  it('drops the long endurance run when the week after already has its own long endurance run', () => {
    const a = retryOf(exampleWeek())!;
    expect(a).toBeDefined();
    const ch = a.proposal!.changes;
    expect(ch.find((c) => c.plannedSessionId === 'long')).toMatchObject({ action: 'remove' });
    expect(ch.find((c) => c.plannedSessionId === 'long2')).toBeUndefined();
    expect(ch.find((c) => c.plannedSessionId === 'walk')).toBeUndefined();
    expect(a.effect).toContain('Lange duurloop van zo 8 november vervalt. Je houdt de lange duurloop van zo 15 november in die week.');
  });

  it('drops the easy endurance run when the long endurance run has to go on the rest day', () => {
    const a = retryOf(noOwnLong())!;
    expect(a).toBeDefined();
    const ch = a.proposal!.changes;
    expect(ch.find((c) => c.plannedSessionId === 'long')).toMatchObject({ action: 'move', toDate: '2026-11-09' });
    expect(ch.find((c) => c.plannedSessionId === 'easy')?.action).toBe('remove');
    expect(a.effect).toContain('Rustige duurloop van do 12 november vervalt: dat wordt je rustdag.');
    expect(a.effect).not.toMatch(/[–—]/);
  });

  for (const [name, setContext] of [
    ['zonder frisheidscontext', () => setFreshnessContext(undefined)],
    ['met frisheidscontext zoals de app', () => setFreshnessContext({ today: '2026-11-04', bodyKg: 75, minutesOf: (_s, t) => t.durationVariants.full })],
  ] as const) {
    it(`simulation ${name}: after Akkoord a rest day, no REST-DAY finding and no fix`, () => {
      setContext();
      const a = retryOf(exampleWeek())!;
      const applied = applyPlanChangeItems(a.proposal!.changes, exampleWeek(), undefined, lockProposal).sessions;
      expect(trainedDays(applied, '2026-11-09')).toBeLessThanOrEqual(6);
      const pass = planPass(applied, { today: '2026-11-04', logs: [testLog()], templates, program: null, blocks: [], restDay: 1, newId: () => 'new' });
      expect(pass.repairs).toEqual([]);
      const key = (list: PlannedSession[]) => list.map((s) => `${s.id}:${s.scheduledDate}:${s.status}`).sort();
      expect(key(pass.sessions)).toEqual(key(applied));
      expect(trainedDays(pass.sessions, '2026-11-09')).toBeLessThanOrEqual(6);
      // Week reports nothing: the week has a rest day, even though the long run stands on the one that is set.
      const check = { sessions: applied, logs: [testLog()], templates, today: '2026-11-04', restDay: 1 };
      expect(weekConcerns(check, '2026-11-09')).toEqual([]);
      const notice = weekNotice(check, '2026-11-09', true);
      expect(notice.concerns).toEqual([]);
      expect(notice.fixes).toEqual({});
    });
  }

  it('drops the long endurance run this time when there is no light training to cut', () => {
    // Everything in the week after is yours or heavy, so nothing light can give the rest day back.
    const a = retryOf(noOwnLong({ easy: { lock: lockUser }, upB2: { lock: lockUser }, upA2: { lock: lockUser }, easy2: { lock: lockUser } }))!;
    expect(a).toBeDefined();
    const ch = a.proposal!.changes;
    expect(ch.find((c) => c.plannedSessionId === 'long')?.action).toBe('remove');
    expect(ch.find((c) => c.plannedSessionId === 'walk')).toBeUndefined();
    expect(a.effect).toContain('Lange duurloop van zo 8 november vervalt deze keer: zo houd je die week een rustdag.');
  });

  it('simply lets the long endurance run move when the week keeps another rest day', () => {
    const sessions = noOwnLong().filter((s) => s.id !== 'easy' && s.id !== 'easy2');
    const a = retryOf(sessions)!;
    expect(a.proposal!.changes.find((c) => c.plannedSessionId === 'long')).toMatchObject({ action: 'move' });
    expect(a.proposal!.changes.some((c) => c.action === 'remove' && c.plannedSessionId !== 'legs' && c.plannedSessionId !== 'walk')).toBe(false);
  });
});

describe('proposal, preview and outcome are the same', () => {
  for (const restDay of [1, 4] as const) {
    it(`rest day ${restDay}: the easy endurance run is skipped after Akkoord and the week has a rest day`, () => {
      const a = retryOf(noOwnLong(), { restDay } as Partial<AdviceInputs>)!;
      expect(a).toBeDefined();
      const sessions = noOwnLong();
      const pass = (list: PlannedSession[]) => planPass(list, { today: '2026-11-04', logs: [testLog()], templates, program: null, blocks: [], restDay, goalDay: '2027-08-01', until: '2027-01-07', slotDays: patternDays(templates, {} as never, restDay), newId: () => 'new' }).sessions;
      const preview = previewProposal(a.proposal!.changes, sessions, templates, pass);
      const applied = pass(applyPlanChangeItems(a.proposal!.changes, sessions, undefined, lockProposal).sessions);
      const easy = applied.find((s) => s.id === 'easy')!;
      const lead = a.proposal!.changes.find((c) => c.plannedSessionId === 'easy');
      expect(lead?.action).toBe('remove');
      expect(easy.status).toBe('skipped');
      expect(preview.moves.some((m) => m.name === 'Rustige duurloop' && m.action === 'remove')).toBe(true);
      expect(trainedDays(applied, '2026-11-09')).toBeLessThanOrEqual(6);
    });
  }
});
