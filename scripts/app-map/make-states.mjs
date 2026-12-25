// Makes the made-up states for the text map and lets each run one planning round on the map's clock, so a later
// start changes nothing and no "Weekplanning bijgewerkt" covers screenshots. Usage:
// node scripts/app-map/make-states.mjs [state]   (all states without an argument; names are in the code below).
// All made up: state-strength.json is the base, the rest are small changes with invented numbers.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KIT = join(ROOT, '.claude', 'skills', 'lookout', 'kit');
const EXPLICIT = process.env.APP_MAP_PORT !== undefined;
const PORT = EXPLICIT ? Number(process.env.APP_MAP_PORT) : await freePort();
process.env.LOOKOUT_PORT = String(PORT);
process.env.LOOKOUT_SHOTS ??= join(ROOT, 'shots');
const { open, BASE } = await import('../../.claude/skills/lookout/kit/lib.mjs');

export const CLOCK = '2026-10-31T08:00:00+01:00';
const TODAY = '2026-10-31';

// Helpers to read and write Playwright's stored form.

const store = (state, name) => state.origins[0].indexedDB[0].stores.find((s) => s.name === name);
// Playwright stores a field with undefined as valueEncoded; read the date from there.
const field = (rec, name) => {
  if (rec.value) return rec.value[name];
  const o = rec.valueEncoded?.o?.find((x) => x.k === name);
  return o ? o.v : undefined;
};
const meta = (state, key) => store(state, 'meta').records.find((r) => r.key === key);
const removePlanning = (state, which) => {
  const w = store(state, 'plannedSessions');
  w.records = w.records.filter((r) => !which(field(r, 'scheduledDate')));
};
const addDays = (from, n) => new Date(Date.parse(`${from}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// The states.

// A calm made-up series of 28 mornings: resting heart rate around 52, HRV around 62, sleep around 7 hours. Today a
// bit shorter with lower HRV so the morning card has something to say.
function withWatch(state) {
  const restingHr = [52, 51, 53, 52, 50, 52, 53, 51, 52, 54, 52, 51, 50, 52, 53, 52, 51, 52, 55, 53, 52, 51, 52, 53, 52, 54, 53, 55];
  const hrv = [63, 65, 62, 64, 66, 63, 61, 64, 65, 62, 63, 66, 67, 64, 62, 63, 65, 64, 60, 62, 64, 65, 63, 62, 64, 61, 60, 56];
  const sleep = [440, 425, 450, 430, 445, 420, 435, 440, 415, 430, 450, 445, 425, 440, 430, 420, 445, 435, 410, 430, 440, 450, 435, 425, 430, 415, 420, 395];
  const score = [82, 78, 85, 80, 84, 77, 81, 83, 75, 79, 86, 84, 78, 82, 80, 76, 84, 81, 72, 79, 83, 86, 81, 77, 80, 74, 76, 68];
  const w = store(state, 'recoveryMetrics');
  w.records = restingHr.map((r, i) => {
    const date = addDays(TODAY, i - 27);
    return { value: { id: `intervals.icu:${date}`, date, restingHeartRate: r, hrv: hrv[i], sleepScore: score[i], sleepMinutes: sleep[i], source: 'garmin' } };
  });
  // A run with detail: 6 km in 39 minutes, kilometre by kilometre, as the watch gives it.
  const log = store(state, 'sessionLogs').records.find((r) => r.value?.id === 'fake_2').value;
  log.externalId = 'intervals.icu:fake_2';
  const secs = [392, 388, 390, 386, 391, 393];
  const hr = [141, 146, 148, 150, 152, 155];
  const kms = secs.map((sec, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec, paceSecKm: sec, hrAvg: hr[i], hrMax: hr[i] + 6, cadence: 168 + (i % 3), gainM: 3 + (i % 2) * 4, lossM: 4 - (i % 2) * 2 }));
  const n = 31;
  const distM = [], timeSec = [], paceSecKm = [], hrLine = [], altitudeM = [];
  for (let i = 0; i < n; i++) {
    const d = (6000 * i) / (n - 1);
    distM.push(Math.round(d));
    timeSec.push(Math.round((2340 * i) / (n - 1)));
    paceSecKm.push(386 + ((i * 7) % 9));
    hrLine.push(140 + Math.round((15 * i) / (n - 1)));
    altitudeM.push(12 + Math.round(6 * Math.sin(i / 4)));
  }
  log.runDetail = { version: 1, wholeKm: 6, wholeMinutes: 39, builtAt: '2026-10-23T09:00:00.000Z', totalM: 6000, movingSec: 2340, pauseSec: 0, kms, line: { n, distM, timeSec, paceSecKm, hr: hrLine, altitudeM } };
}

// A holiday without training in the next two weeks; its trainings are already gone, as after Akkoord.
function withHoliday(state) {
  const s = meta(state, 'settings').value;
  s.leavePeriods = [{ id: 'leave_map_1', kind: 'no_training', startDate: '2026-11-09', endDate: '2026-11-13' }];
  removePlanning(state, (d) => d >= '2026-11-09' && d <= '2026-11-13');
}

// No goal, direction "Fit blijven". The waves sheet was shown, so this state shows the screens themselves.
function withoutGoal(state) {
  store(state, 'trainingGoals').records = [];
  const s = meta(state, 'settings').value;
  s.direction = 'maintain';
  s.firstSheet = { 'nogoal-waves': { shownOn: TODAY, snoozes: 0 } };
}

// No goal, "Rustig aan", strength off. "Rustig aan" is under the guideline, so that sentence shows.
function withoutStrength(state) {
  withoutGoal(state);
  const s = meta(state, 'settings').value;
  s.direction = 'easy';
  s.strengthTraining = false;
}

// Like "zonder-kracht" but without a strength block: the block row is absent on Ascend.
function withoutStrengthNoBlock(state) {
  withoutStrength(state);
  store(state, 'strengthProgramStrategies').records = [];
}

// Sick since today with a cold above the neck. Today's and tomorrow's trainings are off.
function sick(state) {
  const s = meta(state, 'settings').value;
  s.illnessEpisodes = [{ id: 'ill_map_1', kind: 'above_neck', startDate: TODAY }];
  removePlanning(state, (d) => d >= TODAY && d <= '2026-11-01');
}

// Sick for two days, with a missed training before the report and a lapsed one inside it, for the invariant on
// lapsed against missed.
function sickEarlier(state) {
  const s = meta(state, 'settings').value;
  s.illnessEpisodes = [{ id: 'ill_map_2', kind: 'below_neck', startDate: '2026-10-29' }];
}

// One skill: Pull-Up on the pulling ladder, first two steps done.
function withSkill(state) {
  const goal = { id: 'skill_map_1', name: 'Pull-Up', ladderId: 'pull-up', targetStep: 4, createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z' };
  const row = (step, exerciseId, clearedDate) => ({ id: `skillstep_map_${step}`, goalId: goal.id, ladderId: 'pull-up', step, exerciseId, clearedDate });
  const w = store(state, 'meta');
  w.records = w.records.filter((r) => r.key !== 'skillGoals');
  w.records.push({ key: 'skillGoals', value: { goals: [goal], progress: [row(1, 'dead-hang', '2026-10-14'), row(2, 'scapular-pull-up', '2026-10-24')] } });
}

// General bodyweight strength: one goal following five ladders. A made-up log puts push-up and pull-up on step 4.
function withGeneral(state) {
  const goal = {
    id: 'skill_map_algemeen', name: 'Algemeen sterk met eigen gewicht', ladderId: 'algemeen', targetStep: 1,
    createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z',
    general: { ladderIds: ['push-up', 'pull-up', 'dip', 'pistol', 'l-sit'], startDate: '2026-10-20', baseline: { 'push-up': 3, 'pull-up': 0, dip: 0, pistol: 0, 'l-sit': 0 } },
  };
  const w = store(state, 'meta');
  w.records = w.records.filter((r) => r.key !== 'skillGoals');
  w.records.push({ key: 'skillGoals', value: { goals: [goal], progress: [] } });
  const sets = (reps) => [1, 2, 3].map(() => ({ reps, rir: 2 }));
  const logs = store(state, 'sessionLogs');
  const example = logs.records.find((r) => r.value?.strengthData);
  logs.records.push({
    ...example,
    ...(example && 'key' in example ? { key: 'fake_algemeen_1' } : {}),
    value: {
      id: 'fake_algemeen_1', templateId: example?.value?.templateId ?? 'tpl_upper_a', type: 'strength', completedDate: '2026-10-28', completedAt: '2026-10-28T18:00:00Z',
      variant: 'full', durationMinutes: 40, source: 'manual',
      strengthData: [{ exerciseId: 'push-up', exerciseName: 'Push-Up', sets: sets(8) }, { exerciseId: 'pull-up', exerciseName: 'Pull-Up', sets: sets(5) }],
    },
  });
}

// Two machines of one family: a chest press machine and a dumbbell bench press, so history shows "Ook op een ander
// toestel". Made-up numbers.
function withTwoMachines(state) {
  const logs = store(state, 'sessionLogs');
  const example = logs.records.find((r) => r.value?.strengthData);
  const sets = (kg, reps) => [1, 2, 3].map(() => ({ weightKg: kg, reps, rir: 2 }));
  const makeLog = (id, date, exerciseId, exerciseName, kg) => ({
    ...example,
    ...(example && 'key' in example ? { key: id } : {}),
    value: {
      id, templateId: example?.value?.templateId ?? 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`,
      variant: 'full', durationMinutes: 40, source: 'manual',
      strengthData: [{ exerciseId, exerciseName, sets: sets(kg, 8) }],
    },
  });
  logs.records.push(makeLog('fake_toestel_1', '2026-10-20', 'machine-chest-press', 'Machine Chest Press', 40), makeLog('fake_toestel_2', '2026-10-27', 'dumbbell-bench-press', 'Dumbbell Bench Press', 32));
}

