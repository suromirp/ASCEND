// A machine is an exercise in a gym, because its numbers mean something else in another gym (decision
// 2026-12-12-machines-per-gym.md). The prescription reads only the trainings of the active gym; `gymView`
// says when another gym helps.
// Own weight and way of loading count only forward: a log reads the rule of its own day.

import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import { exerciseKey } from '../program/strengthHistory';
import { effectiveStrengthData } from './exerciseCorrection';
import { effectiveGymProfileId } from './gymCorrection';
import { gymWeightsText } from '../../../text/gymWeights';
import { kgLabel } from '../../../utils/kg';
import { r2 } from '../../../utils/round';
import { countsForProfile } from './machineWeights';
import { scaledSession } from '../program/strengthModel/scaledSession';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { strengthPoints, strengthRatio } from '../program/strengthRatio';
import { isOneTotal, loadFactor, machineSetupOf, MACHINE_SETUP_LIMITS, type GymProfile, type MachineLoading, type MachineSetup } from '../program/strengthSettings/gymProfile';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { ResolvedStrengthSettings, StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';

/** A weight that means something else per gym. A bar, dumbbells and body weight are the same everywhere. */
export function gymBound(exercise: Exercise | undefined): boolean {
  const r = exercise?.resistance;
  return r === 'cable' || r === 'machine_stack' || r === 'machine_plates';
}

export const hasMachineSetup = (exercise: Exercise | undefined): boolean => exercise?.resistance === 'machine_plates';

// The last rule with `since` up to and including `date`.
export function setupAt(profile: GymProfile | undefined, exerciseId: string, date: string): MachineSetup | undefined {
  const list = profile?.exerciseMachine?.[exerciseId];
  if (!list) return undefined;
  let at: MachineSetup | undefined;
  for (const s of list) if (s.since <= date) at = s;
  return at;
}

/** The newest rule, also when it starts only today. */
export function currentSetup(profile: GymProfile | undefined, exerciseId: string): MachineSetup | undefined {
  return profile?.exerciseMachine?.[exerciseId]?.at(-1);
}

/** Only forward: older rules stay, one per day. */
export function withMachineSetup(profile: GymProfile, exerciseId: string, setup: MachineSetup): GymProfile {
  const before = (profile.exerciseMachine?.[exerciseId] ?? []).filter((s) => s.since !== setup.since);
  return { ...profile, exerciseMachine: { ...(profile.exerciseMachine ?? {}), [exerciseId]: [...before, setup].sort((a, b) => a.since.localeCompare(b.since)) } };
}

const sameNumbers = (a: MachineSetup | undefined, b: MachineSetup | undefined): boolean => loadFactor(a) === loadFactor(b) && (a?.baseKg ?? 0) === (b?.baseKg ?? 0);

const hasWork = (s: SessionInput): boolean => s.sets.some((x) => (x.kind ?? 'work') === 'work' && (x.weightKg ?? 0) > 0 && x.reps > 0);

export interface GymView<S extends SessionInput> {
  // What the prescription reads, in the numbers of this machine in the active gym.
  sessions: S[];
  // Only trainings of the active gym and logs without a gym: for the previous set and the number of trainings.
  own: S[];
  // A starting estimate from another gym, minus the margin.
  start?: { fromName: string; marginPct: number };
  // Newer work from another gym, converted with your own ratio.
  converted?: { fromName: string; ratio: number; pairs: number };
  // Newer work from another gym that does not count, because there are too few pairs for a ratio.
  ignored?: { fromName: string };
  // The first work set is a measuring set: after a starting estimate or a new way of loading.
  measure?: true;
}

export const OTHER_GYM_NAME = 'een andere sportschool';

export function gymView<S extends SessionInput>(input: { exercise: Exercise | undefined; sessions: S[]; date: string; settings: Pick<ResolvedStrengthSettings, 'profile' | 'profiles' | 'gymMarginPct' | 'estimateUpTo'> }): GymView<S> {
  const { exercise, sessions, date, settings } = input;
  const active = settings.profile;
  const exId = exercise?.id;
  const setups = exId ? active.exerciseMachine?.[exId] : undefined;
  const foreign = sessions.some((s) => !countsForProfile(s.gymProfileId, active.id));
  if (!exercise || !exId || !gymBound(exercise) || (!foreign && !setups)) return { sessions, own: sessions };
  const profileOf = (id: string | undefined): GymProfile | undefined => (id === undefined ? active : settings.profiles.find((p) => p.id === id));
  const factorAt = (p: GymProfile | undefined, d: string) => (hasMachineSetup(exercise) ? loadFactor(setupAt(p, exId, d)) : 1);
  const now = hasMachineSetup(exercise) ? loadFactor(currentSetup(active, exId)) : 1;
  // An own training in the numbers of now: from the way of loading of its day to the current one.
  const own = sessions.filter((s) => countsForProfile(s.gymProfileId, active.id)).map((s) => scaledSession(s, factorAt(active, s.date) / now));
  const before = (list: SessionInput[]) => list.filter((s) => s.date < date && hasWork(s));
  const ownBefore = before(own);
  const lastOwn = ownBefore.reduce<string | undefined>((m, s) => (m === undefined || s.date > m ? s.date : m), undefined);
  // The other gym with the newest training; a deleted gym counts as another one.
  let otherId: string | undefined;
  let otherLast: string | undefined;
  for (const s of sessions) {
    if (countsForProfile(s.gymProfileId, active.id) || s.date >= date || !hasWork(s)) continue;
    if (otherLast === undefined || s.date > otherLast) {
      otherLast = s.date;
      otherId = s.gymProfileId;
    }
  }
  const otherProfile = profileOf(otherId);
  const fromName = otherProfile?.name ?? OTHER_GYM_NAME;
  // As load, with the way of loading of its day in that gym.
  const otherLoad = sessions.filter((s) => otherId !== undefined && s.gymProfileId === otherId).map((s) => scaledSession(s, factorAt(otherProfile, s.date)));
  // Hanging the plates anywhere leaves the total what it was, so that alone asks for no measuring set.
  const newSetup = !!lastOwn && !sameNumbers(currentSetup(active, exId), setupAt(active, exId, lastOwn));

  if (lastOwn) {
    if (otherLast && otherLast > lastOwn) {
      const ctx = { exercise, maxToFailure: settings.estimateUpTo };
      const r = strengthRatio(strengthPoints(before(otherLoad), ctx), strengthPoints(ownBefore.map((s) => scaledSession(s, now)), ctx));
      if (r) {
        const merged = [...own, ...otherLoad.map((s) => scaledSession(s, r.ratio / now))].sort((a, b) => a.date.localeCompare(b.date));
        return { sessions: merged, own, converted: { fromName, ratio: r.ratio, pairs: r.pairs }, ...(newSetup ? { measure: true as const } : {}) };
      }
    }
    const ignored = otherLast && otherLast > lastOwn ? { ignored: { fromName } } : {};
    return { sessions: own, own, ...ignored, ...(newSetup ? { measure: true as const } : {}) };
  }
  if (otherLast) {
    const keep = 1 - settings.gymMarginPct / 100;
    return { sessions: otherLoad.map((s) => scaledSession(s, keep / now)), own, start: { fromName, marginPct: settings.gymMarginPct }, measure: true };
  }
  return { sessions: own, own };
}

export function gymViewLine(view: Pick<GymView<SessionInput>, 'start' | 'converted' | 'ignored' | 'measure'>): string | undefined {
  const measure = 'Set 1 is een meetset: zeg na de set hoeveel je over had, dan rekent Forge de rest om.';
  if (view.start) {
    const est = view.start.marginPct > 0 ? `Schatting uit ${view.start.fromName}, ${view.start.marginPct} procent lichter.` : `Schatting uit ${view.start.fromName}.`;
    return `${est} ${measure}`;
  }
  const conv = view.converted
    ? `Omgerekend met je trainingen in ${view.converted.fromName}.`
    : view.ignored
      ? `Je trainde later in ${view.ignored.fromName}. Er zijn te weinig trainingen in beide om om te rekenen, dus Forge gebruikt alleen je trainingen hier.`
      : undefined;
  if (view.measure) return conv ? `${conv} ${measure}` : `Toestel anders ingesteld. ${measure}`;
  return conv;
}

export function machineSetupSub(profile: GymProfile, exerciseId: string): string {
  const s = currentSetup(profile, exerciseId);
  const text = gymWeightsText.loading.menu;
  return text.line(text[s?.loading ?? 'total'], s?.baseKg === undefined ? undefined : kgLabel(s.baseKg, 2));
}

// Reads "4,5" and "4.5". Undefined when empty, NaN when it is not a number.
export function readKg(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Whether what is written down for this machine is, or comes back as, the weight of one side. */
export function writesPerSide(profile: GymProfile | undefined, exerciseId: string): boolean {
  const now = currentSetup(profile, exerciseId);
  return now?.loading === 'per_side' || now?.twoSides === 'per_side';
}

/**
 * A way of loading holds for a whole day. Between one side and a total a number counts half or double, so once a set of
 * the exercise is ticked the switch waits for the next training; between two sides and one total it stays free.
 */
export const loadingHeld = (profile: GymProfile | undefined, exerciseId: string, ticked: boolean): boolean => ticked && writesPerSide(profile, exerciseId);

/** Whether a saved training of that day in this gym (or without a gym) already has a work set of the exercise. */
export function writtenThatDay(logs: SessionLog[], exerciseId: string, date: string, gymId: string): boolean {
  return logs.some((log) =>
    log.completedDate === date
    && (effectiveGymProfileId(log) ?? gymId) === gymId
    && (effectiveStrengthData(log) ?? []).some((e) => exerciseKey(e.exerciseId, e.exerciseName).key === exerciseId && e.sets.some((x) => (x.kind ?? 'work') === 'work' && (x.weightKg ?? 0) > 0)));
}

/** Empty is allowed. The own weight of both sides together may be twice that of one side. */
export const baseKgMax = (bothSides: boolean): number => MACHINE_SETUP_LIMITS.maxBaseKg * (bothSides ? 2 : 1);
export const baseKgBad = (kg: number | undefined, max = baseKgMax(false)): boolean => kg !== undefined && (Number.isNaN(kg) || kg <= 0 || kg > max);

export function withSavedMachineSetup(model: StrengthSettings | undefined, profile: GymProfile, exerciseId: string, input: { today: string; kg: number | undefined; loading: MachineLoading; twoSides?: MachineSetup['twoSides'] }): StrengthSettings {
  const setup: MachineSetup = {
    since: input.today,
    ...(input.kg !== undefined ? { baseKg: Math.round(input.kg * 100) / 100 } : {}),
    ...(input.loading !== 'total' ? { loading: input.loading } : {}),
    ...(input.loading === 'one_total' && input.twoSides ? { twoSides: input.twoSides } : {}),
  };
  const nextProfile = withMachineSetup(profile, exerciseId, setup);
  const base = model ?? {};
  const profiles = (base.profiles ?? [profile]).map((p) => (p.id === profile.id ? nextProfile : p));
  return normalizeStrengthSettings({ ...base, profiles, activeProfileId: profile.id }) ?? {};
}

/** The own weight in the number after a switch between two sides and one total: of one side, or of the machine. */
export function baseAfterSwitch(kg: number | undefined, twoSides: MachineSetup['twoSides'], oneTotal: boolean): number | undefined {
  if (kg === undefined || twoSides !== 'per_side') return kg;
  return r2(oneTotal ? kg * 2 : kg / 2);
}

const sameSetup = (a: MachineSetup | undefined, b: MachineSetup): boolean => sameNumbers(a, b) && (a?.loading ?? 'total') === (b.loading ?? 'total') && a?.twoSides === b.twoSides;

/**
 * The switch "2 kanten" or "Totaal" of the number pad, from today. Back to two sides gives what stood there: the total
 * of both, or one side. Switching back on the same day leaves no entry behind. Undefined when the gym is gone.
 */
export function withPlateLoading(model: StrengthSettings | undefined, gymId: string, exerciseId: string, input: { today: string; oneTotal: boolean }): StrengthSettings | undefined {
  const { profiles } = resolveStrengthSettings(model);
  const profile = profiles.find((p) => p.id === gymId);
  if (!profile) return undefined;
  const now = machineSetupOf(profile, exerciseId);
  if (isOneTotal(now) === input.oneTotal) return model ?? {};
  const twoSides = input.oneTotal ? (now?.loading === 'per_side' ? 'per_side' : undefined) : now?.twoSides;
  const baseKg = baseAfterSwitch(now?.baseKg, twoSides, input.oneTotal);
  const loading = input.oneTotal ? 'one_total' : twoSides;
  // An entry of a later day (a phone that crossed a time zone) would stay the newest one.
  const since = now && now.since > input.today ? now.since : input.today;
  const setup: MachineSetup = { since, ...(baseKg !== undefined ? { baseKg } : {}), ...(loading ? { loading } : {}), ...(input.oneTotal && twoSides ? { twoSides } : {}) };
  const before = (profile.exerciseMachine?.[exerciseId] ?? []).filter((s) => s.since !== since);
  const next = sameSetup(before.at(-1), setup)
    ? { ...profile, exerciseMachine: { ...profile.exerciseMachine, [exerciseId]: before } }
    : withMachineSetup(profile, exerciseId, setup);
  return normalizeStrengthSettings({ ...model, profiles: profiles.map((p) => (p.id === gymId ? next : p)), activeProfileId: model?.activeProfileId ?? gymId }) ?? {};
}
