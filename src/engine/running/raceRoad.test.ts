import { describe, expect, it } from 'vitest';
import { raceRoad, roadRace, ROAD_NO_TEST, type RoadInput } from './raceRoad';
import { racePrepText } from '../../text/racePrep';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';

// A made up 10 km on a Saturday in spring; its block starts eight weeks before race week.
const { templates } = buildDefaultProgramData();
const TODAY = '2026-12-16';
const RACE_DATE = '2027-03-13';
const goal = (patch: Partial<TrainingGoal> = {}, targetMinutes: number | null = 47) => ({
  id: 'race', name: 'Tienkamp', status: 'active', targetDate: RACE_DATE, createdAt: '', updatedAt: '',
  requirements: [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
    ...(targetMinutes ? [{ id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: targetMinutes, unit: 'min' }, discipline: 'running' }] : []),
  ],
  ...patch,
}) as TrainingGoal;

const row = (templateId: string, scheduledDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession =>
  ({ id: `${templateId}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status, order: 0 });
const logOf = (s: PlannedSession) => ({ id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, completedDate: s.scheduledDate }) as SessionLog;

const road = (patch: Partial<RoadInput> = {}) => raceRoad({
  goals: [goal()], milestones: [], settings: {}, planned: [], logs: [], templates, leave: [], today: TODAY,
  mode: 'drempel', register: undefined, proposalWaiting: false, hasUsableTest: true, ...patch,
})!;
const texts = (r: ReturnType<typeof road>) => r.parts.map((p) => p.text);

describe('the line under the row', () => {
  const tempo = row('tpl_tempo_run', '2027-01-14');

  it('names the first tempo run, then the next one', () => {
    expect(road({ planned: [tempo] }).line).toBe('Eerste tempoloop do 14 jan.');
    const done = row('tpl_tempo_run', '2026-12-10');
    expect(road({ planned: [done, tempo], logs: [logOf(done)] }).line).toBe('Volgende tempoloop do 14 jan.');
  });

  it('follows a moved tempo run', () => {
    expect(road({ planned: [row('tpl_tempo_run', '2027-01-15')] }).line).toBe('Eerste tempoloop vr 15 jan.');
  });

  it('a tempo run or test you moved yourself still counts', () => {
    const r = road({ planned: [row('tpl_tempo_run', '2027-01-15', 'moved'), row('tpl_test_run', '2027-01-06', 'moved')] });
    expect(r.line).toBe('Eerste tempoloop vr 15 jan.');
    expect(texts(r)).toContain('Testloop 5 km: wo 6 jan.');
  });

  it('falls back to the block and then to the race day when the rows hold no tempo', () => {
    expect(road().line).toBe('Tempo vanaf ma 11 jan.');
    expect(road({ today: '2027-02-01' }).line).toBe('Wedstrijd op za 13 mrt.');
  });

  it('says taper in race week', () => {
    expect(road({ today: '2027-03-09', planned: [row('tpl_tempo_run', '2027-03-10')] }).line).toBe('Afbouw. Wedstrijd op za 13 mrt.');
  });

  it('follows a moved race, without an old tempo date after it', () => {
    const moved = road({ goals: [goal({ targetDate: '2027-01-02' })], planned: [tempo] });
    expect(moved.line).toBe('Wedstrijd op za 2 jan.');
  });
});

describe('the card', () => {
  it('shows what is to come, with the current part marked', () => {
    const planned = [row('tpl_tempo_run', '2026-12-17'), row('tpl_tempo_run', '2026-12-24'), row('tpl_test_run', '2027-01-07')];
    const r = road({ planned });
    expect(texts(r)).toEqual([
      'Tot ma 11 jan: aanloop.', 'Testloop 5 km: do 7 jan.', 'Vanaf ma 11 jan: wedstrijdblok. Tempo en intervallen.',
      'Vanaf di 9 mrt: afbouw. Kortere trainingen.', 'Wedstrijd op za 13 mrt. Doeltijd 47:00.',
    ]);
    expect(r.parts[0].detail).toBe('2 tempoloopjes, het eerste op do 17 dec.');
    expect(r.parts.filter((p) => p.here).map((p) => p.key)).toEqual(['leadIn']);
  });

  it('says there is no tempo yet, and leaves out a goal time it does not have', () => {
    const r = road({ goals: [goal({}, null)] });
    expect(r.parts[0].detail).toBe('Nog geen tempo. Rustig, lang en heuvels.');
    expect(texts(r).at(-1)).toBe('Wedstrijd op za 13 mrt.');
    expect(texts(r).join()).not.toContain('Testloop');
  });

  it('in a block that has begun counts the weeks and names no lead-in', () => {
    const r = road({ today: '2027-02-06' });
    expect(r.parts.map((p) => p.key)).toEqual(['block', 'taper', 'race']);
    expect(r.parts[0]).toMatchObject({ text: 'Je wedstrijdblok is al begonnen. Nog 5 weken tot je wedstrijd.', here: true });
  });

  it('in the taper only the taper and the race are left', () => {
    const r = road({ today: '2027-03-09' });
    expect(r.parts.map((p) => [p.key, p.here])).toEqual([['taper', true], ['race', false]]);
  });
});

describe('the notes', () => {
  const skipped = row('tpl_test_run', '2026-12-10', 'skipped');

  it('a skipped test names the next one, or says there is none', () => {
    expect(road({ planned: [skipped, row('tpl_test_run', '2027-01-07')] }).notes).toContain('Testloop van do 10 dec niet gedaan. Volgende: do 7 jan.');
    expect(road({ planned: [skipped] }).notes).toContain('Testloop van do 10 dec niet gedaan. Geen testloop meer voor je wedstrijd.');
    const later = row('tpl_test_run', '2026-12-14');
    expect(road({ planned: [skipped, later], logs: [logOf(later)] }).notes.join()).not.toContain('niet gedaan');
  });

  it('without a usable test there is no pace per kilometre', () => {
    expect(road({ hasUsableTest: false }).notes).toContain(ROAD_NO_TEST);
  });

  it('a holiday says whether there are trainings', () => {
    const leave = [{ id: 'h', kind: 'no_training' as const, startDate: '2027-02-01', endDate: '2027-02-14' }];
    expect(road({ leave }).notes).toEqual(['Vakantie ma 1 t/m zo 14 feb: geen trainingen.']);
    expect(road({ leave, planned: [row('tpl_easy_run', '2027-02-03')] }).notes).toEqual(['Vakantie ma 1 t/m zo 14 feb: aangepaste trainingen.']);
  });

  it('a waiting proposal, two runs a week and the setting on Zoals het plan', () => {
    expect(road({ proposalWaiting: true }).notes).toContain(racePrepText.road.waiting);
    const next = addDays(mondayOfWeek(TODAY), 7);
    const two = [row('tpl_easy_run', addDays(next, 1)), row('tpl_long_run', addDays(next, 6))];
    expect(road({ planned: two }).notes).toContain(racePrepText.road.twoRuns);
    expect(road({ planned: [...two, row('tpl_hill_intervals', addDays(next, 5))] }).notes).not.toContain(racePrepText.road.twoRuns);
    // One thin week in a plan of three runs, a holiday or a test week, does not make it a plan of two.
    const three = (monday: string) => ['tpl_easy_run', 'tpl_hill_intervals', 'tpl_long_run'].map((t, i) => row(t, addDays(monday, 2 * i + 1)));
    expect(road({ planned: [...two, ...three(addDays(next, 7)), ...three(addDays(next, 14))] }).notes).not.toContain(racePrepText.road.twoRuns);
    expect(road({ mode: 'plan' }).plainPlan).toBe(true);
    expect(road().plainPlan).toBe(false);
  });
});

describe('when there is no road', () => {
  it('without a race, for a race that is over and for a race on the way to a trek', () => {
    expect(roadRace([], [], {}, TODAY)).toBeNull();
    expect(roadRace([goal({ targetDate: '2026-12-01' })], [], {}, TODAY)).toBeNull();
    const trek = { id: 'trek', name: 'Tocht', status: 'active', targetDate: '2027-07-01', requirements: [], createdAt: '', updatedAt: '' } as unknown as TrainingGoal;
    expect(roadRace([trek, goal()], [{ goalId: 'trek' }], {}, TODAY)).toBeNull();
  });
});

describe('running beside strength this week', () => {
  const shown = (planned: PlannedSession[]) => road({ planned }).weekLoad;
  const short = (templateId: string, date: string, plannedMinutes: number, status?: PlannedSession['status']) => ({ ...row(templateId, date, status), plannedMinutes });

  it('adds up the plan of this week, without what is skipped or in another week', () => {
    expect(shown([
      short('tpl_easy_run', '2026-12-15', 40), short('tpl_long_run', '2026-12-20', 75), short('tpl_upper_a', '2026-12-17', 60),
      short('tpl_lower_a', '2026-12-18', 55, 'skipped'), short('tpl_easy_run', '2026-12-22', 45),
    ])).toBe('Deze week in je plan: 115 minuten lopen en 60 minuten kracht.');
  });

  it('says nothing in a week with only one of the two', () => {
    expect(shown([short('tpl_easy_run', '2026-12-15', 40)])).toBeUndefined();
  });
});