// A strength block of eight weeks that ended three days ago, with the emphasis on the back: one exercise went up, one
// stayed level, one went down, one was measured too little, and one week had no training. Made-up numbers.
function withFinishedBlock(state) {
  const start = '2026-09-02';
  const strategy = store(state, 'strengthProgramStrategies').records[0].value;
  Object.assign(strategy, { startDate: start, plannedBlockWeeks: 8, plannedEndDate: addDays(start, 56), generated: true, createdAt: `${start}T08:00:00.000Z`, updatedAt: `${start}T08:00:00.000Z` });
  const s = meta(state, 'settings').value;
  s.strengthModel = { ...s.strengthModel, profile: { ...s.strengthModel?.profile, level: 'gevorderd' }, forgePlan: { [strategy.id]: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: start, levels: { rug: 'meer' } } } } };
  const sets = (kg, reps, n) => Array.from({ length: n }, () => ({ weightKg: kg, reps, rir: 2 }));
  const item = (exerciseId, exerciseName, kg, reps = 8, n = 3) => ({ exerciseId, exerciseName, sets: sets(kg, reps, n) });
  const logs = store(state, 'sessionLogs');
  logs.records = logs.records.filter((r) => r.value?.type !== 'strength');
  const planned = store(state, 'plannedSessions');
  // The strength trainings of the base state would count as missed ones in this block.
  const inBlock = (date) => date >= start && date < addDays(start, 56);
  planned.records = planned.records.filter((r) => !(/^tpl_(upper|lower)_/.test(field(r, 'templateId') ?? '') && inBlock(field(r, 'scheduledDate'))));
  const lat = [50, 50, 52.5, 55, 55, 57.5, 60, 60];
  const press = [60, 60, 60, 57.5, 57.5, 55, 55, 55];
  for (let week = 0; week < 8; week++) {
    for (const [day, templateId, strengthData] of [
      [week * 7, 'tpl_upper_a', [
        item('barbell-bench-press', 'Barbell Bench Press', press[week], 8, 4), item('barbell-row', 'Barbell Row', week < 4 ? 60 : 65, 8, 4), item('overhead-press', 'Overhead Press', 35),
        item('lat-pulldown', 'Lat Pulldown', lat[week]), item('triceps-pushdown', 'Triceps Pushdown', week < 5 ? 25 : 27.5, 12), item('dumbbell-preacher-curl', 'Dumbbell Preacher Curl', week < 3 ? 10 : 12.5, 12),
      ]],
      [week * 7 + 3, 'tpl_lower_a', [
        item('leg-press', 'Leg Press', 130, 8, 4), item('romanian-deadlift', 'Romanian Deadlift', 70), item('seated-leg-curl', 'Seated Leg Curl', 45, 10),
        ...(week < 2 ? [item('leg-press-calf-raise', 'Leg Press Calf Raise', 80, 12)] : []),
      ]],
    ]) {
      const [id, date] = [`fake_blok_${week}_${templateId}`, addDays(start, day)];
      const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
      planned.records.push({ value: { id, templateId, scheduledDate: date, weekStartDate: addDays(date, -weekday), originalDate: date, status: 'planned' } });
      if (week === 4) continue;
      logs.records.push({ value: { id: `log_${id}`, plannedSessionId: id, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData } });
    }
  }
}

