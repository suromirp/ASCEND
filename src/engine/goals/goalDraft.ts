// From a few answers to a goal: which questions a kind asks, which label is suggested, and the goal that follows from
// it. Nothing is stored here; the goal goes as a proposal through planHorizonChange.

import { goalsText } from '../../text/goals';
import type { GoalDetails, GoalKindId, GoalPriority, GoalRequirement, TrainingGoal } from '../../models/goals';
import { GOAL_KINDS, RACE_KM, type GoalInputSpec } from '../../data/goalKinds';
import { goalDateProblem } from './goalDate';
import { requirementsFromDetails } from './goalReadiness';
import type { PictogramName } from '../../components/core/pictograms';
import { MARATHON_GOAL_NAME } from './mainGoal';
import { effectivePriority, goalDetailsOf, goalKindOf } from './goalLabels';
import { hasRoom } from './goalConflicts';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { isTrek } from '../planning/trekPhases';
import { kindForShelter, shelterForKind, SHELTER_ADVICE, SHELTER_OPTIONS } from '../route/trekShelter';

/** A trek in huts or with a tent is one tile with a question. */
export type AddTileId = 'trek' | Exclude<GoalKindId, 'trek_hut' | 'trek_tent'>;

/** The kinds that are set on a live screen of their own instead of the form (components/goals/run/ and trek/). */
export type ScreenTileId = 'run_race' | 'trek' | 'stronger';
export const hasOwnScreen = (id: AddTileId | undefined): id is ScreenTileId => id === 'run_race' || id === 'trek' || id === 'stronger';

export interface AddTile {
  id: AddTileId;
  label: string;
  summary: string;
  picto: PictogramName;
}

const tile = (id: AddTileId, label: string, kind: GoalKindId, picto: PictogramName, summary?: string): AddTile => ({ id, label, summary: summary ?? GOAL_KINDS[kind].summary, picto });

export const ADD_TILES: readonly AddTile[] = [
  tile('trek', 'Trektocht', 'trek_hut', 'wandelen', 'Meerdere dagen onderweg met je rugzak, in hut of tent.'),
  tile('day_hike', 'Bergtocht', 'day_hike', 'bergtocht', 'Eén lange dag met flink wat klimmen.'),
  tile('mountaineering', 'Mountaineering', 'mountaineering', 'bergtocht', 'Toppen, gletsjer, vroege start.'),
  tile('run_race', 'Hardloopwedstrijd', 'run_race', 'lopen', 'Van 5 km tot marathon, op een vaste dag.'),
  tile('trail', 'Trailrun', 'trail', 'lopen', 'Hardlopen met hoogtemeters.'),
  tile('bike', 'Fietstocht of wedstrijd', 'bike', 'fietsen', 'Rit, col of meerdere dagen.'),
  tile('triathlon', 'Triathlon', 'triathlon', 'lopen', 'Zwemmen, fietsen en lopen.'),
  tile('stronger', 'Sterker worden', 'stronger', 'kracht', 'Meer kracht op je hoofdoefeningen.'),
  tile('fit', 'Fit blijven', 'fit', 'lichaam', 'Gewoon fit blijven, zonder datum, met de beweegrichtlijn als maat.'),
];

/** The one name per distance; every place that names a race goal reads it here. */
export const RACE_NAMES: Record<string, string> = { '5k': '5 km wedstrijd', '10k': '10 km wedstrijd', half: 'Halve marathon', marathon: 'Hele marathon' };
// Every name the quick choice ever gave a goal. "Marathon" is an old one that existing goals still carry.
const SLOT_NAMES = ['Marathon', RACE_NAMES.half, RACE_NAMES.marathon];

// The fixed distances within 50 m. A half and a full marathon are wider, because 21.1 and 42.2 are rounded.
function raceVariantOf(km: number): string | undefined {
  const exact = Object.entries(RACE_KM).find(([, k]) => Math.abs(k - km) < 0.05)?.[0];
  if (exact) return exact;
  return Math.abs(km - RACE_KM.half) < 0.5 ? 'half' : Math.abs(km - RACE_KM.marathon) < 0.5 ? 'marathon' : undefined;
}

