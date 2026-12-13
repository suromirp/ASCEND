// ASCEND: een toestel in een sportschool (I-383). Pure; geen React, geen IndexedDB.
// Besluit: docs/beslissingen/2026-12-12-apparaten-per-sportschool.md.
//
// Een apparaat is een oefening in een sportschool, geen eigen eenheid. Voor een oefening op een toestel (kabel,
// gewichtstapel, machine met schijven) leest het voorschrift alleen de trainingen uit de actieve sportschool. Is er
// daar niets, dan een startschatting uit de andere sportschool, min de veilige marge, met een meetset. Heb je in beide
// getraind en is de andere nieuwer, dan telt dat werk mee, omgerekend met je eigen verhouding (strengthRatio.ts, uit de
// logs, nooit opgeslagen). Eigen gewicht en laadwijze (`GymProfile.exerciseMachine`) gelden alleen vooruit: een log
// leest de regel van zijn dag.

import type { Exercise } from '../models/exercise';
import type { SetLog } from '../models/training';
import { formatNumberNL } from '../utils/number';
import { r2 } from '../utils/round';
import { countsForProfile } from './machineWeights';
import type { SessionInput } from './strengthModel';
import { strengthPoints, strengthRatio } from './strengthRatio';
import { MACHINE_SETUP_LIMITS, normalizeStrengthSettings, type GymProfile, type MachineLoading, type MachineSetup, type ResolvedStrengthSettings, type StrengthSettings } from './strengthSettings';

// Een gewicht dat per sportschool anders weegt: kabel, gewichtstapel, machine met schijven. Een stang, dumbbells,
// eigen gewicht en hulp bij eigen gewicht zijn overal hetzelfde of hangen aan je lichaamsgewicht.
export function gymBound(exercise: Exercise | undefined): boolean {
  const r = exercise?.resistance;
  return r === 'cable' || r === 'machine_stack' || r === 'machine_plates';
}

// Alleen een machine met schijven heeft een eigen gewicht en een laadwijze.
export const hasMachineSetup = (exercise: Exercise | undefined): boolean => exercise?.resistance === 'machine_plates';

// De regel van een toestel die gold op `date` (de laatste met `since` tot en met die dag), of niets.
export function setupAt(profile: GymProfile | undefined, exerciseId: string, date: string): MachineSetup | undefined {
  const list = profile?.exerciseMachine?.[exerciseId];
  if (!list) return undefined;
  let at: MachineSetup | undefined;
  for (const s of list) if (s.since <= date) at = s;
  return at;
}

// De regel van nu: de nieuwste, ook als hij pas vandaag begint.
export function currentSetup(profile: GymProfile | undefined, exerciseId: string): MachineSetup | undefined {
  return profile?.exerciseMachine?.[exerciseId]?.at(-1);
}

// Hoeveel belasting één getal in de rij is: per kant twee keer, anders één keer.
export const loadFactor = (setup: MachineSetup | undefined): number => (setup?.loading === 'per_side' ? 2 : 1);

// Een nieuwe regel voor een toestel, alleen vooruit: oude regels blijven, één per dag.
export function withMachineSetup(profile: GymProfile, exerciseId: string, setup: MachineSetup): GymProfile {
  const before = (profile.exerciseMachine?.[exerciseId] ?? []).filter((s) => s.since !== setup.since);
  return { ...profile, exerciseMachine: { ...(profile.exerciseMachine ?? {}), [exerciseId]: [...before, setup].sort((a, b) => a.since.localeCompare(b.since)) } };
}

// Elk gewicht in een training maal `f` (wat Forge vroeg ook, zodat Afvinken telt als het doel blijft vergelijken).
function scaled<S extends SessionInput>(s: S, f: number): S {
  if (Math.abs(f - 1) < 1e-9) return s;
  const kg = (w: number | undefined) => (w === undefined ? undefined : r2(w * f));
  const sets: SetLog[] = s.sets.map((x) => ({
    ...x,
    ...(x.weightKg !== undefined ? { weightKg: kg(x.weightKg) } : {}),
    ...(x.weightKgAsked !== undefined ? { weightKgAsked: kg(x.weightKgAsked) } : {}),
    ...(x.forgeKg !== undefined ? { forgeKg: kg(x.forgeKg) } : {}),
  }));
  return { ...s, sets };
}

const hasWork = (s: SessionInput): boolean => s.sets.some((x) => (x.kind ?? 'work') === 'work' && (x.weightKg ?? 0) > 0 && x.reps > 0);

export interface GymView<S extends SessionInput> {
  // Wat het voorschrift leest, in de getallen van dit toestel in de actieve sportschool.
  sessions: S[];
  // Alleen de eigen trainingen (actieve sportschool en logs zonder sportschool): voor Vorige en het aantal trainingen.
  own: S[];
  // Een startschatting uit een andere sportschool, min de marge.
  start?: { fromName: string; marginPct: number };
  // Nieuwer werk uit een andere sportschool, omgerekend met je verhouding.
  converted?: { fromName: string; ratio: number; pairs: number };
  // Nieuwer werk uit een andere sportschool dat niet meetelt, omdat er te weinig paren zijn voor een verhouding.
  ignored?: { fromName: string };
  // De eerste werkset is een meetset: na een startschatting of een nieuwe laadwijze.
  measure?: true;
}

export const OTHER_GYM_NAME = 'een andere sportschool';

