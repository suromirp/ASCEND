// Where you sleep on a multi-day trek: huts, tent or both. One choice, on the goal
// (GoalDetails.shelter), read by the goal header, pack list and travel planner. Advice is tent:
// preparing for a tent also covers huts, not the reverse. Both counts as tent because you carry
// it anyway. Pure.

import type { GoalKindId, TrainingGoal, TrekShelter } from '../../models/goals';
import { GOAL_KINDS } from '../../data/goalKinds';
import { SHELTER_OPTIONS } from '../../data/shelterOptions';
import { effectiveGoalKind, isTrekKind } from '../goals/journeyAccess';
import { listedGoals } from '../goals/goalList';

export type { TrekShelter };

export const SHELTER_ADVICE: TrekShelter = 'tent';

export { SHELTER_OPTIONS };

const SHELTER_LABEL: Record<TrekShelter, string> = {
  tent: 'Meerdaagse tocht met tent',
  hut: 'Meerdaagse tocht met hutten',
  both: 'Meerdaagse tocht met hutten en tent',
};

const SHELTER_SHORT: Record<TrekShelter, string> = { tent: 'Met tent', hut: 'In hutten', both: 'Hutten en tent' };

export const shelterShort = (s: TrekShelter): string => SHELTER_SHORT[s];

export function readShelter(v: unknown): TrekShelter | undefined {
  return v === 'hut' || v === 'tent' || v === 'both' ? v : undefined;
}

// Both counts as tent: the rucksack is a tent rucksack.
export function kindForShelter(s: TrekShelter): 'trek_hut' | 'trek_tent' {
  return s === 'hut' ? 'trek_hut' : 'trek_tent';
}

// Huts for trek_hut; tent or both for trek_tent (what was there).
export function shelterForKind(kind: 'trek_hut' | 'trek_tent', current: TrekShelter | undefined): TrekShelter {
  if (kind === 'trek_hut') return 'hut';
  return current === 'both' ? 'both' : 'tent';
}

// The choice on the goal, else the kind's, else the advice.
export function shelterOfGoal(goal: TrainingGoal | undefined, isMain = true): TrekShelter {
  if (!goal) return SHELTER_ADVICE;
  const own = readShelter(goal.details?.shelter);
  if (own) return own;
  if (goal.kind === 'trek_tent') return 'tent';
  if (goal.kind === 'trek_hut') return 'hut';
  return isMain ? SHELTER_ADVICE : 'hut';
}

// The kind name as the goal header shows it; for a trek it follows the choice.
export function goalKindName(goal: TrainingGoal, isMain: boolean): string | undefined {
  const kind: GoalKindId | undefined = effectiveGoalKind(goal, isMain);
  if (!kind) return undefined;
  if (isTrekKind(kind)) return SHELTER_LABEL[shelterOfGoal(goal, isMain)];
  return GOAL_KINDS[kind].label;
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// The line under the pack list: which setup the example is for and whether it suits the
// departure month.
export function packListNote(shelter: TrekShelter, goalDate: string | undefined): string {
  const setup = shelter === 'hut'
    ? 'De voorbeeldlijst is voor een tocht van hut naar hut: zonder tent en kookspullen, met een lakenzak voor de hut.'
    : shelter === 'both'
      ? 'De voorbeeldlijst is een solo opzet met tent: die draag je ook op de dagen dat je in een hut slaapt.'
      : 'De voorbeeldlijst is een solo opzet met tent, licht maar comfortabel.';
  const month = goalDate ? Number(goalDate.slice(5, 7)) : undefined;
  const summer = month === undefined || (month >= 6 && month <= 9);
  const season = summer
    ? 'De gewichten zijn afgerond en passen bij de zomer.'
    : shelter === 'hut'
      ? `Je vertrekt in ${MONTHS[month - 1]}: reken op sneeuw op hoogte en meer kleding dan hier staat, en kijk of de hutten dan open zijn.`
      : `Je vertrekt in ${MONTHS[month - 1]}: reken op koudere nachten en sneeuw op hoogte, dus een warmere slaapzak en meer kleding dan hier staat.`;
  return `${setup} ${season} Pas de gewichten aan zodra je iets in huis hebt en weegt. Vink af wat je hebt.`;
}

// The trek of the trip screens: the main goal if a trek, else the first trek in the list.
export function journeyTrekGoal(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): { goal: TrainingGoal; isMain: boolean } | undefined {
  const treks = listedGoals(goals, ladderGoalIds, today).filter(({ goal, isMain }) => {
    const kind = effectiveGoalKind(goal, isMain);
    return !!kind && isTrekKind(kind);
  });
  return treks.find((t) => t.isMain) ?? treks[0];
}

// Where you sleep on that trek; without one the advice.
export function journeyShelter(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): TrekShelter {
  const pick = journeyTrekGoal(goals, ladderGoalIds, today);
  return pick ? shelterOfGoal(pick.goal, pick.isMain) : SHELTER_ADVICE;
}

// Kind and choice together so they never drift. Saves nothing: goes as a proposal with Akkoord
// because the kind changes the build-up.
export function withShelter(goal: TrainingGoal, shelter: TrekShelter, now: string): TrainingGoal {
  return { ...goal, kind: kindForShelter(shelter), details: { ...(goal.details ?? {}), shelter, shelterChosen: true }, updatedAt: now };
}

// A trek on huts without an own recorded choice: migrated main goals
// (storage/core/migrationsGoals.ts) and own choices made before the field existed. The pack list
// would silently lose the tent, so the app asks once (Klopt, Tent or Beide); Tent and Beide go
// as a proposal.

function readShelterAsked(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 200) : [];
}

export function withShelterAsked(raw: unknown, goalId: string): string[] {
  const list = readShelterAsked(raw);
  return list.includes(goalId) ? list : [...list, goalId];
}

// Ask for this goal: huts without a recorded own choice and not asked yet.
export function needsShelterCheck(goal: TrainingGoal, isMain: boolean, asked: unknown): boolean {
  if (shelterOfGoal(goal, isMain) !== 'hut') return false;
  if (goal.details?.shelterChosen === true) return false;
  return !readShelterAsked(asked).includes(goal.id);
}

// The goal of the trip screens when the question belongs there.
export function shelterCheckGoal(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string, asked: unknown): TrainingGoal | undefined {
  const pick = journeyTrekGoal(goals, ladderGoalIds, today);
  return pick && needsShelterCheck(pick.goal, pick.isMain, asked) ? pick.goal : undefined;
}

export const SHELTER_CHECK = {
  eyebrow: 'Slapen onderweg',
  question: 'Je tocht staat op hutten. Klopt dat?',
  line: 'De paklijst en de Reisplanner volgen die keuze. Met tent komen de tent, de kookspullen en de taken voor bivak erbij.',
  keep: 'Klopt',
  tent: 'Tent',
  both: 'Beide',
} as const;
