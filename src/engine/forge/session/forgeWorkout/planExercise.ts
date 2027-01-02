// The rows of each exercise on the workout screen of Forge: from the history, else from the template.

import { gymView, gymViewLine } from '../../exercises/gymDevice';
import { relatedStart } from '../../exercises/relatedStart';
import type { Exercise } from '../../../../models/exercise';
import type { ExercisePrescription, SetTarget } from '../../../../models/training';
import type { SetLog } from '../../../../models/sessionMeasures';
import { easeExerciseReason, easeSlots, EASE_RIR, EASE_RIR_EXTRA } from '../../../body/legDayEase';
import { cleanExerciseName } from '../../exercises/exerciseMatch';
import { exerciseKey, type ExerciseHistory } from '../../program/strengthHistory';
import { assumedRaise, prescribe } from '../../program/strengthModel/prescribe';
import { DEFAULT_RIR } from '../../program/strengthModel/sessionAnalysis';
import { dumbbellTotalFor, lastDateBefore, usedBefore } from '../../program/strengthModel/readBasis';
import { expectedReps } from '../../program/strengthModel/setEstimate';
import { fatigueFactor, HARD_SET_MAX_RIR, isHardPair, type SetAim } from '../../program/strengthModel/setFatigue';
import { raisedText, type Prescription } from '../../program/strengthModel/prescription';
import { TOP_SET_LADDER, topSetWarmups, warmupSets, warmupShapes, type WarmupSet } from '../../program/strengthModel/warmupSets';
import { isCompound, noteWorked, warmupKind, type WarmKind } from '../warmup';
import { warmAlready } from '../warmupLater';
import { programLine } from '../../../planning/programLine';
import { gymCandidates, loadFromExternal } from '../../program/strengthWeights';
import { spotterApplies, spotterSlot } from '../spotter';
import { isWorkSet } from '../workSets';
import { ladderRows, withLastBand } from '../../program/forgeLadder';
import { adjustFirstSet, expectedHard, crossLine, hardPlanned } from '../forgeCrossFatigue';
import { reentryForgeLighter } from '../../../body/reentry';
import { lightRows } from '../../program/lightWeek';
import { rampSlot } from '../../program/strengthRamp';
import { parseReps, midReps, type RowTarget, type WorkoutRow, type WorkoutExercise } from './workoutRow';
import { restFor } from './workoutRest';
import { gymWeightsText } from '../../../../text/gymWeights';
import { laterReps } from './laterSets';
import { doneBefore, noteDone, planState, loggedHard, crossFor, type PlanContext, type PlanState } from './planState';

function lastSession(history: ExerciseHistory | undefined, date: string) {
  return history?.sessions.filter((s) => s.date < date).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
}

/**
 * `ladderStep`: the swap came from "Stap lichter" or "Stap zwaarder" and not from "Ruilen". Only then a ladder step
 * gets the rows of the step itself.
 */
export interface PlanExerciseOptions {
  ladderStep?: boolean;
}

// The first work sets, for the short version. The model has reckoned for the whole exercise, so the weights stay the same.
function firstWorkSets(rows: WorkoutRow[], keep: number | undefined): WorkoutRow[] {
  if (keep === undefined) return rows;
  let left = keep;
  return rows.filter((r) => r.kind !== 'work' || left-- > 0);
}

