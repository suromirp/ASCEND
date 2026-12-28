import { describe, expect, it, vi } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays } from '../../../utils/dates';

// Made up: a ladder of walking and jogging, two weeks behind and three ahead, with the minutes of the jog in the id.
vi.mock('../../planning/substitutions', async (original) => ({
  ...(await original<typeof import('../../planning/substitutions')>()),
  walkJogOn: (t: { id: string }) => (t.id.startsWith('jog') ? { jog: Number(t.id.slice(3)), walk: 2 } : undefined),
}));
const { jogWeeks, longestWeeks } = await import('./weekLines');
const { goalStanding } = await import('./goalStanding');

const TODAY = '2027-03-05';
const TEMPLATES = ['jog1', 'jog2', 'jog3', 'jog5', 'whole'].map((id) => ({ id, name: 'Wandelen en joggen', type: 'cardio', durationVariants: { full: 30, short: 20 }, roles: id === 'whole' ? ['easy_pace'] : [] })) as unknown as SessionTemplate[];
const plan = (day: string, templateId: string): PlannedSession => ({ id: `p-${day}`, templateId, scheduledDate: day, weekStartDate: day, status: 'planned', order: 0 }) as PlannedSession;
const PLAN = [plan('2027-02-16', 'jog1'), plan('2027-02-23', 'jog2'), plan('2027-03-03', 'jog3'), plan('2027-03-10', 'jog5'), plan('2027-03-17', 'whole')];
const did = (s: PlannedSession, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: 'cardio', sport: 'running', completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 30, source: 'manual', ...over,
}) as SessionLog;
const inputs = (over: object = {}) => ({
  today: TODAY, program: null, plannedSessions: PLAN, logs: PLAN.slice(0, 3).map((s) => did(s)), templates: TEMPLATES, adherence: { reviews: [], weeks: 2, done: 4, planned: 4, keyDone: 0, keyPlanned: 0, enough: true },
  goal: { id: 'g', name: '10 kilometer', kind: 'run_race', status: 'active', targetDate: '2027-05-08', requirements: [], details: { distanceKm: 10 } },
  lifts: [], strengthOn: false, legs: { level: 0, warn: false }, restWeek: false, advice: [], injuries: [], ...over,
}) as unknown as Parameters<typeof goalStanding>[0];

describe('while you walk and jog in turn', () => {
  it('says how long you jog in one go, and when you run without a walk', () => {
    const s = goalStanding(inputs());
    expect(s).toMatchObject({ state: 'jog', line: 'Je jogt nu 3 minuten achter elkaar. Vanaf wo 17 mrt loop je 30 minuten zonder pauze.', picture: { startLabel: '1 min', endLabel: '30 min', now: { label: 'Nu 3 min' }, axis: { end: '17 mrt' } } });
    expect(s.rows[0]).toMatchObject({ question: 'Langste keer op pad', answer: '30 min' });
    expect(s.rows[0].target).toBeUndefined();
  });

  it('another sport in that place, or only the shortest version, is no jog', () => {
    const third = (over: Partial<SessionLog>) => jogWeeks(inputs({ logs: [did(PLAN[0]), did(PLAN[1]), did(PLAN[2], over)] }))?.longest.minutes;
    expect(third({ sport: 'cycling' })).toBe(2);
    expect(third({ variant: 'minimum' })).toBe(2);
    expect(third({})).toBe(3);
  });

  it('what stands in the plan after the goal is no road toward it', () => {
    const goal = { ...inputs().goal, targetDate: '2027-03-14' };
    expect(jogWeeks(inputs({ goal }))?.whole).toBeUndefined();
    expect(goalStanding(inputs({ goal })).line).toBe('Je jogt nu 3 minuten achter elkaar. In het begin was dat 1 minuut.');
  });

  it('is over once the last one is behind you', () => {
    expect(jogWeeks(inputs({ plannedSessions: PLAN.slice(0, 3) }))).toBeUndefined();
  });
});

describe('the longest run per week', () => {
  const run = (day: string, minutes: number) => did(plan(day, 'run'), { durationMinutes: minutes });
  it('shows twelve weeks at most, one value per week, and a week without a run is empty', () => {
    const logs = Array.from({ length: 30 }, (_, w) => run(addDays(TODAY, -7 * w), 30 + w)).filter((_, w) => w !== 2);
    const line = longestWeeks(inputs({ plannedSessions: [], logs }), 'running', '2027-05-08');
    expect(line?.values).toHaveLength(12);
    expect(line?.values[9]).toBeNull();
    expect(line?.nowIndex).toBe(11);
    // Forty-two days ago still counts, as on Ascend.
    expect(line?.longest?.minutes).toBe(36);
  });

  it('a race is no training run', () => {
    const race = { id: 'race', name: 'Wedstrijd', type: 'cardio', roles: ['race'], durationVariants: { full: 60, short: 60 } } as unknown as SessionTemplate;
    const logs = [run('2027-03-01', 40), { ...run('2027-02-28', 120), templateId: 'race' }];
    expect(longestWeeks(inputs({ plannedSessions: [], logs, templates: [...TEMPLATES, race] }), 'running', TODAY)?.longest?.minutes).toBe(40);
  });

  it('ends at the longest week of the plan, not at the easier ones before the day', () => {
    const kinds = [90, 50].map((m) => ({ id: `r${m}`, name: 'Lange duurloop', type: 'cardio', sport: 'running', durationVariants: { full: m, short: m } })) as unknown as SessionTemplate[];
    const program = { startDate: '2027-03-01', phases: [{ id: 'build', name: 'Opbouw', weekCount: 10 }] };
    const line = longestWeeks(inputs({ program, templates: kinds, logs: [], plannedSessions: [plan('2027-03-10', 'r50'), plan('2027-03-17', 'r90'), plan('2027-03-24', 'r50'), plan('2027-03-31', 'r50')] }), 'running', '2027-05-08');
    expect(line?.values.slice(line.nowIndex + 1)).toEqual([50, 90]);
  });
});
