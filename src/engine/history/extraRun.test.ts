import { describe, it, expect } from 'vitest';
import { proposeExtraSession, extraRunEarned, chooseExtraSession, rankFocusGaps, type ExtraAdviceInputs, type FocusGap } from './extraRun';
import type { GoalOverview } from '../goals/goalOverview';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import { openDaysWith, withOpenDays } from '../week/openDays';

const { templates } = buildDefaultProgramData();
const START = '2026-09-28';
// Basis lasts 4 weeks, so Opbouw starts on Monday the 26th.
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };

const DAYS: [string, number][] = [
  ['tpl_herstel', 0], ['tpl_upper_a', 1], ['tpl_lower_a', 2], ['tpl_easy_run', 3], ['tpl_upper_b', 4], ['tpl_hill_intervals', 5], ['tpl_long_run', 6],
];

function weeks(from: string, count: number): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (let w = 0; w < count; w++) {
    const monday = addDays(from, w * 7);
    for (const [templateId, d] of DAYS) out.push({ id: `${monday}-${templateId}`, templateId, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned', order: d });
  }
  return out;
}

function logsFor(sessions: PlannedSession[], before: string, extra: (s: PlannedSession) => Partial<SessionLog> = () => ({})): SessionLog[] {
  return sessions
    .filter((s) => s.scheduledDate < before && s.templateId !== 'tpl_herstel')
    .map((s) => ({ id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templates.find((t) => t.id === s.templateId)!.type, completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra(s) }));
}

const planned = weeks(START, 10);
function inputs(today: string, over: Partial<ExtraAdviceInputs> = {}): ExtraAdviceInputs {
  return { today, program, plannedSessions: planned, logs: logsFor(planned, today), templates, planChangeLog: [], restDay: 1, gaps: [], respondedIds: new Set(), ...over };
}
const dates = (today: string, over: Partial<ExtraAdviceInputs> = {}) => proposeExtraSession(inputs(today, over))?.date;

describe('the extra training in Opbouw: when', () => {
  it('is proposed for this week when the weeks before went well, on the Tuesday', () => {
    // The second week of Opbouw.
    const p = proposeExtraSession(inputs('2026-11-02'))!;
    expect(p.date).toBe('2026-11-03');
    expect(p.id).toBe('extra:2026-11-02');
    expect(p.choice.templateId).toBe('tpl_strides_run');
  });

  it('a hard extra does not come on a calm day after illness', () => {
    // Fever on Sunday, better on Monday: nothing hard before Thursday.
    const calm = openDaysWith(undefined, [{ id: 'i', kind: 'below_neck', startDate: '2026-11-01', endDate: '2026-11-02' }], '2026-11-02');
    const gaps: FocusGap[] = [{ dimension: 'sustainable_output', goalName: '10 km', score: 1 }];
    expect(proposeExtraSession(inputs('2026-11-02', { gaps }))?.choice.templateId).toBe('tpl_fartlek');
    expect(dates('2026-11-02', { gaps })).toBe('2026-11-03');
    expect(withOpenDays(calm, () => dates('2026-11-02', { gaps }))).not.toBe('2026-11-03');
  });

  it('in the evening not on today any more', () => {
    expect(dates('2026-11-03')).toBe('2026-11-03');
    expect(dates('2026-11-03', { placeFrom: '2026-11-04' })).not.toBe('2026-11-03');
  });

  it('a "liever niet" holds for that week; then next week is proposed', () => {
    expect(dates('2026-11-02', { respondedIds: new Set(['extra:2026-11-02']) })).toBe('2026-11-10');
  });

  it('not in the basis, and not in the rest week of a wave', () => {
    // Week 3 of Basis; next week is still Basis.
    expect(dates('2026-10-12')).toBeUndefined();
    // Week 4 of Basis, but next week is the first of Opbouw.
    expect(dates('2026-10-19')).toBe('2026-10-27');
    // The fourth week of the wave is a rest week; next week a new wave starts.
    expect(dates('2026-11-16')).toBe('2026-11-24');
  });

  it('never twice in a week, also when it was skipped', () => {
    const withExtra = [...planned, { id: 'x', templateId: 'tpl_fartlek', scheduledDate: '2026-11-03', weekStartDate: '2026-11-02', status: 'skipped' as const, order: 9 }];
    expect(dates('2026-11-02', { plannedSessions: withExtra })).toBe('2026-11-10');
  });

  it('a quiet Saturday run of the race block is not the extra one: the fourth run can still be proposed', () => {
    const quiet = { id: 'q', templateId: 'tpl_strides_run', scheduledDate: '2026-11-07', weekStartDate: '2026-11-02', status: 'planned' as const, order: 9, blockQuiet: true as const };
    expect(dates('2026-11-02', { plannedSessions: [...planned, quiet] })).toBe('2026-11-03');
    // The same session without the marker is an extra run you already have.
    expect(dates('2026-11-02', { plannedSessions: [...planned, { ...quiet, blockQuiet: undefined }] })).toBe('2026-11-10');
  });

  it('stays out after pain, on Rustig, when ill, or when trainings fell away', () => {
    const today = '2026-11-02';
    const pain = logsFor(planned, today, (s) => (s.scheduledDate === '2026-10-25' ? { painAreas: ['Knie'] } : {}));
    expect(dates(today, { logs: pain })).toBeUndefined();
    expect(dates(today, { ambition: 'rustig' })).toBeUndefined();
    expect(dates(today, { illnessEpisodes: [{ id: 'i', kind: 'above_neck', startDate: '2026-11-01' }] })).toBeUndefined();
    const half = logsFor(planned, today).filter((_, i) => i % 2 === 0);
    const verdict = extraRunEarned(inputs(today, { logs: half }), today);
    expect(verdict.earned).toBe(false);
    expect(verdict.reason).toContain('Bij 80%');
  });

  it('not in a race week, and not on or after the main goal', () => {
    expect(dates('2026-11-02', { races: [{ blockStart: '2026-09-12', raceDate: '2026-11-07' }] })).toBe('2026-11-10');
    expect(dates('2026-11-02', { anchor: '2026-11-03' })).toBeUndefined();
  });

  // On the Monday of the race week the proposal looks at the week after it, while the race is still to come.
  it('before the race the week after it is proposed in the future tense, after the race as done', () => {
    const races = [{ blockStart: '2026-09-12', raceDate: '2026-11-07' }];
    const before = proposeExtraSession(inputs('2026-11-02', { races }))!;
    expect(before.date).toBe('2026-11-10');
    expect(before.choice.templateId).toBe('tpl_recovery_run');
    expect(before.choice.reason).toContain('Je wedstrijd is dan net achter de rug.');
    expect(before.choice.reason).not.toContain('Je wedstrijd is net achter de rug.');
    // On race day itself it has not been run yet.
    expect(proposeExtraSession(inputs('2026-11-07', { races }))!.choice.reason).toContain('is dan net achter de rug');
    // Race day after the race is logged: it has been run.
    const raceLog = { id: 'l-race', templateId: 'tpl_race', type: templates.find((t) => t.id === 'tpl_race')!.type, completedDate: '2026-11-07', completedAt: '2026-11-07T10:00:00Z', variant: 'full', durationMinutes: 50, source: 'manual' } as SessionLog;
    const logged = proposeExtraSession(inputs('2026-11-07', { races, logs: [...logsFor(planned, '2026-11-07'), raceLog] }))!;
    expect(logged.choice.reason).toMatch(/^Je wedstrijd is net achter de rug\./);
    const after = proposeExtraSession(inputs('2026-11-09', { races }))!;
    expect(after.choice.reason).toMatch(/^Je wedstrijd is net achter de rug\./);
  });

  it('a race on Sunday: no recovery run on the Tuesday before it', () => {
    // The extra run of the week before falls on a Tuesday, well before the race on Sunday.
    const next = proposeExtraSession(inputs('2026-11-02', { races: [{ blockStart: '2026-09-12', raceDate: '2026-11-15' }] }));
    expect(next?.date).toBe('2026-11-03');
    expect(next!.choice.templateId).not.toBe('tpl_recovery_run');
    expect(next!.choice.reason).not.toContain('achter de rug');
    // The Tuesday before the race lies in the race week, so there is no extra run there.
    const same = proposeExtraSession(inputs('2026-11-02', { races: [{ blockStart: '2026-09-12', raceDate: '2026-11-08' }] }));
    expect(same?.date).toBe('2026-11-10');
  });
});

describe('the extra training: which one contributes most', () => {
  const gap = (dimension: FocusGap['dimension'], goalName = 'GR5'): FocusGap => ({ dimension, goalName, score: 1 });
  const base = { phaseId: 'phase_2', wave: 1, inRaceBlock: false, afterRace: false };

  it('ranks gaps by how far off, how critical and how much the goal weighs now', () => {
    const overview = (name: string, pct: number, gaps: [string, string, string][]) => ({
      goal: { name }, focus: { normalizedPct: pct },
      gaps: gaps.map(([dimension, status, criticality]) => ({ key: { dimension }, status, criticality })),
    }) as unknown as GoalOverview;
    const ranked = rankFocusGaps([
      overview('Hardloopwedstrijd', 30, [['sustainable_output', 'unknown', 'critical']]),
      overview('GR5', 70, [['endurance_duration', 'major_gap', 'critical'], ['ascent_capacity', 'gap', 'critical'], ['strength', 'major_gap', 'critical'], ['load_carriage', 'meets', 'critical']]),
    ]);
    expect(ranked.map((g) => g.dimension)).toEqual(['endurance_duration', 'ascent_capacity', 'sustainable_output']);
  });

  it('Opbouw: tempo gets a fartlek (a progressive run in the heaviest week), climbing an uphill walk, the rest an easy run', () => {
    expect(chooseExtraSession({ ...base, gaps: [gap('sustainable_output', '10 km')] }).templateId).toBe('tpl_fartlek');
    expect(chooseExtraSession({ ...base, wave: 3, gaps: [gap('sustainable_output')] }).templateId).toBe('tpl_progression_run');
    expect(chooseExtraSession({ ...base, gaps: [gap('ascent_capacity')] }).templateId).toBe('tpl_bergconditie');
    // A backpack gap starts with the light pack of the winter, not in the spring.
    const pack = chooseExtraSession({ ...base, gaps: [gap('load_carriage')] });
    expect(pack.templateId).toBe('tpl_ruck_walk');
    expect(pack.reason).toContain('lichte rugzak');
    const easy = chooseExtraSession({ ...base, gaps: [gap('endurance_duration')] });
    expect(easy.templateId).toBe('tpl_strides_run');
    expect(easy.reason).toContain('Je grootste tekort is nu lang onderweg zijn voor GR5.');
  });

  it('around a race: easy with strides before it, a recovery run after it', () => {
    expect(chooseExtraSession({ ...base, inRaceBlock: true, gaps: [gap('sustainable_output')] }).templateId).toBe('tpl_strides_run');
    expect(chooseExtraSession({ ...base, afterRace: true, gaps: [] }).templateId).toBe('tpl_recovery_run');
  });

  it('Bergcapaciteit: low-impact hiking work', () => {
    expect(chooseExtraSession({ ...base, phaseId: 'phase_3', gaps: [gap('load_carriage')] }).templateId).toBe('tpl_ruck_walk');
    expect(chooseExtraSession({ ...base, phaseId: 'phase_3', gaps: [gap('descent_tolerance')] }).templateId).toBe('tpl_bergconditie');
  });
});