export function planExercise(asPlanned: ExercisePrescription, ctx: PlanContext, state: PlanState, swapTo?: Exercise, opts: PlanExerciseOptions = {}): WorkoutExercise {
  // The build-up takes sets off the prescription itself, so that the model reckons for that number of sets.
  const planned = ctx.ramp ? rampSlot(asPlanned, ctx.ramp, ctx.rampSets?.[asPlanned.id]) : asPlanned;
  const found = swapTo ? { key: swapTo.id, exercise: swapTo } : exerciseKey(planned.id, planned.exerciseName);
  const exercise = found.exercise;
  // Without a spotter the prescription asks at least 1 in reserve where failure is dangerous. Everything after this
  // reckons with that prescription.
  const spot = spotterApplies(exercise, ctx.settings) ? spotterSlot(planned) : undefined;
  const slot = spot?.slot ?? planned;
  const exerciseId = exercise?.id ?? slot.id;
  const name = exercise?.name ?? cleanExerciseName(slot.exerciseName);
  const parsed = parseReps(slot.reps);
  const base = parsed ?? { repsLow: 8, repsHigh: 10 };
  // An imported program gives every set its own range and RIR.
  const targets = slot.setTargets && slot.setTargets.length > 0 ? slot.setTargets.slice(0, 10) : undefined;
  const setCount = targets ? targets.length : Math.max(1, Math.min(10, slot.sets || 1));
  // A machine reckons per gym: the prescription reads `history`, while the previous sets and the number of trainings
  // only read your own gym (`ownHistory`).
  const allHistory = state.histories.get(found.key);
  // An exercise you never did starts from the one most like it, unless your program names a weight.
  const named = !swapTo && slot.targetWeightKg !== undefined;
  const related = ctx.modelOn && !named && !allHistory?.sessions.some((s) => s.date < ctx.date)
    ? relatedStart({ exercise, sessionsOf: (id) => state.histories.get(id)?.sessions, date: ctx.date, settings: ctx.settings })
    : undefined;
  const gym = related ?? (allHistory ? gymView({ exercise, sessions: allHistory.sessions, date: ctx.date, settings: ctx.settings }) : undefined);
  const history = gym ? { ...(allHistory ?? { key: found.key, name, exercise }), sessions: gym.sessions } : allHistory;
  const ownHistory = allHistory && gym ? { ...allHistory, sessions: gym.own } : allHistory;
  const last = lastSession(ownHistory, ctx.date);
  const baseRir = slot.rpe !== undefined ? Math.max(0, Math.min(5, 10 - slot.rpe)) : DEFAULT_RIR;

  // A hold, or a ladder step you went to with "Stap lichter" or "Stap zwaarder": the rows come from that step and not
  // from the model. An ordinary swap to a ladder step stays with the model.
  const bandOn = ctx.settings.ladderRow && ctx.settings.askBand;
  const ladderStep = !!swapTo && !!opts.ladderStep && ctx.settings.ladderRow && !!exercise?.ladder;
  if (exercise && (exercise.measure === 'hold' || ladderStep)) {
    const made = ladderRows({ slotId: slot.id, exercise, setCount, previous: last?.sets, ...(exercise.measure === 'hold' ? {} : { rir: fromSlotRir(targets, baseRir) }), band: bandOn });
    return {
      slot: slot.id,
      exerciseId,
      name,
      known: true,
      rows: firstWorkSets(ctx.light ? lightRows(made.rows, ctx.light) : made.rows, ctx.short?.[slot.id]),
      ...(last ? { previous: last.sets } : {}),
      trainings: ownHistory?.sessions.filter((s) => s.date < ctx.date).length ?? 0,
      restSec: restFor(exerciseId, exercise, made.hold ? undefined : made.rows[0]?.target.repsHigh, ctx.settings.restSeconds, ctx.settings.restLength),
      timed: false,
      ...(made.hold ? { hold: true } : {}),
      ...(swapTo ? { swappedFrom: cleanExerciseName(slot.exerciseName) } : {}),
      ...(ladderStep ? { ladderStep: true } : {}),
    };
  }

  if (base.timedSec !== undefined) {
    const timedRows: WorkoutRow[] = Array.from({ length: setCount }, (_, i) => ({ id: `${slot.id}:s${i}`, kind: 'work', target: base, done: false }));
    const rows = firstWorkSets(ctx.light ? lightRows(timedRows, ctx.light) : timedRows, ctx.short?.[slot.id]);
    return { slot: slot.id, exerciseId, name, known: !!exercise, rows, restSec: restFor(exerciseId, exercise, undefined, ctx.settings.restSeconds, ctx.settings.restLength), timed: true, ...(swapTo ? { swappedFrom: cleanExerciseName(slot.exerciseName) } : {}) };
  }

  // The warm-up this exercise needs, from what the exercises before it warmed. With the setting per exercise every
  // compound exercise gets the full build-up.
  const warmKind: WarmKind = ctx.settings.warmupScope === 'exercise' && exercise && isCompound(exercise) ? 'full' : warmupKind(exercise, state.warm);
  const tired = !!(exercise?.loadsLegs && state.tiredNow);
  // The plan gives the range and the reps in reserve; the history is only the fallback.
  const firstTarget = targets?.find((t) => !t.failure);
  const fromSlot = targets ? (firstTarget ? { low: firstTarget.repsLow, high: firstTarget.repsHigh, rir: firstTarget.rir } : undefined) : parsed ? { low: parsed.repsLow, high: parsed.repsHigh, ...(slot.rpe !== undefined ? { rir: baseRir } : {}) } : undefined;
  // A swapped exercise is another exercise, so the range of the template is not its own (squat 5 to 8 is not leg
  // extension 5 to 8). The reps in reserve stay.
  const plan = swapTo ? (fromSlot?.rir !== undefined ? { rir: fromSlot.rir } : undefined) : fromSlot;
  const learned = usedBefore({ sessions: (related ? ownHistory : history)?.sessions ?? [], date: ctx.date, settings: ctx.settings, exercise });
  let rx: Prescription | undefined;
  let rxInput: Parameters<typeof prescribe>[0] | undefined;
  if (ctx.modelOn && history && history.sessions.length > 0) {
    const lastStrengthDate = lastDateBefore([...state.histories.values()].flatMap((h) => h.sessions.map((s) => s.date)), ctx.date);
    rxInput = {
      exercise,
      sessions: history.sessions,
      date: ctx.date,
      ...(lastStrengthDate ? { lastStrengthDate } : {}),
      ...(reentryForgeLighter(ctx.reentryWeeks, ctx.date, lastStrengthDate) ? { reentry: true } : {}),
      bodyKg: ctx.bodyKg,
      fatigueStart: state.fatigueStart,
      // An estimate from another gym or exercise makes no step up on a training from there.
      settings: gym?.start ? { ...ctx.settings, reckon: false } : ctx.settings,
      ...(tired && state.tiredNow ? { tired: state.tiredNow } : {}),
      warm: warmKind,
      ...(plan ? { plan } : {}),
      nearestOnMismatch: true,
    };
    rx = prescribe(rxInput);
  }

  // Dumbbells logged as the total of two: the weights are sums of two from the rack.
  const dumbbellTotal = rx?.dumbbellTotal ?? dumbbellTotalFor({ exercise, sessions: history?.sessions ?? [], date: ctx.date, settings: ctx.settings });
  const lastTop = last?.sets.filter(isWorkSet).filter((s) => s.reps > 0).sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0))[0];
  const lastFirst = last?.sets.filter(isWorkSet)[0];
  const weightsOf = (r: Prescription | undefined, reckon = ctx.settings.reckon) => {
    const program = r && targets ? programWeights(r, targets, exercise, ctx, lastTop?.weightKg, tired, warmKind, learned, dumbbellTotal, lastFirst, reckon) : undefined;
    const weights: (number | undefined)[] = [];
    for (let i = 0; i < setCount; i++) {
      const t = targets?.[i];
      weights.push(t ? (program?.weights[i] ?? (r ? r.sets[Math.min(i, r.sets.length - 1)].weightKg : (slot.targetWeightKg ?? lastTop?.weightKg))) : r ? r.sets[Math.min(i, r.sets.length - 1)].weightKg : (slot.targetWeightKg ?? lastTop?.weightKg));
    }
    return { program, weights };
  };
  const { program: fromProgram, weights: workWeights } = weightsOf(rx);
  // Warm-up from the prescription. Without one, from the work weight there is, else empty rows that fill in when set
  // 1 gets a weight.
  let warmups: WarmupSet[] = fromProgram?.warmups ?? rx?.warmups ?? [];
  let emptyWarmups: { share: number; reps: number }[] = [];
  if (!rx && ctx.modelOn && exercise) {
    const w0 = workWeights[0];
    if (w0 !== undefined) {
      const candidates = gymCandidates(exercise, ctx.settings.profile, { bodyKg: ctx.bodyKg, lastExternalKg: w0, usedKg: learned, stackWeights: ctx.settings.stackWeights, dumbbellTotal });
      if (candidates) warmups = warmupSets(ctx.settings, exercise, candidates, w0, undefined, warmKind, ctx.bodyKg, dumbbellTotal);
    } else {
      emptyWarmups = warmupShapes(ctx.settings, exercise, warmKind);
    }
  }
  // A heavy top set gets warm-up steps up to the jump: cold the full ladder, warm only the steps towards the top set.
  const firstAim = targets?.[0] ? { rir: targets[0].rir, failure: targets[0].failure } : { rir: rx?.sets[0]?.rir ?? baseRir };
  const hardTop = !!exercise && isCompound(exercise) && (!!firstAim.failure || firstAim.rir <= HARD_SET_MAX_RIR);
  // Steps to a heavy top set are never needless, so they are not muted.
  let topSteps = false;
  if (hardTop && ctx.modelOn && warmKind !== 'none' && workWeights[0] !== undefined) {
    const candidates = gymCandidates(exercise, ctx.settings.profile, { bodyKg: ctx.bodyKg, lastExternalKg: workWeights[0], usedKg: learned, stackWeights: ctx.settings.stackWeights, dumbbellTotal });
    const cold = warmKind === 'full';
    const made = candidates ? topSetWarmups(ctx.settings, exercise, candidates, workWeights[0], cold ? undefined : doneBefore(state, exercise), ctx.bodyKg, dumbbellTotal) : warmups;
    // Cold: the build-up stays when it already is a full ladder. Warm: the steps up to the jump.
    if (!cold || (warmups.length < TOP_SET_LADDER && made.length > warmups.length)) {
      warmups = made;
      emptyWarmups = [];
      topSteps = true;
    }
  }
  let rows: WorkoutRow[] = [];
  const firstWeight = workWeights[0];
  for (const [i, w] of warmups.entries()) {
    const target: RowTarget = { weightKg: w.weightKg, repsLow: w.reps, repsHigh: w.reps };
    rows.push({ id: `${slot.id}:w${i}`, kind: 'warmup', target, weightKg: w.weightKg, reps: w.reps, done: false, ...(firstWeight ? { share: w.weightKg / firstWeight } : {}) });
  }
  for (const [i, w] of emptyWarmups.entries()) {
    rows.push({ id: `${slot.id}:w${i}`, kind: 'warmup', target: { repsLow: w.reps, repsHigh: w.reps }, reps: w.reps, done: false, share: w.share });
  }
  const workRow = (r: Prescription | undefined, weightKg: number | undefined, i: number): { target: RowTarget; reps: number } => {
    let target: RowTarget;
    const t = targets?.[i];
    if (t) {
      target = { ...(weightKg !== undefined ? { weightKg } : {}), repsLow: t.repsLow, repsHigh: t.repsHigh, rir: t.rir, ...(t.failure ? { failure: true } : {}), ...(t.open ? { open: true } : {}) };
    } else if (r) {
      const s = r.sets[Math.min(i, r.sets.length - 1)];
      target = { weightKg: s.weightKg, repsLow: s.repsLow, repsHigh: s.repsHigh, rir: s.rir };
    } else {
      target = { weightKg, repsLow: base.repsLow, repsHigh: base.repsHigh, rir: baseRir };
    }
    let reps = target.failure ? target.repsLow : i === 0 && r && !targets ? r.targetReps : midReps(target);
    // With a program the row starts at what the model expects at this weight, never above it and not outside the
    // range, so that ticking is honest.
    if (t && r && !t.failure && target.weightKg !== undefined) {
      const load = loadFromExternal(exercise, target.weightKg, ctx.bodyKg, dumbbellTotal);
      if (load !== undefined) {
        const strength = ctx.settings.workSets === 'equal' ? r.strengthKg : r.strengthKg * fatigueFactor(aimsOf(targets!), 0, i, r.fatiguePerSet, r.fatigueAfterHard);
        reps = Math.min(reps, Math.max(t.repsLow, expectedReps(strength, load, t.rir)));
      }
    }
    return { target, reps };
  };
  for (let i = 0; i < setCount; i++) {
    const made = workRow(rx, workWeights[i], i);
    let target = made.target;
    const reps = made.reps;
    if (spot?.raised[i]) target = { ...target, spotter: true };
    rows.push({ id: `${slot.id}:s${i}`, kind: 'work', target, ...(target.weightKg !== undefined ? { weightKg: target.weightKg } : {}), reps, forgeReps: reps, ...(target.rir !== undefined && ctx.settings.rirPrefill === 'target' ? { rir: target.rir, rirAssumed: true } : {}), done: false });
  }
  // More hard sets for the same muscles than normal before this exercise make the first set a bit lighter. Only the
  // prescription changes; nothing is filled in here yet.
  const cross = rx && history ? crossFor(exercise, found.key, history, ctx, state) : undefined;
  let crossNote: string | undefined;
  let crossLighter = false;
  let crossed = false;
  const crossAdjust = (r: Prescription, weightKg: number | undefined, reps: number, target: RowTarget) =>
    cross && weightKg !== undefined
      ? adjustFirstSet({ weightKg, reps, target }, r.strengthKg, cross.factor, (kg) => loadFromExternal(exercise, kg, ctx.bodyKg, dumbbellTotal), gymCandidates(exercise, ctx.settings.profile, { bodyKg: ctx.bodyKg, lastExternalKg: weightKg, usedKg: learned, stackWeights: ctx.settings.stackWeights, dumbbellTotal }))
      : undefined;
  if (cross && rx) {
    const fi = rows.findIndex((r) => r.kind === 'work');
    const first = rows[fi];
    const made = first ? crossAdjust(rx, first.weightKg, first.reps ?? 0, first.target) : undefined;
    if (first && made && first.weightKg !== undefined) {
      crossed = true;
      const lighter = made.weightKg < first.weightKg - 1e-9;
      crossLighter = lighter;
      crossNote = crossLine(cross, { lighter, fewerReps: (first.reps ?? 0) - made.reps });
      rows[fi] = { ...first, weightKg: made.weightKg, target: { ...first.target, weightKg: made.weightKg }, reps: made.reps, forgeReps: made.reps };
      if (lighter) {
        // A later work set never gets heavier than the first. A warm-up set that is now too close to the work weight
        // goes away, and the rest follows the new weight.
        for (let k = fi + 1; k < rows.length; k++) {
          const r = rows[k];
          if (r.kind === 'work' && r.weightKg !== undefined && r.weightKg > made.weightKg) rows[k] = { ...r, weightKg: made.weightKg, target: { ...r.target, weightKg: made.weightKg } };
        }
        for (let k = fi - 1; k >= 0; k--) {
          const r = rows[k];
          if (r.kind !== 'warmup' || r.weightKg === undefined) continue;
          if (r.weightKg >= made.weightKg * 0.92) rows.splice(k, 1);
          else if (made.weightKg > 0) rows[k] = { ...r, share: r.weightKg / made.weightKg };
        }
      }
    }
  }
  // With a program only after the exercise before lowered the first set, which the later sets would not know.
  if (rx && (!targets || crossed)) {
    const first = rows.find((r) => r.kind === 'work');
    if (first) {
      rows = rows.map((r) => {
        if (r === first || r.kind !== 'work') return r;
        const reps = laterReps({ ...first, reps: first.reps ?? 0 }, { ...r, reps: r.reps ?? 0 }, exercise, ctx.bodyKg, dumbbellTotal, baseRir);
        return reps === r.reps ? r : { ...r, reps, forgeReps: reps };
      });
    }
  }
  // The measuring set, only with a prescription: without the model there is no estimate to name or to reckon with.
  const gymLine = gym && rx ? gymViewLine(gym) : undefined;
  if (gym?.measure && rx) {
    const fi = rows.findIndex((r) => r.kind === 'work');
    if (fi >= 0) rows[fi] = { ...rows[fi], measure: true };
  }
  // The light week comes after the prescription and the fatigue, and before everything that counts what will be done.
  if (ctx.light) rows = lightRows(rows, ctx.light);
  rows = firstWorkSets(rows, ctx.short?.[slot.id]);
  // The band of your last time is ready on the work sets.
  if (bandOn && exercise?.assist === 'band') rows = withLastBand(rows, last?.sets);
  // A warm-up set on a pattern that is already warm stays, muted. This must come before `noteWorked`, or this
  // exercise would be its own source.
  const warmSource = ctx.settings.warmupMuted && !topSteps && rows.some((r) => r.kind === 'warmup') ? warmAlready(exercise, warmKind, state.warm) : undefined;
  const warmFrom = warmSource?.name;
  if (warmFrom) rows = rows.map((r) => (r.kind === 'warmup' ? { ...r, warmAlready: true } : r));
  // The body part counts as warm only after an exercise that got warm-up sets. This comes after the adjusting above,
  // so that the next exercise sees the real work weight and warm-up sets.
  noteWorked(state.warm, exercise, rows.some((r) => r.kind === 'warmup'), { name, slot: slot.id });
  noteDone(state, exercise, rows);
  // The sets as they would have been without the step up, for "Terugzetten".
  let raise: WorkoutExercise['raise'];
  const raisedBy = fromProgram?.raised ?? rx?.raised;
  if (raisedBy && history) {
    // Fatigue between exercises can take part of the step away, or all of it: then the line says that instead.
    const firstKg = rows.find((r) => r.kind === 'work')?.weightKg;
    const stepLeft = crossLighter && firstKg !== undefined ? firstKg - raisedBy.fromKg : raisedBy.stepKg;
    const back = prescribe({ ...rxInput!, settings: { ...ctx.settings, reckon: false } });
    if (back) {
      const backProgram = targets ? programWeights(back, targets, exercise, { ...ctx, settings: { ...ctx.settings, reckon: false } }, lastTop?.weightKg, tired, warmKind, learned, dumbbellTotal, lastFirst, false) : undefined;
      // "Terugzetten" keeps the fatigue between exercises: the same adjustment on the first set, later sets never
      // heavier than that one, and the sentence in the reason that comes back.
      const backSets = weightsOf(back, false).weights.map((w, i) => {
        const made = workRow(back, w, i);
        return { rowId: `${slot.id}:s${i}`, ...(made.target.weightKg !== undefined ? { weightKg: made.target.weightKg } : {}), reps: made.reps, target: made.target };
      });
      let backNote: string | undefined;
      let backLighter = false;
      const b0 = backSets[0];
      const eased = b0 ? crossAdjust(back, b0.weightKg, b0.reps, b0.target) : undefined;
      if (b0 && eased && b0.weightKg !== undefined) {
        const lighter = eased.weightKg < b0.weightKg - 1e-9;
        backLighter = lighter;
        backNote = crossLine(cross!, { lighter, fewerReps: b0.reps - eased.reps });
        backSets[0] = { ...b0, weightKg: eased.weightKg, reps: eased.reps };
        for (let k = 1; k < backSets.length; k++) {
          const w = backSets[k].weightKg;
          if (w !== undefined && w > eased.weightKg) backSets[k] = { ...backSets[k], weightKg: eased.weightKg };
        }
      }
      const firstBack = backSets[0];
      if ((!targets || eased) && firstBack) {
        for (let k = 1; k < backSets.length; k++) backSets[k] = { ...backSets[k], reps: laterReps(firstBack, backSets[k], exercise, ctx.bodyKg, dumbbellTotal, baseRir) };
      }
      // In a light week "Terugzetten" puts the light sets back: the same rows, with fewer reps.
      const lightBack = ctx.light;
      const keptIds = new Set(rows.filter((r) => r.kind === 'work').map((r) => r.id));
      const backRows = lightBack ? backSets.filter((b) => keptIds.has(b.rowId)).map((b) => ({ ...b, reps: Math.max(1, b.reps - lightBack.rirExtra) })) : backSets;
      const backReason = backProgram?.differs ? `Je programma vraagt nu ${programLine(targets!)}.` : reasonBeside(back, backLighter, backRows[0]?.reps, exercise);
      // A program can give the first set its own weight, which is not the step of the prescription. Then the line
      // names the difference with last time, and there is nothing to offer when "Terugzetten" takes off nothing.
      const own = targets && !fromProgram?.raised;
      const load = (kg: number | undefined) => (kg === undefined ? undefined : loadFromExternal(exercise, kg, ctx.bodyKg, dumbbellTotal));
      const noStep = own && !((load(backSets[0]?.weightKg) ?? Infinity) < (load(firstKg) ?? -Infinity) - 1e-9);
      const stepShown = own && firstKg !== undefined ? Math.abs(firstKg - raisedBy.fromKg) : stepLeft;
      if (!noStep) raise = {
        line: crossNote && stepLeft <= 1e-6 ? crossNote : raisedText({ ...raisedBy, stepKg: stepShown }, exercise?.resistance === 'assisted_bodyweight'),
        reason: backNote ? (backReason ? `${backNote} ${backReason}` : backNote) : backReason,
        back: backRows.map(({ target: _t, ...b }) => {
          void _t;
          return b;
        }),
      };
    }
  }
  const repsHigh = rows.find((r) => r.kind === 'work')?.target.repsHigh;
  const programRest = targets?.find((x) => x.restSec !== undefined)?.restSec;
  const why = rx ? (fromProgram?.differs ? `Je programma vraagt nu ${programLine(targets!)}.` : related ? undefined : reasonBeside(rx, crossLighter, rows.find((r) => r.kind === 'work')?.reps, exercise)) : undefined;
  // A start from a related exercise has no last time, so the sentences about one stay away; `gymLine` tells it.
  // The warning is apart from the reason, because the reason hides behind an icon while the warning stays visible.
  const reason = crossNote ? (why ? `${crossNote} ${why}` : crossNote) : why;
  state.before?.push({ exercise, hard: expectedHard(hardPlanned(rows), loggedHard(history, ctx)) });
  return {
    slot: slot.id,
    exerciseId,
    name,
    known: !!exercise,
    rows,
    ...(learned && learned.length > 0 ? { usedKg: [...new Set(learned)] } : {}),
    ...(reason ? { reason } : {}),
    ...(rx?.notice && !related ? { notice: rx.notice } : {}),
    ...(last ? { previous: last.sets } : {}),
    trainings: ownHistory?.sessions.filter((s) => s.date < ctx.date).length ?? 0,
    ...(gymLine ? { gymLine } : {}),
    restSec: ctx.settings.restSeconds[exerciseId] ?? programRest ?? restFor(exerciseId, exercise, repsHigh, ctx.settings.restSeconds, ctx.settings.restLength),
    timed: false,
    ...(dumbbellTotal ? { dumbbellTotal } : {}),
    // With fatigue between exercises the reckoning in the training uses the adjusted strength, until a set goes
    // differently than asked.
    ...(rx ? { fatiguePerSet: rx.fatiguePerSet, fatigueAfterHard: rx.fatigueAfterHard, strengthKg: cross && crossNote ? rx.strengthKg * cross.factor : rx.strengthKg } : {}),
    ...(raise ? { raise } : {}),
    ...(swapTo ? { swappedFrom: cleanExerciseName(slot.exerciseName) } : {}),
    ...(warmSource ? { warmFrom: warmSource.name, ...(warmSource.slot ? { warmFromSlot: warmSource.slot } : {}) } : {}),
  };
}