// A mountain muscles proposal in the week review: besides the race a made-up hut trek, and the program started four
// weeks earlier with only upper body and running in those weeks, so the proposal arises by itself.
function withProposal(state) {
  const goals = store(state, 'trainingGoals');
  const base = goals.records[0];
  goals.records.push({
    ...base,
    ...(base && 'key' in base ? { key: 'goal_map_tocht' } : {}),
    value: {
      id: 'goal_map_tocht', name: 'Huttentocht', requirements: [], status: 'active', kind: 'trek_hut', targetDate: '2027-07-10',
      createdAt: '2026-10-20T08:00:00.000Z', updatedAt: '2026-10-20T08:00:00.000Z',
    },
  });
  for (const r of store(state, 'programs').records) if (r.value) r.value.startDate = '2026-09-28';
}

// A multi-day trek as main goal that migration put on huts without your choice. Starting later, so early planner
// tasks are past: "Nu regelen" and the question about huts.
function withTrek(state) {
  const goals = store(state, 'trainingGoals');
  const base = goals.records[0];
  goals.records = [{
    ...base,
    ...(base && 'key' in base ? { key: 'goal_map_trek' } : {}),
    value: {
      id: 'goal_map_trek', name: 'Lange tocht', status: 'active', targetDate: '2027-03-15', kind: 'trek_hut', priority: 'top', execution: 'stages',
      details: { shelter: 'hut', homeDaysInRow: 2, distanceKm: 600 },
      requirements: [{ id: 'req_map_trek', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 600, unit: 'km' }, discipline: 'hiking' }],
      createdAt: '2026-05-01T08:00:00.000Z', updatedAt: '2026-05-01T08:00:00.000Z',
    },
  }];
  // The ladder makes it the main goal (engine/goals/mainGoal.ts).
  const steps = [
    ['40 min rustig: hardlopen of stevig wandelen', { kind: 'duration', activityType: ['cardio', 'hiking'], minMinutes: 40 }],
    ['60 min bergconditie volhouden', { kind: 'duration', activityType: 'hiking', minMinutes: 60 }],
    ['15 km wandeling', { kind: 'distance', minKm: 15 }],
  ];
  store(state, 'goalMilestones').records = steps.map(([title, requirement], i) => ({
    value: { id: `ms_map_trek_${i + 1}`, goalId: 'goal_map_trek', order: i + 1, title, requirement },
  }));
}