export function gymView<S extends SessionInput>(input: { exercise: Exercise | undefined; sessions: S[]; date: string; settings: Pick<ResolvedStrengthSettings, 'profile' | 'profiles' | 'gymMarginPct' | 'estimateUpTo'> }): GymView<S> {
  const { exercise, sessions, date, settings } = input;
  const active = settings.profile;
  const exId = exercise?.id;
  const setups = exId ? active.exerciseMachine?.[exId] : undefined;
  const foreign = sessions.some((s) => !countsForProfile(s.gymProfileId, active.id));
  // Niets met sportscholen te doen: precies zoals het was.
  if (!exercise || !exId || !gymBound(exercise) || (!foreign && !setups)) return { sessions, own: sessions };
  const profileOf = (id: string | undefined): GymProfile | undefined => (id === undefined ? active : settings.profiles.find((p) => p.id === id));
  const factorAt = (p: GymProfile | undefined, d: string) => (hasMachineSetup(exercise) ? loadFactor(setupAt(p, exId, d)) : 1);
  const now = hasMachineSetup(exercise) ? loadFactor(currentSetup(active, exId)) : 1;
  // Een eigen training in de getallen van nu (de laadwijze van zijn dag, omgezet naar die van nu).
  const own = sessions.filter((s) => countsForProfile(s.gymProfileId, active.id)).map((s) => scaled(s, factorAt(active, s.date) / now));
  const before = (list: SessionInput[]) => list.filter((s) => s.date < date && hasWork(s));
  const ownBefore = before(own);
  const lastOwn = ownBefore.reduce<string | undefined>((m, s) => (m === undefined || s.date > m ? s.date : m), undefined);
  // De andere sportschool met de nieuwste training (een verwijderde sportschool telt als een andere).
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
  // Een training uit de andere sportschool als belasting (de laadwijze van zijn dag daar).
  const otherLoad = sessions.filter((s) => otherId !== undefined && s.gymProfileId === otherId).map((s) => scaled(s, factorAt(otherProfile, s.date)));
  const newSetup = !!lastOwn && !!setups?.at(-1) && setups.at(-1)!.since > lastOwn;

  if (lastOwn) {
    if (otherLast && otherLast > lastOwn) {
      const ctx = { exercise, maxToFailure: settings.estimateUpTo };
      const r = strengthRatio(strengthPoints(before(otherLoad), ctx), strengthPoints(ownBefore.map((s) => scaled(s, now)), ctx));
      if (r) {
        const merged = [...own, ...otherLoad.map((s) => scaled(s, r.ratio / now))].sort((a, b) => a.date.localeCompare(b.date));
        return { sessions: merged, own, converted: { fromName, ratio: r.ratio, pairs: r.pairs }, ...(newSetup ? { measure: true as const } : {}) };
      }
    }
    const ignored = otherLast && otherLast > lastOwn ? { ignored: { fromName } } : {};
    return { sessions: own, own, ...ignored, ...(newSetup ? { measure: true as const } : {}) };
  }
  if (otherLast) {
    const keep = 1 - settings.gymMarginPct / 100;
    return { sessions: otherLoad.map((s) => scaled(s, keep / now)), own, start: { fromName, marginPct: settings.gymMarginPct }, measure: true };
  }
  return { sessions: own, own };
}

// De regel bij de oefening: waar de schatting vandaan komt.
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

// De regel onder Eigen gewicht en laden in het menu: wat er nu staat.
export function machineSetupSub(profile: GymProfile, exerciseId: string): string {
  const s = currentSetup(profile, exerciseId);
  if (!s) return 'Totaal, zonder eigen gewicht.';
  const how = s.loading === 'per_side' ? 'Per kant' : 'Totaal';
  return s.baseKg !== undefined ? `${how}, eigen gewicht ${formatNumberNL(s.baseKg, 2)} kg.` : `${how}, zonder eigen gewicht.`;
}

// Het formulier Eigen gewicht en laden: de invoer lezen en bewaren (de logica die eerst in `MachineSetupForm` zat).
// "4,5" of "4.5": undefined als het leeg is, NaN als het geen getal is.
export function readKg(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return undefined;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

// Mag dit eigen gewicht niet opgeslagen worden? Leeg mag, een getal moet positief zijn en binnen de grens vallen.
export const baseKgBad = (kg: number | undefined): boolean => kg !== undefined && (Number.isNaN(kg) || kg <= 0 || kg > MACHINE_SETUP_LIMITS.maxBaseKg);

// De instellingen met een nieuwe regel voor dit toestel in dit profiel, alleen vooruit (één regel per dag).
export function withSavedMachineSetup(model: StrengthSettings | undefined, profile: GymProfile, exerciseId: string, input: { today: string; kg: number | undefined; loading: MachineLoading }): StrengthSettings {
  const setup: MachineSetup = { since: input.today, ...(input.kg !== undefined ? { baseKg: Math.round(input.kg * 100) / 100 } : {}), ...(input.loading === 'per_side' ? { loading: input.loading } : {}) };
  const nextProfile = withMachineSetup(profile, exerciseId, setup);
  const base = model ?? {};
  const profiles = (base.profiles ?? [profile]).map((p) => (p.id === profile.id ? nextProfile : p));
  return normalizeStrengthSettings({ ...base, profiles, activeProfileId: profile.id }) ?? {};
}
