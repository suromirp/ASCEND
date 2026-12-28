// Turns the structure of a training (`workoutStructure.ts`) into the steps of one session. The planned minutes of
// that week fill the main block, repeats follow the week in the phase, and the same steps become a workout to rebuild
// in Garmin Connect.

import type { SessionTemplate } from '../../../models/training';
import { askedClimb } from '../../running/ladderHikes';
import { prepTempoBlocks } from '../../running/racePrep';
import { TEMPO_TEMPLATE_ID } from '../../running/runKinds';
import type { Program } from '../../../models/program';
import { WORKOUTS, type Intensity, type StepKind, type StepSpec, type StructureSpec, type RepeatSpec } from '../../../data/workoutStructure';
import { resolveEffectiveFullDuration, walkJogOn } from '../../planning/substitutions';
import type { WalkJog } from '../../../data/beginnerLadder';
import { inDutch } from '../../../text/language';
import { ladderText } from '../../../text/ladder';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import { resolveProgramWeek } from '../../../utils/dates';
import { waveWeek } from '../../planning/programLayout';
import { progressionTarget } from '../../planning/programProgression';
import { formatNumberNL } from '../../../utils/number';
import { kgLabel } from '../../../utils/kg';

export interface PlanStep {
  kind: StepKind;
  label: string;
  seconds: number;
  intensity: Intensity;
  noTarget?: true;
  /** Paced by talking. The effort still counts, but a heart rate target would beep at every jog of a beginner. */
  byTalking?: true;
  detail?: string;
}

export type PlanItem = { step: PlanStep } | { repeat: number; steps: PlanStep[] };

export interface WorkoutPlan {
  summary: string;
  totalMinutes: number;
  repeats?: number;
  items: PlanItem[];
  // Every step in order, repeats written out: what the chart draws.
  timeline: PlanStep[];
  garmin?: { sport: string; lines: string[] };
  builds: { why: string }[];
  keyTag?: string;
  // Legs, upper body and fitness, 0 (none) to 3 (heavy).
  load: { label: string; level: number }[];
  // What this week asks for besides time: height gain and backpack.
  targets: string[];
  // The weeks of this phase, from the weekly progression of the template.
  weeks: { week: number; minutes: number; note: string; current: boolean }[];
}

const isRepeat = (s: StructureSpec): s is RepeatSpec => 'repeatsByWeek' in s;
const fixedSeconds = (s: StepSpec) => (s.minutes ?? 0) * 60 + (s.seconds ?? 0);
// The shortest warm-up or cool-down when the repeats need the time. A warm-up before a hard block (intensity 4) keeps
// more.
const EDGE_MIN_SECONDS = 5 * 60;
const WARMUP_HARD_MIN_SECONDS = 8 * 60;
const LOAD_LEVEL: Record<string, number> = { none: 0, light: 1, moderate: 2, heavy: 3 };

// Every turn starts with the walk, as the explanation of the training says. What is left after the whole turns is a last
// shorter turn, so that the steps add up to the planned minutes.
function walkJogItems(totalMinutes: number, { jog, walk }: WalkJog): PlanItem[] {
  const walkStep = (minutes: number): PlanStep => ({ kind: 'walk', label: ladderText.walkStep, seconds: minutes * 60, intensity: 1, noTarget: true });
  const jogStep = (minutes: number): PlanStep => ({ kind: 'run', label: ladderText.jogStep, seconds: minutes * 60, intensity: 1, byTalking: true, detail: ladderText.jogHow });
  const turns = Math.floor(totalMinutes / (jog + walk));
  const left = totalMinutes - turns * (jog + walk);
  const lastWalk = Math.min(left, walk);
  const turn = [walkStep(walk), jogStep(jog)];
  return [
    ...(turns > 1 ? [{ repeat: turns, steps: turn }] : turns === 1 ? turn.map((step) => ({ step })) : []),
    ...(lastWalk > 0 ? [{ step: walkStep(lastWalk) }] : []),
    ...(left > lastWalk ? [{ step: jogStep(left - lastWalk) }] : []),
  ];
}