/** What a new goal of this tile has filled in already: a trek sleeps according to the advice. */
export function defaultDetails(id: AddTileId): GoalDetails {
  return id === 'trek' ? { shelter: SHELTER_ADVICE } : {};
}

export function kindOfTile(id: AddTileId, details?: GoalDetails): GoalKindId {
  return id === 'trek' ? kindForShelter(details?.shelter ?? SHELTER_ADVICE) : id;
}

export interface Question extends GoalInputSpec {
  choices?: { value: string; label: string }[];
  /** For a question that belongs to some answers only, such as your own distance at "Eigen". */
  showIf?: (details: GoalDetails) => boolean;
}

// Not asked in this sheet. The strength targets per exercise are asked, but not required.
const SKIP = new Set<keyof GoalDetails>(['highestPointM', 'sleepingPointM', 'baggageKg']);
const MAX_QUESTIONS = 6;
/** Longer does not fit on the card of a goal; a longer name from before stays. */
export const MAX_GOAL_NAME = 60;

export function questionsFor(id: AddTileId): Question[] {
  const def = GOAL_KINDS[kindOfTile(id)];
  const out: Question[] = [];
  for (const spec of def.inputs) {
    if (SKIP.has(spec.key)) continue;
    // The distance of a race follows from the choice; only at "Eigen" do you type it yourself.
    if (id === 'run_race' && spec.key === 'distanceKm') {
      out.push({ ...spec, required: true, showIf: (d) => d.variant === 'eigen' });
      continue;
    }
    // The duration of a trek follows from the number of days.
    if (id === 'trek' && spec.key === 'variant') continue;
    if (spec.key === 'expectedMinutes' && !spec.required) continue;
    // A cutoff belongs to an ultra; a day hike already asks for a time limit.
    if (spec.key === 'cutoffMinutes') {
      out.push({ ...spec, showIf: (d) => d.variant === 'ultra' });
      continue;
    }
    if (spec.key === 'strengthTargets') {
      out.push({ ...spec, required: false });
      continue;
    }
    if (spec.key === 'variant') {
      const choices = def.variants.map((v) => ({ value: v.id, label: v.label }));
      out.push({ ...spec, choices: id === 'run_race' ? [...choices, { value: 'eigen', label: 'Eigen afstand' }] : choices });
    }
    else if (spec.key === 'shelter') out.push({ ...spec, label: 'Slapen', required: true, choices: SHELTER_OPTIONS.map((o) => ({ value: o.id, label: o.label })) });
    else out.push(spec);
  }
  return out.slice(0, MAX_QUESTIONS);
}

/**
 * The first goal is Top. A next goal is Voortop when it comes before your last Top. After it the goal gets the highest
 * label that leaves enough days, so it has a build-up of its own; Verkenning has none. A trek beside another
 * planned trek stays Verkenning there: the phases count back from one trek, and the first would lose its build-up.
 * Without a date it is Verkenning too.
 * `mainGoalId` is the goal with the milestones, which is always Top, also when it never got a label.
 */
export function suggestPriority(existing: readonly TrainingGoal[], date: string | undefined, mainGoalId: string | undefined, next: { tile: AddTileId; details: GoalDetails }): GoalPriority {
  const live = existing.filter((g) => g.status === 'active');
  const top = live.filter((g) => (g.priority === 'top' || g.id === mainGoalId) && g.targetDate);
  if (live.length === 0) return date ? 'top' : 'verkenning';
  if (!date) return 'verkenning';
  if (top.length === 0) return 'top';
  const lastTop = top.map((g) => g.targetDate as string).sort().at(-1) as string;
  if (date < lastTop) return 'voortop';
  const kind = kindOfTile(next.tile, next.details);
  if (MOUNTAIN_KINDS.has(kind) && live.some((g) => g.targetDate && isTrek(g) && effectivePriority(g, mainGoalId) !== 'verkenning')) return 'verkenning';
  const order = live.reduce((most, g, i) => Math.max(most, (g.order ?? i) + 1), 0);
  const as = (priority: GoalPriority) => buildGoalDraft({ id: '', now: '', tile: next.tile, details: next.details, date, name: '', priority, order });
  return (['top', 'voortop'] as const).find((label) => hasRoom(as(label), live, mainGoalId, '')) ?? 'verkenning';
}

