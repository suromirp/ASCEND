import { describe, it, expect } from 'vitest';
import { completionSummary, logFacts, type CompletionInputs } from './completionSummary';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';

const { templates } = buildDefaultProgramData();
// A Wednesday; the week starts on Monday the 2nd.
const TODAY = '2026-10-21';
const type = (id: string) => templates.find((t) => t.id === id)!.type;
const nameOf = (id: string) => templates.find((t) => t.id === id)!.name;

let n = 0;
const log = (templateId: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: type(templateId), completedDate: TODAY, completedAt: `${TODAY}T10:00:00Z`, variant: 'full', durationMinutes: 41, source: 'manual', ...extra,
});
const planned = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order: 0, ...extra,
});

const tenK: TrainingGoal = {
  id: 'g10', name: '10 km', status: 'active', targetDate: '2027-03-06', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
};
const trek: TrainingGoal = {
  id: 'gtrek', name: 'GR5', status: 'active', targetDate: '2027-07-18', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r2', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 20, unit: 'km' }, discipline: 'hiking' }],
};
const ladder: GoalMilestone[] = [
  { id: 'm1', goalId: 'gtrek', order: 1, title: 'Eerste tocht', requirement: { kind: 'manual' } },
  { id: 'm2', goalId: 'gtrek', order: 2, title: 'Dag met 300 m D+', requirement: { kind: 'manual' } },
];

const week = [
  planned('p1', 'tpl_easy_run', TODAY),
  planned('p2', 'tpl_upper_b', '2026-10-22'),
  planned('p3', 'tpl_long_run', '2026-10-24'),
];

function inputs(logs: SessionLog[], logIds: string[], over: Partial<CompletionInputs> = {}): CompletionInputs {
  const plannedSessions = over.plannedSessions ?? week;
  return {
    logs, logIds, templates, plannedSessions, goals: [tenK, trek], goalMilestones: ladder, goalMilestoneProgress: [],
    legs: { logs, plannedSessions, templates, today: TODAY }, today: TODAY, counting: { program: null, planChangeLog: [], illnessEpisodes: undefined, leavePeriods: undefined, openDraft: undefined }, ...over,
  };
}

const watchRun = log('tpl_easy_run', { plannedSessionId: 'p1', externalId: 'x1', source: 'garmin', cardioData: { durationMinutes: 41, distanceKm: 6.2, avgHeartRate: 142, maxHeartRate: 158, elevationGainM: 30, source: 'garmin' } });

describe('the facts', () => {
  it('a run from the watch: time, distance, pace, and then elevation and heart rate', () => {
    const f = logFacts(watchRun);
    expect(f.main).toEqual(['41 min', '6,2 km', 'gemiddeld 6:37 per km']);
    expect(f.extra).toEqual(['30 m omhoog', 'hartslag 142 gemiddeld, 158 hoogst']);
    expect(f.fromWatch).toBe(true);
  });

  it('a trek: metres of climb belong to the main items, then descent and backpack', () => {
    const f = logFacts(log('tpl_mountain_hike', { durationMinutes: 195, outdoorData: { durationMinutes: 195, distanceKm: 12.4, elevationGainM: 820, elevationLossM: 790, backpackWeightKg: 10, source: 'manual' } }));
    expect(f.main).toEqual(['3 uur 15 min', '12,4 km', '820 m omhoog']);
    expect(f.extra).toEqual(['790 m omlaag', 'rugzak 10 kg']);
    expect(f.fromWatch).toBe(false);
  });

  it('strength: exercises and sets, no pace', () => {
    const f = logFacts(log('tpl_upper_a', { durationMinutes: 55, strengthData: [
      { exerciseId: 'a', exerciseName: 'Bankdrukken', sets: [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60 }, { reps: 0 }] },
      { exerciseId: 'b', exerciseName: 'Roeien', sets: [{ reps: 10, weightKg: 50 }] },
    ] }));
    expect(f.main).toEqual(['55 min', '2 oefeningen', '3 sets']);
  });

  it('an estimated elevation on the treadmill says it is estimated', () => {
    const f = logFacts(log('tpl_bergconditie', { cardioData: { durationMinutes: 41, distanceKm: 4, elevationGainM: 200, estimatedElevation: true, environment: 'treadmill', source: 'manual' } }));
    expect(f.main.concat(f.extra)).toContain('200 m omhoog (geschat)');
  });

  it('without numbers only the time remains, nothing made up', () => {
    const f = logFacts(log('tpl_upper_a', { durationMinutes: 50 }));
    expect(f).toEqual({ main: ['50 min'], extra: [], fromWatch: false });
  });
});