export function buildWorkoutPlan(template: SessionTemplate, dateIso: string | undefined, program: Program | null | undefined): WorkoutPlan | undefined {
  const spec = WORKOUTS[template.id];
  if (!spec) return undefined;
  const totalMinutes = dateIso ? resolveEffectiveFullDuration(template, dateIso, program) : template.durationVariants.full;
  const target = dateIso ? progressionTarget(template, program, dateIso) : undefined;
  const position = dateIso && program ? resolveProgramWeek(program, dateIso) : null;
  // Repeats follow the wave week (1 to 4), also in a longer phase.
  const weekInPhase = position ? waveWeek(position) : 1;
  const phaseSteps = target?.phaseSteps ?? (template.weeklyProgression ?? []).filter((w) => !w.phaseId);
  const baseStep = phaseSteps.find((w) => w.weekInPhase === weekInPhase) ?? target?.step;
  const scale = baseStep ? totalMinutes / baseStep.targetMinutes : 1;

  let repeats: number | undefined;
  const items: PlanItem[] = [];
  let fixed = 0;
  for (const s of spec.structure) {
    if (isRepeat(s)) {
      const base = (template.id === TEMPO_TEMPLATE_ID && dateIso ? prepTempoBlocks(dateIso) : undefined) ?? s.repeatsByWeek[weekInPhase] ?? s.repeatsByWeek[1];
      repeats = Math.max(1, Math.min(10, Math.round(base * scale)));
      fixed += repeats * s.steps.reduce((sum, st) => sum + fixedSeconds(st), 0);
    } else if (!s.rest) {
      fixed += fixedSeconds(s);
    }
  }
  const restSeconds = Math.max(5 * 60, totalMinutes * 60 - fixed);
  // Without a flexible main block the minutes left over go to warming up and cooling down, so that the steps add up
  // to the planned duration.
  const hasRest = spec.structure.some((s) => !isRepeat(s) && s.rest);
  const edges = spec.structure.filter((s): s is StepSpec => !isRepeat(s) && (s.kind === 'warmup' || s.kind === 'cooldown'));
  const leftover = totalMinutes * 60 - fixed;
  // Whole minutes, split so that the total is exact: an odd minute and a leftover half minute both go to the first
  // edge, the warm-up.
  const extraSeconds = !hasRest && edges.length > 0 && leftover > 0 ? leftover : 0;
  const extraMinutes = Math.floor(extraSeconds / 60);
  // The other way round: when the rounded repeats run over the planned minutes, the edges give time back, first the
  // cool-down and then the warm-up, each down to its floor. Past those floors the steps still run over.
  const hard = spec.structure.some((s) => (isRepeat(s) ? s.steps.some((st) => st.intensity >= 4) : s.intensity >= 4));
  const floorOf = (s: StepSpec) => (s.kind === 'warmup' && hard ? WARMUP_HARD_MIN_SECONDS : EDGE_MIN_SECONDS);
  const giveBack = edges.map(() => 0);
  let need = !hasRest && edges.length > 0 && leftover < 0 ? -leftover : 0;
  for (const kind of ['cooldown', 'warmup'] as const) {
    edges.forEach((e, i) => {
      if (e.kind !== kind || need <= 0) return;
      const room = Math.max(0, fixedSeconds(e) - floorOf(e));
      giveBack[i] = Math.min(room, need);
      need -= giveBack[i];
    });
  }
  const edgeExtraFor = (s: StepSpec) => {
    const i = edges.indexOf(s);
    if (i < 0) return 0;
    const minutes = Math.floor(extraMinutes / edges.length) + (i < extraMinutes % edges.length ? 1 : 0);
    const rest = i === 0 ? extraSeconds - extraMinutes * 60 : 0;
    return minutes * 60 + rest - giveBack[i];
  };
  const toStep = (s: StepSpec): PlanStep => ({
    kind: s.kind,
    label: s.label,
    seconds: s.rest ? restSeconds : fixedSeconds(s) + edgeExtraFor(s),
    intensity: s.intensity,
    noTarget: s.noTarget,
    detail: s.detail,
  });
  const inTurn = dateIso ? walkJogOn(template, dateIso, program) : undefined;
  if (inTurn) items.push(...walkJogItems(totalMinutes, inTurn));
  else for (const s of spec.structure) {
    if (isRepeat(s)) items.push({ repeat: repeats!, steps: s.steps.map(toStep) });
    else items.push({ step: toStep(s) });
  }
  const timeline = items.flatMap((it) => ('step' in it ? [it.step] : Array.from({ length: it.repeat }, () => it.steps).flat()));

  const profile = resolveEffectiveStressProfile(template);
  // The planner keeps the load of the ordinary training for the days; the light start itself is never heavy.
  const shown = (level: number) => (template.startStage ? Math.min(level, 2) : level);
  const load = [
    { label: 'Benen', level: shown(LOAD_LEVEL[profile.lowerBodyLoad] ?? 0) },
    { label: 'Bovenlichaam', level: shown(LOAD_LEVEL[profile.upperBodyLoad ?? 'none'] ?? 0) },
    { label: 'Conditie', level: LOAD_LEVEL[profile.cardioLoad ?? 'none'] ?? 0 },
  ];

  // Steps of a phase are explicit numbers; the generic wave is shown at the scale of this cycle.
  const explicit = phaseSteps.some((w) => w.phaseId);
  const currentWeek = explicit ? position?.weekInPhase : weekInPhase;
  const weeks = phaseSteps.map((w) => ({
    week: w.weekInPhase,
    minutes: explicit ? w.targetMinutes : Math.round(w.targetMinutes * scale),
    note: w.note ?? '',
    current: !!position && w.weekInPhase === currentWeek,
  }));

  const step = target?.step;
  const climb = askedClimb(template.id, step?.elevationGainM, totalMinutes);
  const targets = [
    climb ? `${formatNumberNL(climb, 0)} m omhoog en omlaag` : undefined,
    step?.backpackKg ? `Rugzak ${kgLabel(step.backpackKg)}` : undefined,
  ].filter((t): t is string => !!t);

  return {
    summary: spec.summary(repeats),
    targets,
    totalMinutes,
    repeats,
    items,
    timeline,
    garmin: spec.garminSport ? { sport: spec.garminSport, lines: garminLines(items) } : undefined,
    builds: spec.builds,
    keyTag: spec.keyTag,
    load,
    weeks,
  };
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const GARMIN_STEP: Record<StepKind, string> = {
  warmup: 'Warming-up', cooldown: 'Cooling-down', recover: 'Herstel', work: 'Hardlopen', run: 'Hardlopen', walk: 'Wandelen', strength: 'Kracht',
};

function garminTarget(step: PlanStep): string {
  if (step.noTarget || step.byTalking) return inDutch(() => ladderText.handTarget);
  if (step.intensity === 4) return 'doel: inspanning hard (RPE 8-9)';
  return `doel: hartslag ${['', 'zone 1', 'zone 2', 'zone 3', ''][step.intensity]}`;
}

export function garminLines(items: PlanItem[]): string[] {
  const line = (s: PlanStep, indent = '') => `${indent}${GARMIN_STEP[s.kind]} · ${formatClock(s.seconds)} · ${garminTarget(s)}`;
  return items.flatMap((it) => ('step' in it ? [line(it.step)] : [`Herhaal ${it.repeat}×`, ...it.steps.map((s) => line(s, '   '))]));
}