// Two made-up accepted adjustments this week, with the lock of their proposal as after Akkoord.
function withAdjustments(state) {
  const rows = store(state, 'plannedSessions').records;
  const row = (id) => rows.find((r) => r.value?.id === id).value;
  const moved = { id: 'planchange_map_weg', trigger: 'plan_check', issue: 'Twee zware dagen achter elkaar', alternatives: [], consequences: '', explanation: '',
    createdAt: '2026-10-29T19:00:00.000Z', resolvedAt: '2026-10-29T19:00:02.000Z', resolution: 'accepted',
    changes: [{ plannedSessionId: 'planned_mvsb9yots96v8v5', action: 'move', fromDate: '2026-10-31', toDate: '2026-11-01', reason: 'Zo zit er een dag tussen je testloop en je lange duurloop.' }] };
  const lighter = { id: 'planchange_map_licht', trigger: 'session_skipped', issue: 'Benen A lichter', alternatives: [], consequences: '', explanation: '',
    createdAt: '2026-10-29T07:00:00.000Z', resolvedAt: '2026-10-29T07:02:00.000Z', resolution: 'accepted',
    changes: [{ plannedSessionId: 'planned_mvsb9yotvrxtjp6', action: 'reduce', reason: 'Je sliep twee nachten kort; een lichtere krachttraining past beter.' }] };
  store(state, 'planChangeProposals').records.push({ value: moved }, { value: lighter });
  Object.assign(row('planned_mvsb9yots96v8v5'), { status: 'moved', movedFromDate: '2026-10-31', lock: { by: 'proposal', proposalId: moved.id, at: moved.resolvedAt } });
  Object.assign(row('planned_mvsb9yotvrxtjp6'), { lock: { by: 'proposal', proposalId: lighter.id, at: lighter.resolvedAt } });
}

