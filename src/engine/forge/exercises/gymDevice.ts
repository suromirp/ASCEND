// A machine is an exercise in a gym, because its numbers mean something else in another gym (decision
// 2026-12-12-machines-per-gym.md). The prescription reads only the trainings of the active gym; `gymView`
// says when another gym helps.
// Own weight and way of loading count only forward: a log reads the rule of its own day.

import type { Exercise } from '../../../models/exercise';
import { formatNumberNL } from '../../../utils/number';
import { countsForProfile } from './machineWeights';
import { scaledSession } from '../program/strengthModel/scaledSession';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { strengthPoints, strengthRatio } from '../program/strengthRatio';
import { MACHINE_SETUP_LIMITS, type GymProfile, type MachineLoading, type MachineSetup } from '../program/strengthSettings/gymProfile';
import { normalizeStrengthSettings } from '../program/strengthSettings/strengthSettings';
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

// How much load one number in the row is: twice when you write one side.
const loadFactor = (setup: MachineSetup | undefined): number => (setup?.loading === 'per_side' ? 2 : 1);

/** Only forward: older rules stay, one per day. */
export function withMachineSetup(profile: GymProfile, exerciseId: string, setup: MachineSetup): GymProfile {
  const before = (profile.exerciseMachine?.[exerciseId] ?? []).filter((s) => s.since !== setup.since);
  return { ...profile, exerciseMachine: { ...(profile.exerciseMachine ?? {}), [exerciseId]: [...before, setup].sort((a, b) => a.since.localeCompare(b.since)) } };
}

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
  const newSetup = !!lastOwn && !!setups?.at(-1) && setups.at(-1)!.since > lastOwn;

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
  if (!s) return 'Totaal, zonder eigen gewicht.';
  const how = s.loading === 'per_side' ? 'Per kant' : 'Totaal';
  return s.baseKg !== undefined ? `${how}, eigen gewicht ${formatNumberNL(s.baseKg, 2)} kg.` : `${how}, zonder eigen gewicht.`;
}

// Reads "4,5" and "4.5". Undefined when empty, NaN when it is not a number.
export function readKg(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Empty is allowed. */
export const baseKgBad = (kg: number | undefined): boolean => kg !== undefined && (Number.isNaN(kg) || kg <= 0 || kg > MACHINE_SETUP_LIMITS.maxBaseKg);

export function withSavedMachineSetup(model: StrengthSettings | undefined, profile: GymProfile, exerciseId: string, input: { today: string; kg: number | undefined; loading: MachineLoading }): StrengthSettings {
  const setup: MachineSetup = { since: input.today, ...(input.kg !== undefined ? { baseKg: Math.round(input.kg * 100) / 100 } : {}), ...(input.loading === 'per_side' ? { loading: input.loading } : {}) };
  const nextProfile = withMachineSetup(profile, exerciseId, setup);
  const base = model ?? {};
  const profiles = (base.profiles ?? [profile]).map((p) => (p.id === profile.id ? nextProfile : p));
  return normalizeStrengthSettings({ ...base, profiles, activeProfileId: profile.id }) ?? {};
}