// How an empty field is named in "Vul ... in.", because the questions themselves end with a question mark.
const MISSING: Partial<Record<keyof GoalDetails, string>> = {
  days: 'het aantal dagen', distanceKm: 'de afstand', gainM: 'de meters omhoog', lossM: 'de meters omlaag',
  targetMinutes: 'je doeltijd', packKg: 'het gewicht van je rugzak', expectedMinutes: 'de verwachte tijd',
};

/**
 * What is still missing or not possible; empty when you can go on. `was` holds the details before an edit: a required
 * field that was empty then and still is does not stop you, a field that you empty yourself does.
 */
export function draftProblems(id: AddTileId, details: GoalDetails, date: string | undefined, today: string, unchangedDate?: string, was?: GoalDetails): string[] {
  const kind = GOAL_KINDS[kindOfTile(id, details)];
  const out: string[] = [];
  for (const q of questionsFor(id)) {
    if (!q.required || (q.showIf && !q.showIf(details))) continue;
    const v = details[q.key];
    if (was) {
      const before = was[q.key];
      const wasEmpty = q.choices ? !before : typeof before !== 'number' || !(before > 0);
      const nowEmpty = q.choices ? !v : typeof v !== 'number' || !(v > 0);
      if (wasEmpty && nowEmpty) continue;
    }
    if (q.choices) {
      if (!v) out.push(q.key === 'shelter' ? 'Kies of je in hutten of met tent slaapt.' : q.label === 'Afstand' ? 'Kies een afstand.' : `Kies ${q.label.toLowerCase()}.`);
    } else if (v === 0) {
      // A 0 is typed, so it is not called empty.
      if (!out.includes(goalsText.zero)) out.push(goalsText.zero);
    } else if (typeof v !== 'number' || !(v > 0)) {
      out.push(`Vul ${MISSING[q.key] ?? q.label.toLowerCase().replace(/\?$/, '')} in.`);
    }
  }
  if (kind.needsDate && !date) out.push('Kies een datum.');
  const dateProblem = goalDateProblem(date, today, unchangedDate);
  if (dateProblem) out.push(dateProblem);
  return out;
}

const DISCIPLINE: Partial<Record<GoalKindId, string>> = {
  trek_hut: 'hiking', trek_tent: 'hiking', day_hike: 'hiking', mountaineering: 'hiking', trail: 'trail', bike: 'cycling',
};

const PRIORITY_ROLE: Record<GoalPriority, 'secondary' | 'track'> = { top: 'secondary', voortop: 'secondary', verkenning: 'track' };

function defaultGoalName(id: AddTileId, details: GoalDetails): string {
  if (id === 'run_race') {
    const v = details.variant;
    return (v && RACE_NAMES[v]) || 'Hardloopwedstrijd';
  }
  if (id === 'trail') return details.distanceKm ? `Trailrun ${String(details.distanceKm).replace('.', ',')} km` : 'Trailrun';
  return ADD_TILES.find((t) => t.id === id)?.label ?? 'Doel';
}

export interface DraftInput {
  id: string;
  now: string;
  tile: AddTileId;
  details: GoalDetails;
  date: string | undefined;
  name: string;
  priority: GoalPriority;
  order: number;
}