// Three states for Week on the fixed clock; added rows carry your lock.
const ownRow = (id, templateId, date, order) => ({ value: { id, templateId, scheduledDate: date, weekStartDate: '2026-10-26', status: 'planned', order, lock: { by: 'user', at: '2026-10-30T18:00:00.000Z' } } });

// "Let op" with a full week: Thursday's test run dropped and two trainings each on Saturday and Sunday.
function withFullWeek(state) {
  store(state, 'plannedSessions').records.push(
    ownRow('planned_map_vol_1', 'tpl_easy_run', TODAY, 7), ownRow('planned_map_vol_2', 'tpl_upper_a', TODAY, 8),
    ownRow('planned_map_vol_3', 'tpl_easy_run', '2026-11-01', 9),
  );
}

// A waiting proposal next to "Let op": a recovery walk on Sunday, nothing today (REST-PULL), and a test run next to
// the long run on Sunday (TEST-DAY).
function withWaitingProposal(state) {
  store(state, 'plannedSessions').records.push(
    ownRow('planned_map_wacht_1', 'tpl_herstel', '2026-11-01', 7), ownRow('planned_map_wacht_2', 'tpl_test_run', '2026-11-01', 8),
  );
}

// A rest week: the program started three weeks earlier, so this is the fourth of the base phase.
function withRestWeek(state) {
  for (const r of store(state, 'programs').records) if (r.value) r.value.startDate = '2026-10-05';
}

// Hill intervals today: the long run becomes a hill training, so the Briefing per way is on the map.
function withHill(state) {
  const row = store(state, 'plannedSessions').records.find((r) => r.value?.id === 'planned_mvsb9yots96v8v5').value;
  row.templateId = 'tpl_hill_intervals';
}

// Only recovery in a month: the heading names it with the minutes and never says "niets".
function withRecovery(state) {
  store(state, 'sessionLogs').records.push({ value: { id: 'fake_herstel', templateId: 'tpl_herstel', type: 'recovery', completedDate: '2026-11-01', completedAt: '2026-11-01T10:00:00Z', variant: 'full', durationMinutes: 56, source: 'manual', outdoorData: { durationMinutes: 56, distanceKm: 4.8, source: 'manual' } } });
}

// A training left behind: started in Forge, three working sets ticked. The planner calls it "loopt nog". The draft
// is in localStorage, as in the app.
function withDraft(state) {
  const id = 'planned_mvsb9yotvrxtjp6';
  const key = `ascend.afvinkconcept.${id}:forge`;
  const start = Date.parse('2026-10-28T19:30:00+01:00');
  const row = (rid, kind, done) => ({ id: rid, kind, done, weightKg: 60, reps: 8 });
  const draft = {
    v: 1, savedAt: start + 25 * 60_000, startedAt: start, lastActionAt: start + 25 * 60_000, pauses: [], column: 'target',
    exercises: [{ slot: 'map_a', rows: [row('w1', 'warmup', true), row('r1', 'work', true), row('r2', 'work', true), row('r3', 'work', true), row('r4', 'work', false)] }],
    log: [],
  };
  const pointer = { key, templateId: 'tpl_lower_a', name: 'Benen A', plannedSessionId: id, scheduledDate: '2026-10-28' };
  const ls = state.origins[0].localStorage;
  ls.push({ name: key, value: JSON.stringify(draft) }, { name: 'ascend.forge.sessie', value: JSON.stringify(pointer) });
}

