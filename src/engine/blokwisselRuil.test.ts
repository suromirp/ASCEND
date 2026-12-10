// I-354 (testrapport planning bij blokwissel, 10 december): de ruil-terugval van de weekindeling
// (weekReconciliation.ts#pickSwapCandidate) haalde een Tempo, een TEST of de duurloop van vandaag weg voor een
// krachttraining en toetste alleen of de dag ruimte had, niet de 48 uur tussen zware dagen.
//
// Nagemaakte week met de sjablonen van het demoprogramma, zonder doel (dan telt elke loop als ruilbaar).
import { describe, it, expect } from 'vitest';
import { computeStrengthPlacementPlanForCommittedRange } from './strengthScheduling';
import { applyPlanChangeItems } from './proposalEngine';
import { findHeavyConflicts } from './scheduler';
import { isTestOrRace } from './templateRoles';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';

const MONDAY = '2026-12-07';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };

const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0 });

const strategy = (ids: string[]): StrengthProgramStrategy => ({
  id: 'blok', source: 'macrofactor_workouts', startDate: MONDAY, sessionsPerWeek: ids.length, splitType: 'upper_lower', sessionTemplateIds: ids,
  status: 'active', createdAt: `${MONDAY}T00:00:00.000Z`, updatedAt: `${MONDAY}T00:00:00.000Z`,
});

const logOf = (plannedSessionId: string, templateId: string, date: string): SessionLog => ({
  id: `log_${plannedSessionId}`, plannedSessionId, templateId, type: 'strength', completedDate: date, completedAt: `${date}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual',
});

function weekAfter(sessions: PlannedSession[], asOf: string, logs: SessionLog[], ids: string[]) {
  const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(ids), sessions, templates, availability, logs, asOf, [], null, undefined);
  const { sessions: after } = applyPlanChangeItems(proposal.changes, sessions);
  return { proposal, week: after.filter((s) => s.weekStartDate === MONDAY && s.status !== 'skipped') };
}

// Elke krachttraining die het voorstel toevoegt, staat ver genoeg van elke zware dag van de week (ook gelogd).
function addedStrengthClashes(before: PlannedSession[], week: PlannedSession[], logs: SessionLog[]): string[] {
  const added = week.filter((s) => !before.some((b) => b.id === s.id) && byId.get(s.templateId)?.type === 'strength');
  return added.flatMap((s) => findHeavyConflicts(s.id, byId.get(s.templateId)!, s.scheduledDate, week, byId, logs).map((c) => `${s.templateId} ${s.scheduledDate} tegen ${c.templateId} ${c.scheduledDate}`));
}

describe('ruil-terugval toetst de 48 uur (I-354)', () => {
  // De opzet van het rapport: ma UpA, di Easy, wo LoA, vr UpB, za Tempo, zo Lange duurloop; vandaag woensdag.
  const week = [
    row('upA', 'tpl_upper_a', '2026-12-07'),
    row('easy', 'tpl_easy_run', '2026-12-08'),
    row('loA', 'tpl_lower_a', '2026-12-09'),
    row('upB', 'tpl_upper_b', '2026-12-11'),
    row('tempo', 'tpl_tempo_run', '2026-12-12'),
    row('long', 'tpl_long_run', '2026-12-13'),
  ];

  it('zet Benen B niet op zaterdag in plaats van Tempo, de dag voor de lange duurloop', () => {
    const { week: after } = weekAfter(week, '2026-12-09', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    expect(addedStrengthClashes(week, after, [])).toEqual([]);
    expect(after.some((s) => s.templateId === 'tpl_lower_b' && s.scheduledDate === '2026-12-12')).toBe(false);
  });

  it('haalt nooit een TEST weg voor een krachttraining', () => {
    const withTest = week.map((s) => (s.id === 'tempo' ? row('test', 'tpl_test_run', '2026-12-12') : s));
    const { proposal } = weekAfter(withTest, '2026-12-09', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    const removed = proposal.changes.filter((c) => c.action === 'remove').map((c) => withTest.find((s) => s.id === c.plannedSessionId)!);
    expect(removed.filter((s) => isTestOrRace(byId.get(s.templateId)!))).toEqual([]);
  });

  it('haalt de duurloop van vandaag nooit weg', () => {
    // Zondag: alleen de lange duurloop staat nog open.
    const { proposal } = weekAfter(week, '2026-12-13', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    expect(proposal.changes.some((c) => c.plannedSessionId === 'long')).toBe(false);
  });

  // Het scenario van I-353: demo-week, Benen A vandaag gelogd, nieuw blok UpA, LoB, UpB.
  it('laat na Akkoord geen week achter die tegen de 48 uur ingaat', () => {
    const demo = [
      row('loA', 'tpl_lower_a', '2026-12-09'),
      row('easy', 'tpl_easy_run', '2026-12-10'),
      row('upB', 'tpl_upper_b', '2026-12-11'),
      row('hill', 'tpl_hill_intervals', '2026-12-12'),
      row('long', 'tpl_long_run', '2026-12-13'),
    ];
    const logs = [logOf('loA', 'tpl_lower_a', '2026-12-09')];
    const { week: after } = weekAfter(demo, '2026-12-09', logs, ['tpl_upper_a', 'tpl_lower_b', 'tpl_upper_b']);
    expect(addedStrengthClashes(demo, after, logs)).toEqual([]);
  });
});