/** An active goal always has a date, so a goal without one ("Fit blijven") becomes paused. */
export function buildGoalDraft(input: DraftInput): TrainingGoal {
  const kind = kindOfTile(input.tile, input.details);
  const details: GoalDetails = { ...input.details };
  if (kind === 'run_race' && details.variant && RACE_KM[details.variant] !== undefined) details.distanceKm = RACE_KM[details.variant];
  // Your own distance is no variant; the kind derives it from the distance.
  if (details.variant === 'eigen') delete details.variant;
  // A cutoff belongs to an ultra, so a short trail drops it.
  if (kind === 'trail' && details.variant !== 'ultra') delete details.cutoffMinutes;
  // The form always asks Slapen for a trek, so this counts as your own choice (trekShelter.ts#needsShelterCheck).
  if (kind === 'trek_hut' || kind === 'trek_tent') { details.shelter = shelterForKind(kind, details.shelter); details.shelterChosen = true; }
  // A fixed id per kind: the live screens draft the goal again on every change, and the same answers must give the same goal.
  let requirements: GoalRequirement[] = requirementsFromDetails(kind, details).map((r) => ({ ...r, id: `req-${input.id}-${r.kind}`, ...(DISCIPLINE[kind] ? { discipline: DISCIPLINE[kind] } : {}) }));
  if (kind === 'run_race') {
    const reqs: GoalRequirement[] = [];
    if (details.distanceKm) reqs.push({ id: `req-${input.id}-d`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: details.distanceKm, unit: 'km' }, discipline: 'running' });
    if (details.targetMinutes) reqs.push({ id: `req-${input.id}-t`, kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: details.targetMinutes, unit: 'min' }, discipline: 'running' });
    requirements = reqs;
  }
  const typed = input.name.trim();
  let name = typed || defaultGoalName(input.tile, details);
  // isMarathonGoal recognises the oldest marathon goals by exactly this name, so a new goal never gets it.
  if (name === MARATHON_GOAL_NAME) name = 'Marathon wedstrijd';
  const base = {
    id: input.id, name, requirements, kind, details, priority: input.priority, priorityChosen: true as const, planRole: PRIORITY_ROLE[input.priority],
    order: input.order, createdAt: input.now, updatedAt: input.now,
    ...(kind === 'trek_hut' || kind === 'trek_tent' ? { execution: 'stages' as const } : {}),
  };
  return input.date ? { ...base, status: 'active', targetDate: input.date } : { ...base, status: 'paused' };
}

/** "Dat is 7:00 uur." */
export function limitText(minutes: number | undefined): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  const total = Math.round(minutes);
  return `Dat is ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} uur.`;
}

/** "Dat is een tempo van 4:30 min/km." */
export function paceText(km: number | undefined, minutes: number | undefined): string | undefined {
  if (!km || !minutes || km <= 0 || minutes <= 0) return undefined;
  const total = Math.round((minutes * 60) / km);
  return `Dat is een tempo van ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} min/km.`;
}

export function tileOfGoal(goal: TrainingGoal): AddTileId | undefined {
  const kind = goalKindOf(goal);
  if (!kind) return undefined;
  return kind === 'trek_hut' || kind === 'trek_tent' ? 'trek' : kind;
}

// Which requirement belongs to which answer. Only these are updated; every other requirement of the goal stays.
const REQ_FIELDS: { key: keyof GoalDetails; kind: GoalRequirement['kind']; unit: 'km' | 'm' | 'days' | 'kg' | 'min' }[] = [
  { key: 'distanceKm', kind: 'distance', unit: 'km' },
  { key: 'gainM', kind: 'elevationGain', unit: 'm' },
  { key: 'lossM', kind: 'elevationLoss', unit: 'm' },
  { key: 'days', kind: 'eventDays', unit: 'days' },
  { key: 'packKg', kind: 'packWeight', unit: 'kg' },
  { key: 'targetMinutes', kind: 'targetTime', unit: 'min' },
];

function reqAmount(goal: TrainingGoal, kind: GoalRequirement['kind']): number | undefined {
  const a = goal.requirements.find((r) => r.kind === kind)?.target?.amount;
  return typeof a === 'number' && a > 0 ? a : undefined;
}