// "Eerste set iets lichter" by fatigue between exercises, next to "zelfde gewicht" or "een stap zwaarder", says two
// things about one weight. Then only a reason that goes down too, or starts again after a pause, stays.
// "Probeer weer 10 te halen" stays only when the first set asks that number: a light week, a program or fatigue
// between exercises can change it after the sentence was written.
function reasonBeside(rx: Prescription, lighter: boolean, firstReps: number | undefined, exercise: Exercise | undefined): string | undefined {
  if (lighter && rx.kind !== 'down' && rx.kind !== 'two_under' && rx.kind !== 'pause') return undefined;
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  return rx.repsNamed && firstReps !== rx.targetReps ? gymWeightsText.sentence.same(assisted) : rx.reason;
}

// The reserve the plan asks for, else the default.
function fromSlotRir(targets: SetTarget[] | undefined, baseRir: number): number {
  const t = targets?.find((x) => !x.failure);
  return t ? t.rir : baseRir;
}

// What each set of a program asks, for the fatigue after a hard top set.
const aimsOf = (targets: SetTarget[]): SetAim[] => targets.map((t) => ({ rir: t.rir, ...(t.failure ? { failure: true } : {}) }));

// The weight per set when a program asks for its own range and RIR per set: the heaviest weight at which the
// estimated strength, a little tired per earlier set, still gives the bottom of the range with the asked reps left. A
// set that asks the same as Forge keeps the weight of Forge, with its limits per training. When the first set of last
// time went far enough over the top of its range with a RIR you did not fill in, it goes at least one step up
// (`assumedRaise`).
function programWeights(rx: Prescription, targets: SetTarget[], exercise: Exercise | undefined, ctx: PlanContext, lastWeightKg: number | undefined, tired: boolean, warm: WarmKind, usedKg?: number[], dumbbellTotal?: boolean, lastFirst?: SetLog, reckon = ctx.settings.reckon): { weights: number[]; warmups: WarmupSet[]; differs: boolean; raised?: NonNullable<Prescription['raised']> } | undefined {
  const candidates = gymCandidates(exercise, ctx.settings.profile, { bodyKg: ctx.bodyKg, lastExternalKg: lastWeightKg, usedKg, stackWeights: ctx.settings.stackWeights, dumbbellTotal });
  if (!candidates) return undefined;
  let differs = false;
  let raised: NonNullable<Prescription['raised']> | undefined;
  const aims = aimsOf(targets);
  const weights = targets.map((t, i) => {
    // Only where no hard top set came before: after one the back-off sets count with the extra drop, which the sets
    // of the plain prescription do not know.
    const afterTop = aims.slice(0, i).some((a, j) => isHardPair(a, aims[j + 1]));
    if (t.repsLow === rx.range.low && t.repsHigh === rx.range.high && t.rir === rx.range.rir && !t.failure && !afterTop) return rx.sets[Math.min(i, rx.sets.length - 1)].weightKg;
    differs = true;
    const strength = ctx.settings.workSets === 'equal' ? rx.strengthKg : rx.strengthKg * fatigueFactor(aimsOf(targets), 0, i, rx.fatiguePerSet, rx.fatigueAfterHard);
    const need = Math.max(1, t.repsLow - (tired ? 1 : 0));
    let idx = 0;
    for (let j = candidates.length - 1; j >= 0; j--) {
      if (expectedReps(strength, candidates[j].loadKg, t.rir) >= need) {
        idx = j;
        break;
      }
    }
    if (i === 0 && reckon && !tired && ctx.settings.progression !== 'reps_first' && lastFirst?.weightKg !== undefined && assumedRaise(lastFirst, t)) {
      const at = candidates.findIndex((c) => Math.abs(c.externalKg - lastFirst.weightKg!) < 1e-6);
      if (at >= 0 && idx <= at && at + 1 < candidates.length) {
        idx = at + 1;
        raised = { fromKg: candidates[at].externalKg, stepKg: Math.abs(candidates[idx].externalKg - candidates[at].externalKg), reps: lastFirst.reps };
      }
    }
    return candidates[idx].externalKg;
  });
  const warmups = differs ? warmupSets(ctx.settings, exercise, candidates, weights[0], rx.strengthKg, warm, ctx.bodyKg, dumbbellTotal) : rx.warmups;
  return { weights, warmups, differs, ...(raised ? { raised } : {}) };
}

export function planWorkout(slots: ExercisePrescription[], ctx: PlanContext): WorkoutExercise[] {
  const state = planState(ctx);
  if (!ctx.ease) return slots.map((slot) => planExercise(slot, ctx, state));
  // "Lichter" is the same training with prescriptions that ask more reserve; after that the model reckons as always.
  const eased = easeSlots(slots, ctx.ease.how);
  const raised = new Set(eased.raised);
  const line = easeExerciseReason(ctx.ease.how === 'extra' ? EASE_RIR_EXTRA : EASE_RIR, ctx.ease.because);
  return eased.slots.map((slot) => {
    const ex = planExercise(slot, ctx, state);
    return raised.has(slot.id) ? { ...ex, reason: ex.reason ? `${line} ${ex.reason}` : line } : ex;
  });
}