// Without a gym Tuesday to Friday: a missed easy run, a lapsed leg day, a missed test run and a skipped upper body
// day. Monday's session done on Tuesday says "gedaan di 27". All made up.
function withoutGym(state) {
  meta(state, 'settings').value.leavePeriods = [{ id: 'leave_map_gym', kind: 'no_gym', startDate: '2026-10-27', endDate: '2026-10-30' }];
  const skipped = ownRow('planned_map_gym_2', 'tpl_upper_b', '2026-10-30', 8);
  skipped.value.status = 'skipped';
  store(state, 'plannedSessions').records.push(ownRow('planned_map_gym_1', 'tpl_easy_run', '2026-10-27', 7), skipped, ownRow('planned_map_gym_3', 'tpl_upper_a', '2026-10-26', 9));
  store(state, 'sessionLogs').records.push({ value: { id: 'fake_map_gym_3', plannedSessionId: 'planned_map_gym_3', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-27', completedAt: '2026-10-27T18:30:00Z', variant: 'full', durationMinutes: 50, source: 'manual' } });
}

// The important-advice sheet: no goal, waves not shown. Settling must not open it (it would be stored as shown), so
// the setting is off during settle and on after.
function importantAdvice(state) {
  withoutGoal(state);
  const s = meta(state, 'settings').value;
  delete s.firstSheet;
  s.firstAdviceSheet = false;
}
const AFTER = {
  'important-advice': (state) => {
    const r = meta(state, 'settings');
    if (r.value) { delete r.value.firstSheet; delete r.value.firstAdviceSheet; return; }
    r.valueEncoded.o = r.valueEncoded.o.filter((x) => x.k !== 'firstSheet' && x.k !== 'firstAdviceSheet');
  },
};

// Closing a goal: yesterday's 10 km still open, with a made-up race log of 49 minutes over 10.1 km so the sheet
// proposes a time.
function withGoalClosing(state) {
  for (const r of store(state, 'trainingGoals').records) if (r.value) r.value.targetDate = '2026-10-30';
  removePlanning(state, (d) => d === '2026-10-30');
  store(state, 'sessionLogs').records.push({ value: { id: 'fake_map_race', templateId: 'tpl_race', type: 'cardio', completedDate: '2026-10-30', completedAt: '2026-10-30T10:52:00Z', variant: 'full', durationMinutes: 49, rpe: 8, source: 'manual', cardioData: { durationMinutes: 49, distanceKm: 10.1, source: 'manual' } } });
}

export const STATES = {
  strength: () => {},
  watch: withWatch,
  holiday: withHoliday,
  'no-goal': withoutGoal,
  'no-strength': withoutStrength,
  'no-strength-no-block': withoutStrengthNoBlock,
  sick: sick,
  'sick-earlier': sickEarlier,
  skill: withSkill,
  general: withGeneral,
  'two-machines': withTwoMachines,
  proposal: withProposal,
  adjusted: withAdjustments,
  'full-week': withFullWeek,
  'proposal-waiting': withWaitingProposal,
  'rest-week': withRestWeek,
  hill: withHill,
  recovery: withRecovery,
  trek: withTrek,
  draft: withDraft,
  'no-gym': withoutGym,
  'important-advice': importantAdvice,
  closing: withGoalClosing,
  'block-done': withFinishedBlock,
};

// A plan made through the start itself, for what no change of the base gives: a beginner with a 10 km race ten weeks
// ahead, on the ladder of walking and jogging.
async function beginnerRace(page) {
  await page.goto(BASE + '#/');
  await page.getByRole('button', { name: 'Nieuw beginnen' }).first().tap({ timeout: 30000 });
  const sheet = () => page.locator('[role=dialog]').last();
  const tap = async (text) => { await sheet().getByText(text).first().tap(); await page.waitForTimeout(700); };
  // A tap on an answer goes to the next question; "Volgende" is only there where there is more than one thing to set.
  for (const answer of ['Een tocht of wedstrijd', 'Een hardloopwedstrijd', '10 kilometer']) await tap(answer);
  await sheet().locator('input[type=date]').fill('2027-01-10');
  // The date, the number of days (the advice) and the days you can.
  for (let i = 0; i < 3; i++) await tap('Volgende');
  for (const answer of ['Geen vaste grens', 'Ja, met krachttraining', 'Niet nu', 'Niet nu', 'Ik begin (weer) met sporten']) await tap(answer);
  await tap('Bekijk je plan');
  await sheet().getByRole('button', { name: 'Akkoord' }).tap({ timeout: 60000 });
  await page.waitForTimeout(6000);
}

// Kept apart from STATES: these start from an empty app, not from the base.
const FLOWS = { 'beginner-race': beginnerRace };

async function walk(flow) {
  const temporary = join(process.env.LOOKOUT_SHOTS, 'maak-leeg.json');
  writeFileSync(temporary, JSON.stringify({ cookies: [], origins: [] }));
  const o = await open(390, { timezoneId: 'Europe/Amsterdam', locale: 'nl-NL', serviceWorkers: 'block', state: temporary, clock: CLOCK });
  try {
    await flow(o.page);
    return await o.ctx.storageState({ indexedDB: true });
  } finally { await o.browser.close(); }
}

// One planning round on the fixed clock.

async function settle(file) {
  const o = await open(390, { timezoneId: 'Europe/Amsterdam', locale: 'nl-NL', serviceWorkers: 'block', state: file });
  try {
    await o.page.clock.setFixedTime(new Date(CLOCK));
    await o.page.goto(BASE + '#/');
    await o.page.waitForTimeout(10000);
    // Past Week once more, so a round that only starts there is done too.
    await o.page.goto(BASE + '#/week');
    await o.page.waitForTimeout(6000);
    return await o.ctx.storageState({ indexedDB: true });
  } finally { await o.browser.close(); }
}

// A port the operating system hands out.
function freePort() {
  return new Promise((ok, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}

function portOpen(p) {
  return new Promise((ok) => { const c = net.connect(p, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); });
}

async function startServer() {
  if (EXPLICIT && (await portOpen(PORT))) { console.log(`NOTE: APP_MAP_PORT=${PORT}: the running server is used without building.`); return () => {}; }
  const dist = mkdtempSync(join(tmpdir(), 'standen-dist-'));
  console.log('Building...');
  execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' });
  const pv = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60 && !(await portOpen(PORT)); i++) await new Promise((r) => setTimeout(r, 500));
  return () => { try { process.kill(-pv.pid); } catch { pv.kill(); } rmSync(dist, { recursive: true, force: true }); };
}

const chosen = process.argv.slice(2);
const names = chosen.length ? chosen : [...Object.keys(STATES), ...Object.keys(FLOWS)];
const stop = await startServer();
try {
  // The base stays as it is, so running twice changes nothing.
  const base = JSON.parse(readFileSync(join(KIT, 'state-strength.json'), 'utf8'));
  for (const name of names) {
    if (FLOWS[name]) {
      const path = join(KIT, `state-${name}.json`);
      writeFileSync(path, JSON.stringify(await walk(FLOWS[name])).replaceAll(`localhost:${PORT}`, 'localhost:4697'));
      console.log(`${name}: saved in ${path}`);
      continue;
    }
    if (!STATES[name]) { console.error(`Unknown state ${name}. Choose from: ${[...Object.keys(STATES), ...Object.keys(FLOWS)].join(', ')}`); process.exit(3); }
    const state = JSON.parse(JSON.stringify(base));
    STATES[name](state);
    const path = join(KIT, `state-${name}.json`);
    // The state belongs to localhost:4697; lib.mjs converts it to the running port.
    const temporary = join(process.env.LOOKOUT_SHOTS, `maak-${name}.json`);
    writeFileSync(temporary, JSON.stringify(state));
    const settled = await settle(temporary);
    AFTER[name]?.(settled);
    // The last route is not part of the state: back to Vandaag, as in the base.
    for (const l of settled.origins[0].localStorage) if (l.name === 'ascend.lastRoute') l.value = JSON.stringify({ path: '/', at: 1793203889192 });
    writeFileSync(path, JSON.stringify(settled).replaceAll(`localhost:${PORT}`, 'localhost:4697'));
    console.log(`${name}: saved in ${path}`);
  }
} finally { stop(); }