describe('the three lines', () => {
  it('a run: goal, week and legs, in that order', () => {
    const s = completionSummary(inputs([watchRun], [watchRun.id]));
    expect(s.title).toBe(nameOf('tpl_easy_run'));
    expect(s.lines.map((l) => l.id)).toEqual(['goal', 'week', 'legs']);
    expect(s.count).toBe(1);
  });

  it('goal: the training builds towards the goal it practises, with the weeks included', () => {
    const goal = completionSummary(inputs([watchRun], [watchRun.id])).lines[0];
    expect(goal.text).toBe('Dit bouwt aan 10 km.');
    expect(goal.note).toBe('Nog 20 weken tot 10 km.');
  });

  it('goal: a mountain trek builds towards the GR5 and names the next camp', () => {
    const hike = log('tpl_mountain_hike', { outdoorData: { durationMinutes: 180, distanceKm: 12, source: 'manual' } });
    const goal = completionSummary(inputs([hike], [hike.id])).lines[0];
    expect(goal.text).toBe('Dit bouwt aan GR5.');
    expect(goal.note).toContain('Volgend kamp: Eerste tocht.');
  });

  it('goal: if the training touches no goal there is no goal line', () => {
    const walk = log('tpl_herstel', { durationMinutes: 30 });
    expect(completionSummary(inputs([walk], [walk.id])).lines.map((l) => l.id)).toEqual(['week', 'legs']);
  });

  it('week: how much is done and what comes next', () => {
    const line = completionSummary(inputs([watchRun], [watchRun.id])).lines.find((l) => l.id === 'week')!;
    expect(line.text).toBe('1 van 3 trainingen deze week gedaan.');
    expect(line.note).toBe(`Daarna ${nameOf('tpl_upper_b')}, morgen.`);
  });

  it('week: everything done is a round word', () => {
    const a = log('tpl_easy_run', { plannedSessionId: 'p1' });
    const b = log('tpl_upper_b', { plannedSessionId: 'p2' });
    const c = log('tpl_long_run', { plannedSessionId: 'p3' });
    const line = completionSummary(inputs([a, b, c], [c.id])).lines.find((l) => l.id === 'week')!;
    expect(line.text).toBe('Je week is rond: alle 3 trainingen gedaan.');
  });

  it('week: a week with one training speaks of one training', () => {
    const a = log('tpl_easy_run', { plannedSessionId: 'p1' });
    const all = inputs([a], [a.id]);
    const line = completionSummary({ ...all, plannedSessions: all.plannedSessions.filter((s) => s.id === 'p1') }).lines.find((l) => l.id === 'week')!;
    expect(line.text).toBe('Je week is rond: je training is gedaan.');
  });

  it('week: a skipped training counts as planned and not done, an extra training says so', () => {
    const extra = log('tpl_easy_run');
    const ps = [planned('p1', 'tpl_easy_run', TODAY), planned('p2', 'tpl_upper_b', '2026-10-22', { status: 'skipped' })];
    const line = completionSummary(inputs([extra], [extra.id], { plannedSessions: ps })).lines.find((l) => l.id === 'week')!;
    expect(line.text).toBe('0 van 2 trainingen deze week gedaan.');
    expect(line.note).toBe('Deze training stond niet in je planning.');
  });

  it('week: a skipped training is never what comes next, and the week is not round without it', () => {
    const ps = [planned('p1', 'tpl_easy_run', TODAY), planned('p2', 'tpl_upper_b', '2026-10-22', { status: 'skipped' }), planned('p3', 'tpl_long_run', '2026-10-24')];
    const a = log('tpl_easy_run', { plannedSessionId: 'p1' });
    const c = log('tpl_long_run', { plannedSessionId: 'p3' });
    const weekOf = (logs: SessionLog[]) => completionSummary(inputs(logs, [a.id], { plannedSessions: ps })).lines.find((l) => l.id === 'week');
    expect(weekOf([a])?.note).toContain(nameOf('tpl_long_run'));
    expect(weekOf([a, c])?.text).toBe('2 van 3 trainingen deze week gedaan.');
  });

  it('legs: tomorrow with the name of what is there and the leg index with help', () => {
    const legs = completionSummary(inputs([watchRun], [watchRun.id])).lines.find((l) => l.id === 'legs')!;
    expect(legs.text).toMatch(new RegExp(`^Morgen ${nameOf('tpl_upper_b')}\\. Je benen zijn dan (fris|wat vermoeid|vermoeid)\\.$`));
    expect(legs.note).toMatch(/^Beenindex \d+(,\d)?: tot 8 is fris, boven 12 vermoeid\.$/);
  });

  it('legs: after a heavy leg day they are no longer fresh tomorrow', () => {
    const heavy = log('tpl_lower_a', { durationMinutes: 70, rpe: 9, plannedSessionId: 'p1' });
    const legs = completionSummary(inputs([heavy], [heavy.id])).lines.find((l) => l.id === 'legs')!;
    expect(legs.text).not.toContain('dan fris');
  });

  it('legs: an empty day tomorrow says nothing is planned', () => {
    const ps = [planned('p1', 'tpl_easy_run', TODAY)];
    const legs = completionSummary(inputs([watchRun], [watchRun.id], { plannedSessions: ps })).lines.find((l) => l.id === 'legs')!;
    expect(legs.text.startsWith('Morgen staat er niets gepland.')).toBe(true);
  });
});