const ROUTE: ReadonlySet<GoalRequirement['kind']> = new Set(['distance', 'elevationGain', 'elevationLoss']);

/** The route of a trek is asked as a total. A goal that holds it per day gives the days together. */
function totalOf(goal: TrainingGoal, kind: GoalRequirement['kind']): number | undefined {
  const total = goal.requirements.find((r) => r.kind === kind && r.scope !== 'PER_DAY')?.target?.amount;
  if (typeof total === 'number') return total > 0 ? total : undefined;
  const day = reqAmount(goal, kind);
  const days = reqAmount(goal, 'eventDays');
  return day !== undefined && days !== undefined ? day * days : undefined;
}

/**
 * The answers as the form shows them. The requirements of the goal win over the details, because they can have
 * changed since.
 */
export function detailsFromGoal(goal: TrainingGoal, kind = goalKindOf(goal)): GoalDetails {
  const d: GoalDetails = { ...goalDetailsOf(goal) };
  const trek = kind === 'trek_hut' || kind === 'trek_tent';
  for (const f of REQ_FIELDS) {
    const v = trek && ROUTE.has(f.kind) ? totalOf(goal, f.kind) : reqAmount(goal, f.kind);
    if (v !== undefined) (d as Record<string, unknown>)[f.key] = v;
  }
  if (kind === 'run_race') {
    const match = Object.entries(RACE_KM).find(([, km]) => d.distanceKm !== undefined && Math.abs(km - d.distanceKm) < 0.05)?.[0];
    d.variant = match ?? (d.distanceKm !== undefined ? 'eigen' : undefined);
    if (d.variant === undefined) delete d.variant;
  }
  if (kind === 'trek_hut' || kind === 'trek_tent') d.shelter = shelterForKind(kind, d.shelter);
  return d;
}

export interface EditInput {
  tile?: AddTileId;
  details: GoalDetails;
  date: string | undefined;
  name: string;
  now: string;
}

/**
 * The goal after an edit. The id, label, order, accepted conflicts and every requirement that the form does not ask
 * stay. A requirement that it does ask is updated in place, or removed when you empty the field. Nothing is stored
 * here.
 */
