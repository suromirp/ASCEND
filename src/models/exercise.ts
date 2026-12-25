/** Finer than usual where the mountains ask for it: calves, shin muscles and hip abductors are groups of their own. */
export const MUSCLE_GROUPS = [
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'tibialis',
  'hip_abductors',
  'hip_adductors',
  'lower_back',
  'core',
  'chest',
  'lats',
  'upper_back',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'traps',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  quadriceps: 'Quadriceps',
  hamstrings: 'Hamstrings',
  glutes: 'Bilspieren',
  calves: 'Kuiten',
  tibialis: 'Tibialis',
  hip_abductors: 'Abductoren',
  hip_adductors: 'Adductoren',
  lower_back: 'Onderrug',
  core: 'Romp',
  chest: 'Borst',
  lats: 'Lats',
  upper_back: 'Bovenrug',
  front_delts: 'Delts voor',
  side_delts: 'Delts zij',
  rear_delts: 'Delts achter',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Onderarmen',
  traps: 'Traps',
};

/**
 * What the weight is made of decides how it is rounded: a stack in steps of its plates, a barbell in the plates you
 * have.
 */
export const RESISTANCES = [
  'barbell',
  'dumbbell',
  'cable',
  // A machine with a weight stack.
  'machine_stack',
  // A machine loaded with plates.
  'machine_plates',
  'bodyweight',
  // Body weight with help: the logged weight is the help.
  'assisted_bodyweight',
  'pack_or_vest',
] as const;

export type Resistance = (typeof RESISTANCES)[number];

export const MOVEMENT_PATTERNS = [
  'squat',
  'hinge',
  'lunge_step',
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'calf',
  'shin',
  'hip',
  'core',
  'isolation_arm',
  'isolation_shoulder',
  // Leg extension and leg curl on the machine.
  'isolation_leg',
  // One joint, chest or back: flyes, pullovers, straight-arm pulldown and shrugs.
  'isolation_upper',
  // Ankle and balance: standing and reaching on one leg.
  'balance',
] as const;

export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

export const PATTERN_LABEL: Record<MovementPattern, string> = {
  squat: 'Squat',
  hinge: 'Heupscharnier',
  lunge_step: 'Lunge of step',
  push_horizontal: 'Horizontaal duwen',
  push_vertical: 'Verticaal duwen',
  pull_horizontal: 'Horizontaal trekken',
  pull_vertical: 'Verticaal trekken',
  calf: 'Kuit',
  shin: 'Scheenbeen',
  hip: 'Heup',
  core: 'Romp',
  isolation_arm: 'Isolatie arm',
  isolation_shoulder: 'Isolatie schouder',
  isolation_leg: 'Isolatie been',
  isolation_upper: 'Isolatie borst of rug',
  balance: 'Evenwicht',
};

export interface Exercise {
  /** Stable slug: logs refer to it, so it never changes. */
  id: string;
  /** Dutch name. */
  name: string;
  /** Other names in English and Dutch, also as MacroFactor writes them. `name` need not be repeated. */
  aliases: string[];
  /**
   * A set counts 1 for primary, 0.5 for secondary and 0.25 for light (`weightOf`). A muscle stands in one list at
   * most. Primary may be empty, for example for a posture exercise: then no muscle gets a full set.
   */
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  /** Small helpers; absent means none. */
  light?: MuscleGroup[];
  resistance: Resistance;
  pattern: MovementPattern;
  /** The share of the body weight that moves with the exercise, 0 to 1. A rough estimate. */
  bodyweightFraction?: number;
  /** The legs carry real load, for the leg index and the warm-up. */
  loadsLegs: boolean;
  /** Done with one dumbbell, so a logged weight is never the total of two. */
  oneDumbbell?: boolean;
  /**
   * Going to failure can go wrong without a spotter or safety arms: a bar over your chest or shoulders. Forge then
   * keeps at least one repetition in reserve.
   */
  failureRisk?: boolean;
  /**
   * Exercises of one family (data/exerciseFamilies.ts) are real replacements for each other. Absent: a swap looks at
   * the muscles alone.
   */
  family?: string;
  /** What makes the movement a little different within the family, such as a pause or a wide grip. */
  nuance?: string[];
  /** Three to five short points: what you do, what to watch, the most common mistake. */
  cues: string[];
  /** The sheet shows this instead of `cues` when it is there. */
  guide?: ExerciseGuide;
  videoUrl?: string;
  /** In repetitions or as a hold in seconds. Absent means repetitions. */
  measure?: 'reps' | 'hold';
  /** The place on a ladder of data/skillLadders.ts; `step` counts from 1, light to heavy. */
  ladder?: { id: string; step: number };
  /** Repetitions count per side. */
  perSide?: boolean;
  /** Done with the help of a band. How strong the band was is in the log (`SetLog.band`). */
  assist?: 'band';
}

/** `short` is always visible under "In het kort", the rest sits behind "Lees verder". */
export interface ExerciseGuide {
  short: [string, string, string];
  setup: string;
  movement: string;
  /** In plain words ("twee tellen omlaag"), no code such as 3010. */
  tempo: string;
  mistakes: { fault: string; fix: string }[];
  /** Ids of other exercises; a link appears only when the id is in the list. */
  easier?: string;
  harder?: string;
  /** Only when the text is based on an open source with a licence. */
  source?: { name: string; license: string; url?: string };
}