describe('a camp and a summary of several trainings', () => {
  it('a reached camp with a training: the training stays the title, the camp is in the goal line', () => {
    const hike = log('tpl_mountain_hike', { outdoorData: { durationMinutes: 180, distanceKm: 12, source: 'manual' } });
    const s = completionSummary(inputs([hike], [hike.id], { milestoneTitle: 'Dag met 300 m D+' }));
    expect(s.title).toBe(nameOf('tpl_mountain_hike'));
    expect(s.lines[0].text).toBe('Kamp 2 behaald: Dag met 300 m D+.');
  });

  it('a camp you marked yourself: only the goal line, no week and legs', () => {
    const s = completionSummary(inputs([], [], { milestoneTitle: 'Eerste tocht' }));
    expect(s.count).toBe(0);
    expect(s.title).toBe('Eerste tocht');
    expect(s.lines.map((l) => l.id)).toEqual(['goal']);
    expect(s.lines[0].text).toBe('Kamp 1 behaald: Eerste tocht.');
  });

  it('Alles opslaan: one summary with all names and the total time', () => {
    const a = log('tpl_upper_a', { durationMinutes: 50, plannedSessionId: 'p1' });
    const b = log('tpl_lower_a', { durationMinutes: 60 });
    const s = completionSummary(inputs([a, b], [a.id, b.id]));
    expect(s.title).toBe('2 krachttrainingen opgeslagen');
    expect(s.count).toBe(2);
    expect(s.facts.main[0]).toMatch(/ en /);
    expect(s.facts.extra).toEqual(['samen 1 uur 50 min']);
    expect(s.items).toHaveLength(2);
    expect(s.lines.filter((l) => l.id === 'legs')).toHaveLength(1);
  });

  it('53 trainings: a short summary with counts, the list separate', () => {
    const logs: SessionLog[] = [];
    for (let i = 0; i < 53; i++) {
      const id = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b', 'tpl_easy_run'][i % 5];
      const day = String(1 + (i % 28)).padStart(2, '0');
      logs.push(log(id, { completedDate: `2026-10-${day}`, completedAt: `2026-10-${day}T10:00:00Z`, durationMinutes: 50 }));
    }
    const s = completionSummary(inputs(logs, logs.map((l) => l.id)));
    expect(s.count).toBe(53);
    expect(s.facts.main).toHaveLength(1);
    expect(s.facts.main[0].length).toBeLessThan(120);
    expect(s.facts.main[0]).toMatch(/keer/);
    expect(s.facts.main[0]).toMatch(/en nog 2 andere soorten/);
    expect(s.facts.extra.join(' ')).toMatch(/van 1 oktober/);
    expect(s.items).toHaveLength(53);
    expect(s.items![0]).toMatch(/^1 oktober, /);
  });
});

describe('a one-off sport', () => {
  const padel = (): SessionLog => ({
    id: 'padel1', templateId: 'sport_padel', type: 'cardio', countedSport: 'padel', completedDate: TODAY, completedAt: `${TODAY}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual',
  });

  it('the title is the name of the sport, not Training', () => {
    const p = padel();
    expect(completionSummary(inputs([p], [p.id])).title).toBe('Padel');
  });

  it('the week line says the sport does not count, not 0 of 3', () => {
    const p = padel();
    const week = completionSummary(inputs([p], [p.id])).lines.find((l) => l.id === 'week')!;
    expect(week.text).toBe('Padel telt niet mee in je geplande trainingen.');
    expect(week.text).not.toMatch(/\d van \d/);
  });

  it('an ordinary training keeps the count', () => {
    const week = completionSummary(inputs([watchRun], [watchRun.id])).lines.find((l) => l.id === 'week')!;
    expect(week.text).toMatch(/\d van 3 trainingen/);
  });
});
