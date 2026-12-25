import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { BEGINNER_LADDER } from '../../data/beginnerLadder';
import { RACE_LADDER } from '../../data/raceLadder';
import { ladderText } from '../../text/ladder';
import { loadInEnglish } from '../../test/english';
import { setCalmStart } from '../today/calmStart';
import type { Program } from '../../models/program';
import { addDays } from '../../utils/dates';
import { layoutWaves } from '../planning/programLayout';
import { setFixedSessionMinutes, setStartBuild } from '../planning/substitutions';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { treadmillHint } from '../history/treadmillCard';
import { isEasyRun } from './activityFit';
import { buildWatchWorkout } from './watchWorkout';

// Made-up program: the first four weeks are the ladder of walking and jogging.
const { templates } = buildDefaultProgramData();
const START = '2026-10-26';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutWaves(START, START, 12, START, 4, { length: 4, light: true }) };
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const inWeek = (week: number) => addDays(START, (week - 1) * 7 + 2);
const send = (id: string, week: number) =>
  buildWatchWorkout({ id: 's', templateId: id, scheduledDate: inWeek(week), weekStartDate: START, status: 'planned', order: 0 }, tpl(id), program, undefined, { namePrefix: 'none' })!;

beforeEach(() => setStartBuild('ladder'));
afterEach(() => {
  setStartBuild('gewoon');
  setCalmStart(undefined);
  setFixedSessionMinutes([]);
});

describe('walking and jogging on the watch', () => {
  it('week 1 sends every turn with the walk first, as the explanation says, and what is left as a last shorter turn', () => {
    expect(send('tpl_walk_jog', 1).description).toBe('Herhalingen 6x\n- Wandelen 2m\n- Rustig joggen 1m\n\n- Wandelen 2m');
  });

  it('turns that fit exactly leave nothing over, and a jog never gets a zone that would beep', () => {
    expect(send('tpl_walk_jog', 3).description).toBe('Herhalingen 6x\n- Wandelen 2m\n- Rustig joggen 3m');
  });

  it('keeps the ratio and the planned minutes in every week, short and long', () => {
    BEGINNER_LADDER.forEach((w, i) => {
      for (const [id, minutes] of [['tpl_walk_jog', w.shortMinutes.value], ['tpl_walk_jog_long', w.longMinutes.value]] as const) {
        expect(send(id, i + 1).movingTimeSec, `${id} week ${i + 1}`).toBe(minutes * 60);
        const [first, second] = buildWorkoutPlan(tpl(id), inWeek(i + 1), program)!.timeline;
        expect([first.seconds, second.seconds], `${id} week ${i + 1}`).toEqual([w.walkJog.value!.walk * 60, w.walkJog.value!.jog * 60]);
      }
    });
  });

  it('building it by hand shows the same turns without a heart rate target', () => {
    expect(buildWorkoutPlan(tpl('tpl_walk_jog'), inWeek(3), program)!.garmin!.lines).toEqual(['Herhaal 6×', '   Wandelen · 2:00 · geen doel', '   Hardlopen · 3:00 · geen doel']);
  });

  it('every week of the race ladder keeps its ratio and minutes, and one turn is no repeat', () => {
    setCalmStart(START, { start: START, races: [] });
    RACE_LADDER.forEach((w, i) => {
      for (const [id, step] of [['tpl_walk_jog', w.short.value], ['tpl_walk_jog_long', w.long.value]] as const) {
        if (!step.walkJog) continue;
        expect(send(id, i + 1).movingTimeSec, `${id} week ${i + 1}`).toBe(step.minutes * 60);
        const [walk, jog] = buildWorkoutPlan(tpl(id), inWeek(i + 1), program)!.timeline;
        expect([jog.seconds, walk.seconds], `${id} week ${i + 1}`).toEqual([step.walkJog.jog * 60, step.walkJog.walk * 60]);
      }
    });
    setFixedSessionMinutes([{ templateId: 'tpl_walk_jog', scheduledDate: inWeek(6), plannedMinutes: 15 }]);
    expect(send('tpl_walk_jog', 6).description).toBe('- Wandelen 2m\n\n- Rustig joggen 8m\n\n- Wandelen 2m\n\n- Rustig joggen 3m');
  });

  it('with the app in English the watch and the lines to build by hand stay wholly Dutch', async () => {
    const app = await loadInEnglish(async () => ({ ...(await import('../planning/substitutions')), ...(await import('../forge/session/workoutPlan')), ...(await import('./watchWorkout')) }));
    app.setStartBuild('ladder');
    const plan = app.buildWorkoutPlan(tpl('tpl_walk_jog'), inWeek(3), program)!;
    expect(plan.timeline[0].label).toBe('Walking');
    const { ladderText: inEnglish } = await import('../../text/ladder');
    expect(inEnglish.inTurn(1, 2)).toBe('Walk 2 min, jog 1 min');
    expect(plan.garmin!.lines[1]).toBe('   Wandelen · 2:00 · geen doel');
    const session = { id: 's', templateId: 'tpl_walk_jog', scheduledDate: inWeek(3), weekStartDate: START, status: 'planned' as const, order: 0 };
    expect(app.buildWatchWorkout(session, tpl('tpl_walk_jog'), program, undefined, { namePrefix: 'none' })!.description).toBe('Herhalingen 6x\n- Wandelen 2m\n- Rustig joggen 3m');
  });

  it('the headline names the walk first, like the steps', () => {
    expect(ladderText.inTurn(1, 2)).toBe('Wandel 2 min, jog 1 min');
  });

  it('outside a ladder it stays one block, because then there is no ratio', () => {
    setStartBuild('gewoon');
    expect(buildWorkoutPlan(tpl('tpl_walk_jog'), inWeek(1), program)!.items).toHaveLength(1);
  });

  it('stays an easy run, and gets no treadmill hint meant for hard repeats', () => {
    expect(isEasyRun(tpl('tpl_walk_jog'), inWeek(1), program)).toBe(true);
    expect(treadmillHint(buildWorkoutPlan(tpl('tpl_walk_jog'), inWeek(1), program), undefined, true, false)).toBeUndefined();
  });
});
