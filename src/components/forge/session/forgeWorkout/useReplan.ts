// Planning the open training again: with or without "Lichter", after stopping the calm restart or the build-up, and
// for another gym. A ticked set always stays.

import { useLayoutEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { planWithExtras } from '../../../../engine/forge/session/sessionExtras';
import { pairsOf } from '../../../../engine/forge/session/superset';
import { isCalibrationRow, syncCalibrationFor } from '../../../../engine/forge/session/calibration';
import { activeRow, type RowRef } from '../../../../engine/forge/session/forgeInput';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { PlanContext } from '../../../../engine/forge/session/forgeWorkout/planState';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings, ResolvedStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { timeLimit, TimeoutError, withTimeout } from '../../../../utils/withTimeout';
import { easeBecause } from '../../../../engine/body/legDayEase';
import { spotterEvents, type ForgeCause } from '../../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../../models/forgeLog';
import { makeId } from '../../../../utils/id';
import { freshWithSwaps, gymSwitchLine, keptLine, regymOpen, regymWorkout, yoursAtSwitch } from '../../../../engine/forge/exercises/gymSwitch';
import { gearChanges, gearSlots, regearWorkout, type GearChange, type GymGear } from '../../../../engine/forge/exercises/gymGear';
import { gymBound } from '../../../../engine/forge/exercises/gymDevice';
import { withProfile } from '../../../../engine/forge/program/strengthSettings/strengthSettingsChange';
import { stillTicked, weightsOfWorkout } from '../../../../engine/forge/exercises/gymWeightMove';
import { useGymWeightMove, type MovedTraining } from '../../exercises/useGymWeightMove';
import { useLearnedWeightsIo } from '../../exercises/useLearnedWeights';
import { savePlateLoadingNow } from '../../../../storage/forge/learnedWeights';
import { todayISO } from '../../../../utils/dates';
import { allSetsOn, useForgeStop, useRestartStop } from '../useRestartStop';
import { withRampFull } from '../../../../engine/forge/program/strengthRamp';
import type { AppData } from '../../../../state/appDataTypes';
import type { SessionContent } from './useSessionContent';
import type { WorkoutPlan } from './useWorkoutPlan';
import type { ForgeHints } from './useForgeHints';

// How long storing another gym or another stop may take before the training says so.
const GYM_SAVE_MS = 8000;
// The write may still land after the time limit, and "Afronden" writes the gym that is active then into the log.
const GYM_SAVE_SLOW = 'Opslaan duurt langer dan verwacht. Kijk voor je afrondt of je sportschool klopt: die komt in je log.';
const SETUP_SAVE_SLOW = 'Opslaan duurt langer dan verwacht. Kijk zo of je toestel goed staat. Zo niet, probeer het nog eens.';

export type GearSaved = GearChange[] | 'slow' | 'failed';

interface ReplanDeps {
  session: SessionContent;
  planned: WorkoutPlan;
  hints: ForgeHints;
  workout: WorkoutExercise[];
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  forgeLog: ForgeEvent[];
  setForgeLog: Dispatch<SetStateAction<ForgeEvent[]>>;
  activeRef: RowRef | undefined;
  setActiveRef: (ref: RowRef | undefined) => void;
  setFolded: Dispatch<SetStateAction<Record<string, boolean>>>;
  markCause: (why: ForgeCause) => void;
  baseRef: MutableRefObject<{ key: string; ex: WorkoutExercise } | null>;
  started: boolean;
  readOnly: boolean;
  date: string;
  strategyId: string | undefined;
  strength: ResolvedStrengthSettings;
  settings: AppData['settings'];
  updateSettings: AppData['updateSettings'];
}

export function useReplan({ session, planned, hints, workout, setWorkout, forgeLog, setForgeLog, activeRef, setActiveRef, setFolded, markCause, baseRef, started, readOnly, date, strategyId, strength, settings, updateSettings }: ReplanDeps) {
  const { slots, sessionExtras, calAccepted } = session;
  const { baseCtx, setBaseCtx, withoutLight, legEase, easeHow, easeOn, setEaseOn, easeReasons, calInput } = planned;
  const { setLighter, setHeavier, setRaised, setRaiseOff, setFellBack, setNoFit, setHeavyTip } = hints;

  // Saving takes a moment, in which you can tick or change a set. So everything after it reads the training of then.
  const latest = useRef({ workout, started, forgeLog });
  useLayoutEffect(() => {
    latest.current = { workout, started, forgeLog };
  });

  // The sets you took away; `gymSwitch.ts` ignores one that is back.
  const removedIds = () => latest.current.forgeLog.filter((e) => e.kind === 'weggehaald').map((e) => e.rowId);

  // The plan of `base` with the machines you swapped to, for another gym or setup.
  const planOfGym = (base: PlanContext, on: boolean, now: WorkoutExercise[]) => {
    const ctx = { ...base, ...(on ? { ease: { how: easeHow, because: easeBecause(legEase.state?.signals.reasons ?? easeReasons) } } : {}) };
    return freshWithSwaps(now, planWithExtras(slots, sessionExtras, ctx, pairsOf(now)), planned.sessionSlots, ctx);
  };
  const reckonOf = ({ settings: s, bodyKg }: PlanContext) => ({ bodyKg, profile: s.profile, workSets: s.workSets, maxToFailure: s.estimateUpTo, stackWeights: s.stackWeights, on: s.enabled && s.reckon });

  // A weight you are typing goes on from the rows of the new gym (useForgeDock.ts#changeValue).
  const regymTyping = (plan: WorkoutExercise[], base: PlanContext) => {
    const typing = baseRef.current;
    if (!typing) return;
    const ex = regymWorkout([typing.ex], plan, removedIds(), reckonOf(base)).workout[0];
    // Another gym can have fewer warm-up sets. Without the row you type in, the typing starts from the rows on the screen.
    baseRef.current = ex.rows.some((r) => typing.key.startsWith(`${ex.slot}:${r.id}:`)) ? { ...typing, ex } : null;
  };

  // Plans again with or without "Lichter", only while nothing is ticked. `base` is another context, for example after
  // stopping the calm restart. `keepOwn` is for another gym or setup: sets you changed, added or removed stay.
  function replan(on: boolean, base: PlanContext = baseCtx, keepOwn = false) {
    const now = latest.current.workout;
    const gone = removedIds();
    const because = easeBecause(legEase.state?.signals.reasons ?? easeReasons);
    const fresh = keepOwn ? planOfGym(base, on, now) : planWithExtras(slots, sessionExtras, { ...base, ...(on ? { ease: { how: easeHow, because } } : {}) }, pairsOf(now));
    const own = keepOwn ? regymOpen(now, fresh, gone, reckonOf(base)) : undefined;
    if (own) regymTyping(fresh, base);
    // What you changed keeps its sets, but not a weight the other gym does not have.
    const plan = own ? regearWorkout(own.workout, fresh, gone, baseCtx.settings.profile, reckonOf(base), gymBound) : fresh;
    // What you changed stays in the course too, for the exercises that kept something of yours.
    const ownIds = new Set(own ? now.filter((c) => fresh.some((f) => f.slot === c.slot && yoursAtSwitch(c, f, gone))).map((c) => c.exerciseId) : []);
    // The calibration set follows the new state: a lighter training gets none, and going back brings it back unless
    // you took it away yourself, which the course remembers.
    const removed = latest.current.forgeLog.filter((e) => (e.kind === 'weggehaald' && isCalibrationRow({ id: e.rowId })) || (e.kind !== 'spotter' && ownIds.has(e.exerciseId)));
    const synced = readOnly ? { workout: plan, log: [] } : syncCalibrationFor(plan, [...spotterEvents(plan, Date.now(), () => makeId('fe')), ...removed], calInput(on, calAccepted), Date.now(), () => makeId('fe'));
    const next = synced.workout;
    setEaseOn(on);
    markCause({ kind: 'negeer' });
    setWorkout(next);
    if (!readOnly) setForgeLog(synced.log);
    setLighter({});
    setHeavier({});
    setRaised({});
    setRaiseOff({});
    setFellBack({});
    setNoFit({});
    setHeavyTip({});
    setActiveRef(activeRow(next));
    setFolded({});
    return own ? keptLine(now, own.kept) : '';
  }
  // The hook calls this only after saving, with the state of the last render. When something was ticked meanwhile,
  // `canReplan` is false and every ticked set stays.
  const lightStop = { restart: !!baseCtx.light?.restart, blockId: strategyId ?? '', program: baseCtx.program };
  const restartStop = useRestartStop(date, started, (canReplan) => {
    const next = withoutLight(allSetsOn(settings.strengthModel, date, lightStop));
    if (canReplan) replan(easeOn, next);
  }, lightStop);
  // The gym in the training. Save first, with a time limit; then the training reckons again with the new state.
  const [gymOpen, setGymOpen] = useState(false);
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [gymNote, setGymNote] = useState<string | undefined>();
  const [gymInfo, setGymInfo] = useState<string | undefined>();
  // The sets ticked before a switch left their machine weights with the gym that was active then.
  const [movedTraining, setMovedTraining] = useState<MovedTraining | undefined>();
  const gymMove = useGymWeightMove(movedTraining, movedTraining && stillTicked(movedTraining.training, workout));
  // Switching is also possible after some sets: what you did stays, what is still open reckons again with the new
  // gym, and "Afronden" writes the gym that is active then into the log.
  // `stored` is what stands in the storage after this save, so also what another save changed while this one waited.
  const saved = (stored: StrengthSettings, switched: boolean) => {
    const base = { ...baseCtx, settings: resolveStrengthSettings(stored) };
    const to = switched ? base.settings.profile : undefined;
    // The gym this training reckoned with until now: the same switch can land twice, after a second tap.
    const fromId = baseCtx.settings.profile.id;
    if (!latest.current.started) {
      if (to) setMovedTraining(undefined);
      setBaseCtx(base);
      const kept = replan(easeOn, base, true);
      if (kept) setGymInfo(kept);
      return;
    }
    if (!to || to.id === fromId || readOnly) return;
    setBaseCtx(base);
    const now = latest.current.workout;
    const plan = planOfGym(base, easeOn, now);
    const gone = removedIds();
    const keptSlots = regymWorkout(now, plan, gone).kept;
    regymTyping(plan, base);
    markCause({ kind: 'negeer' });
    const from = baseCtx.settings.profile;
    setWorkout((cur) => regearWorkout(regymWorkout(cur, plan, gone, reckonOf(base)).workout, plan, gone, from, reckonOf(base), gymBound));
    setLighter({});
    setHeavier({});
    setRaised({});
    setRaiseOff({});
    setFellBack({});
    setNoFit({});
    setHeavyTip({});
    setMovedTraining((was) => {
      const fromIds = [...new Set([...(was?.change.fromIds ?? []), fromId])];
      return { training: weightsOfWorkout(now), change: { fromIds, toId: to.id, ...(fromIds.includes(to.id) ? { onlyMissing: true } : {}) } };
    });
    setGymInfo([gymSwitchLine(true, to.name), keptLine(now, keptSlots)].filter(Boolean).join(' '));
  };
  // A save can land long after the tap, so it reckons with the training of then and not with the one of the tap.
  const onSaved = useRef(saved);
  useLayoutEffect(() => {
    onSaved.current = saved;
  });
  const tries = useRef(0);
  const applyStrength = (next: StrengthSettings, fail: string, to?: { id: string; name: string }) => {
    setGymNote(undefined);
    setGymInfo(undefined);
    const mine = ++tries.current;
    // Every save that lands counts, also after the time limit; the note belongs to the last try.
    const note = (text: string | undefined) => { if (tries.current === mine) setGymNote(text); };
    const saving = updateSettings({ strengthModel: next }).then((settingsNow) => {
      note(undefined);
      onSaved.current(settingsNow.strengthModel ?? next, !!to);
    });
    withTimeout(saving, GYM_SAVE_MS, 'Opslaan').catch((err) => {
      if (!(err instanceof TimeoutError)) return note(fail);
      note(to ? GYM_SAVE_SLOW : SETUP_SAVE_SLOW);
      saving.catch(() => note(fail));
    });
  };
  const switchGym = (id: string) => applyStrength(normalizeStrengthSettings({ ...settings.strengthModel, activeProfileId: id }) ?? {}, 'Wisselen lukte niet. Probeer het opnieuw.', strength.profiles.find((p) => p.id === id));
  // The dumbbells, bars and plates, corrected from the training. What you did stays; the exercises that use them reckon
  // again, and the sheet shows which weights moved.
  const geared = (stored: StrengthSettings): GearChange[] => {
    const base = { ...baseCtx, settings: resolveStrengthSettings(stored) };
    setBaseCtx(base);
    const from = baseCtx.settings.profile;
    const now = latest.current.workout;
    const fresh = planOfGym(base, easeOn, now);
    const gone = removedIds();
    const regear = (list: WorkoutExercise[]) => regearWorkout(list, fresh, gone, from, reckonOf(base));
    const next = regear(now);
    // A tip can still name a weight that is gone while no set moved. What you put back yourself (`raiseOff`) stays.
    const touched = gearSlots(now, from, base.settings.profile);
    if (touched.size === 0) return [];
    if (baseRef.current && touched.has(baseRef.current.ex.slot)) baseRef.current = null;
    markCause({ kind: 'negeer' });
    setWorkout(regear);
    const without = (slots: Set<string>) => <T,>(hint: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(hint).filter(([slot]) => !slots.has(slot)));
    const others = without(touched);
    setLighter(others);
    setHeavier(others);
    // A step up Forge made keeps its line and its way back, as long as the sets are still the same.
    const moved = new Set(next.filter((e, i) => e !== now[i]).map((e) => e.slot));
    setRaised(without(moved));
    setFellBack(without(moved));
    setNoFit(others);
    setHeavyTip(others);
    // Another plan can have fewer warm-up sets than the one whose set was next.
    if (!next.some((e) => e.slot === activeRef?.slot && e.rows.some((r) => r.id === activeRef.rowId))) setActiveRef(activeRow(next));
    return gearChanges(now, next);
  };
  const onGeared = useRef(geared);
  useLayoutEffect(() => {
    onGeared.current = geared;
  });
  /** A save that lands after the time limit still counts for the training. */
  const saveGear = async (patch: Partial<GymGear>): Promise<GearSaved> => {
    const next = normalizeStrengthSettings(withProfile(settings.strengthModel, patch)) ?? {};
    const saving = updateSettings({ strengthModel: next }).then((settingsNow) => onGeared.current(settingsNow.strengthModel ?? next));
    try {
      return await timeLimit(saving, GYM_SAVE_MS).result;
    } catch {
      return 'failed';
    }
  };
  // "2 kanten" or "Totaal" in the number pad. No number on the screen moves: only what is planned from here on, such as a
  // swap, follows the new way.
  const io = useLearnedWeightsIo();
  const loadPlates = async (exerciseId: string, oneTotal: boolean): Promise<boolean> => {
    const saved = await savePlateLoadingNow({ gymId: strength.profile.id, exerciseId, oneTotal, today: todayISO() }, io);
    if (saved.kind !== 'saved') return false;
    const { profile, profiles } = resolveStrengthSettings(saved.settings);
    setBaseCtx((c) => ({ ...c, settings: { ...c.settings, profile, profiles } }));
    return true;
  };
  // "Deze week volle volume" marks this week and reckons again with all your sets, only while nothing is ticked.
  const rampFull = useForgeStop(started, (m) => withRampFull(m, strategyId ?? '', date), (canReplan) => {
    const { ramp: _gone, rampSets: _goneSets, ...rest } = baseCtx;
    void _gone;
    void _goneSets;
    setBaseCtx(rest);
    if (canReplan) replan(easeOn, rest);
  });

  return { replan, restartStop, gymOpen, setGymOpen, setupFor, setSetupFor, gymNote, gymInfo, gymMove, applyStrength, switchGym, saveGear, loadPlates, rampFull };
}