export function applyGoalEdit(goal: TrainingGoal, input: EditInput): TrainingGoal {
  const tile = input.tile ?? tileOfGoal(goal);
  const kind = tile ? kindOfTile(tile, input.details) : (goalKindOf(goal) as GoalKindId);
  // The form gives the full answer to what it asks, so a field that is missing in it was emptied.
  const asked = new Set<keyof GoalDetails>(tile ? questionsFor(tile).map((q) => q.key) : []);
  if (kind === 'run_race') asked.add('distanceKm');
  const details: GoalDetails = { ...(goal.details ?? {}) };
  for (const key of asked) {
    const v = input.details[key];
    if (v === undefined) delete details[key]; else (details as Record<string, unknown>)[key] = v;
  }
  if (kind === 'run_race' && details.variant && RACE_KM[details.variant] !== undefined) details.distanceKm = RACE_KM[details.variant];
  if (details.variant === 'eigen') delete details.variant;
  // A cutoff belongs to an ultra, so a trail that becomes short drops it, even when the form still had it.
  if (kind === 'trail' && details.variant !== 'ultra') delete details.cutoffMinutes;
  // The form always asks Slapen for a trek, so this counts as your own choice (trekShelter.ts#needsShelterCheck).
  if (kind === 'trek_hut' || kind === 'trek_tent') { details.shelter = shelterForKind(kind, details.shelter); details.shelterChosen = true; }
  const multi = kind === 'trek_hut' || kind === 'trek_tent';
  let requirements = [...goal.requirements];
  // The route of a trek is a total. A day of your own beside it (PER_DAY) belongs to the route it was made for, so it
  // leaves with that route; a route that is only known per day becomes a total once you change it or the number of days.
  const before = detailsFromGoal(goal, kind);
  const total = (of: GoalRequirement['kind']) => requirements.some((r) => r.kind === of && r.scope !== 'PER_DAY');
  if (multi) {
    const route = REQ_FIELDS.filter((r) => ROUTE.has(r.kind));
    const other = route.some((f) => details[f.key] !== before[f.key]);
    for (const f of route) {
      if (other || (details.days !== before.days && !total(f.kind))) requirements = requirements.filter((r) => r.kind !== f.kind || r.scope !== 'PER_DAY');
    }
  }
  for (const f of REQ_FIELDS) {
    if (!asked.has(f.key)) continue;
    // Still only per day: nothing about it changed.
    if (multi && ROUTE.has(f.kind) && !total(f.kind) && requirements.some((r) => r.kind === f.kind)) continue;
    if (f.key === 'days' && !multi) continue;
    const value = details[f.key];
    const at = requirements.findIndex((r) => r.kind === f.kind && !(multi && r.scope === 'PER_DAY'));
    if (typeof value === 'number' && value > 0) {
      if (at >= 0) requirements[at] = { ...requirements[at], target: { amount: value, unit: f.unit } as GoalRequirement['target'] };
      else {
        const scope: GoalRequirement['scope'] = f.kind === 'packWeight' || kind === 'run_race' ? 'SINGLE_EVENT' : multi ? 'TOTAL_EVENT' : kind === 'mountaineering' ? 'PER_DAY' : 'SINGLE_EVENT';
        const discipline = kind === 'run_race' ? 'running' : DISCIPLINE[kind];
        requirements.push({ id: `req-${goal.id}-${f.kind}`, kind: f.kind, scope, target: { amount: value, unit: f.unit } as GoalRequirement['target'], ...(f.kind === 'packWeight' || !discipline ? {} : { discipline }) });
      }
    } else if (at >= 0) {
      requirements = requirements.filter((_, i) => i !== at);
    }
  }
  // The longest stage was the whole trek, so it follows the number of days. A shorter stage of your own stays, as far as it fits.
  const wasDays = reqAmount(goal, 'eventDays');
  if (multi && details.days) {
    const { days } = details;
    requirements = requirements.map((r) => (r.kind === 'consecutiveDays' && r.target && (r.target.amount === wasDays || r.target.amount > days) ? { ...r, target: { ...r.target, amount: days } } : r));
    if (wasDays === 1 && days > 1 && !requirements.some((r) => r.kind === 'consecutiveDays')) requirements.push({ id: `req-${goal.id}-consecutiveDays`, kind: 'consecutiveDays', scope: 'CONSECUTIVE_DAYS', target: { amount: days, unit: 'days' }, discipline: 'hiking' });
  }
  // An edit starts with the old name filled in, so only another name was typed.
  const typed = input.name.trim() === goal.name ? '' : input.name.trim();
  let name = typed || goal.name;
  // A name that followed the distance (the default, or the one of the quick choice) keeps following it.
  if (!typed && kind === 'run_race' && details.distanceKm !== undefined) {
    const was = detailsFromGoal(goal);
    const wasDefault = tile ? defaultGoalName(tile, was) : undefined;
    const wasSlotName = goal.marathonSlot === true && SLOT_NAMES.includes(goal.name);
    if ((goal.name === wasDefault || wasSlotName) && tile) name = defaultGoalName(tile, { ...details, variant: raceVariantOf(details.distanceKm) });
  }
  if (name === MARATHON_GOAL_NAME && goal.name !== MARATHON_GOAL_NAME && !goal.marathonSlot) name = 'Marathon wedstrijd';
  const base = { ...goal, name, kind, details, requirements, updatedAt: input.now };
  if (multi && !base.execution) base.execution = 'stages';
  if (input.date) return { ...base, status: 'active', targetDate: input.date };
  const { targetDate: _gone, ...rest } = base;
  void _gone;
  return { ...rest, status: 'paused' } as TrainingGoal;
}
