// The warm-up for a strength day, about 3 minutes: only what helps or is cheap and well argued. Research supports the
// specific part most, one or two warm-up sets of the first exercise, which Forge does itself
// (engine/forge/session/warmup.ts). Light cardio only when you are cold (Barroso 2013); short dynamic drills and no
// long static holds (Behm 2016); the shoulder drills follow a handball programme that lowered shoulder problems
// (Andersson 2017).

import type { MuscleGroup } from '../models/exercise';

/**
 * Gear that not every gym has. Dumbbells and your own weight are always there in a gym; elsewhere only your own
 * weight.
 */
export type WarmupGear = 'band' | 'kabel' | 'roeier' | 'fiets' | 'loopband';
export type WarmupNeed = WarmupGear | 'dumbbell';

export const WARMUP_GEAR: WarmupGear[] = ['band', 'kabel', 'roeier', 'fiets', 'loopband'];
/** What a normal gym has; an elastic band is not in it. */
export const DEFAULT_WARMUP_GEAR: WarmupGear[] = ['kabel', 'roeier', 'fiets', 'loopband'];

export const WARMUP_NEED_LABEL: Record<WarmupNeed, string> = {
  band: 'elastiek',
  kabel: 'kabel',
  roeier: 'roeitrainer',
  fiets: 'fiets',
  loopband: 'loopband',
  dumbbell: 'dumbbell',
};

export interface WarmupMove {
  id: string;
  name: string;
  /** "60 sec", "15 keer", "12 per arm". */
  amount: string;
  /** Working time, for the timer. */
  seconds: number;
  /** Per side: the timer gives a signal halfway. */
  sides?: 2;
  note?: string;
  /** Absent: your own weight. */
  needs?: WarmupNeed;
  /**
   * A short demonstration by a hospital, a physiotherapy clinic, a recognised sports organisation or a care company,
   * never by an influencer who sells something. A link that cannot be checked is left out.
   */
  videoUrl?: string;
  /**
   * The picture: `art` is an exercise of the library with the same movement, otherwise `muscles` for the muscle map.
   * Every move has one of the two (engine/forge/exercises/warmupArt.test.ts).
   */
  art?: string;
  muscles?: { primary: MuscleGroup[]; secondary?: MuscleGroup[] };
}

/**
 * Moves that do the same work. The replacements are derived and not studied; every slot has one without gear
 * (engine/forge/session/warmupPlan.ts).
 */
export interface WarmupSlot {
  id: string;
  /** The name in the sheet Ruilen. */
  title: string;
  /** What the slot does, in one sentence. */
  does: string;
  /** Best first: the first one that is possible is the advice. */
  moves: WarmupMove[];
}

interface WarmupBlock {
  title: string;
  /** Only when you are cold: not in the counter and not in the minutes. */
  optional?: boolean;
  slots: WarmupSlot[];
  /** A block without slots (the warm-up sets) shows this quiet line in the place of the head; its time does count. */
  line?: string;
  seconds?: number;
}

export interface StrengthWarmup {
  id: 'boven' | 'benen';
  blocks: WarmupBlock[];
  /** For when there are only 3 minutes. */
  short: string;
}

const SETS_LINE = 'Opwarmsets: in Forge';
const SETS_SECONDS = 105;

const RAISE_UPPER: WarmupSlot = {
  id: 'temperatuur-boven',
  title: 'Op temperatuur',
  does: 'Je lijf warm, vooral armen en rug.',
  moves: [
    { id: 'roeier', name: 'Roeitrainer, rustig', amount: '60 sec', seconds: 60, needs: 'roeier', note: 'Armen en rug doen mee: dat warmt wat je gaat gebruiken.', muscles: { primary: ['lats', 'quadriceps'], secondary: ['upper_back', 'hamstrings', 'glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=4zWu1yuJ0_g' },
    { id: 'fiets-boven', name: 'Fiets, rustig', amount: '60 sec', seconds: 60, needs: 'fiets', muscles: { primary: ['quadriceps'], secondary: ['glutes', 'hamstrings', 'calves'] }, videoUrl: 'https://www.youtube.com/watch?v=NwwDBARCGgo' },
    { id: 'loopband-boven', name: 'Loopband, wandeltempo', amount: '60 sec', seconds: 60, needs: 'loopband', muscles: { primary: ['quadriceps', 'calves'], secondary: ['hamstrings', 'glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=jkJkmy8IHXU' },
    { id: 'armen-marcheren', name: 'Armen zwaaien en marcheren', amount: '60 sec', seconds: 60, note: 'Op de plaats, armen ruim voor en achter.', muscles: { primary: ['front_delts', 'rear_delts'], secondary: ['core'] }, videoUrl: 'https://www.youtube.com/watch?v=VFIoWrzfO3g' },
  ],
};

const RAISE_LEGS: WarmupSlot = {
  id: 'temperatuur-benen',
  title: 'Op temperatuur',
  does: 'Je lijf warm, vooral je benen.',
  moves: [
    { id: 'fiets', name: 'Fiets, rustig', amount: '60 sec', seconds: 60, needs: 'fiets', muscles: { primary: ['quadriceps'], secondary: ['glutes', 'hamstrings', 'calves'] }, videoUrl: 'https://www.youtube.com/watch?v=NwwDBARCGgo' },
    { id: 'loopband', name: 'Loopband, wandeltempo', amount: '60 sec', seconds: 60, needs: 'loopband', muscles: { primary: ['quadriceps', 'calves'], secondary: ['hamstrings', 'glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=jkJkmy8IHXU' },
    { id: 'roeier-benen', name: 'Roeitrainer, rustig', amount: '60 sec', seconds: 60, needs: 'roeier', muscles: { primary: ['lats', 'quadriceps'], secondary: ['upper_back', 'hamstrings', 'glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=4zWu1yuJ0_g' },
    { id: 'hoge-knieen', name: 'Marcheren met hoge knieën', amount: '60 sec', seconds: 60, note: 'Op de plaats, rustig tempo.', muscles: { primary: ['quadriceps', 'core'], secondary: ['glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=MKusQlu6rYU' },
  ],
};

const SCAPULA: WarmupSlot = {
  id: 'schouderblad',
  title: 'Schouderbladen',
  does: 'Je schouderbladen naar elkaar.',
  moves: [
    { id: 'pull-apart-band', name: 'Band pull-aparts', amount: '15 keer', seconds: 30, needs: 'band', note: 'Band op borsthoogte uit elkaar, schouderbladen naar elkaar.', muscles: { primary: ['rear_delts', 'upper_back'], secondary: ['traps'] }, videoUrl: 'https://www.youtube.com/watch?v=bYsgk9SrJ48' },
    { id: 'face-pull-kabel', name: 'Face pull, heel licht', amount: '15 keer', seconds: 40, needs: 'kabel', note: 'Touw naar je voorhoofd, ellebogen hoog en naar buiten.', art: 'face-pull', videoUrl: 'https://www.youtube.com/watch?v=eTCBSFlCJ_s' },
    { id: 'reverse-fly-db', name: 'Omgekeerde fly, lichte dumbbells', amount: '12 keer', seconds: 35, needs: 'dumbbell', note: 'Voorovergebogen, armen zijwaarts omhoog, schouderbladen naar elkaar.', art: 'rear-delt-fly', videoUrl: 'https://www.youtube.com/watch?v=_M9uGSfRFzI' },
    { id: 'muurglijders', name: 'Wall slides', amount: '10 keer', seconds: 30, note: 'Rug en armen tegen de muur, armen langzaam omhoog en omlaag.', muscles: { primary: ['upper_back', 'traps'], secondary: ['side_delts'] }, videoUrl: 'https://www.youtube.com/watch?v=Eaj_NG5_hIo' },
  ],
};

const ROTATION: WarmupSlot = {
  id: 'schouderrotatie',
  title: 'Schouder draaien',
  does: 'De kleine spieren die je schouder naar buiten draaien.',
  moves: [
    { id: 'rotatie-band', name: 'Externe rotatie met band', amount: '12 per arm', seconds: 45, sides: 2, needs: 'band', note: 'Elleboog in 90 graden tegen je zij, onderarm naar buiten.', muscles: { primary: ['rear_delts'], secondary: ['upper_back'] }, videoUrl: 'https://www.youtube.com/watch?v=y8WKcz0vqzg' },
    { id: 'rotatie-kabel', name: 'Externe rotatie aan de kabel', amount: '12 per arm', seconds: 45, sides: 2, needs: 'kabel', note: 'Kabel op ellebooghoogte, elleboog tegen je zij, onderarm naar buiten.', muscles: { primary: ['rear_delts'], secondary: ['upper_back'] }, videoUrl: 'https://www.youtube.com/watch?v=yyRk-8C8ZwE' },
    { id: 'rotatie-zijlig-db', name: 'Externe rotatie op je zij', amount: '12 per arm', seconds: 50, sides: 2, needs: 'dumbbell', note: 'Op je zij, dumbbell van 1 tot 2 kg, elleboog op je heup, onderarm omhoog.', muscles: { primary: ['rear_delts'], secondary: ['upper_back'] }, videoUrl: 'https://www.youtube.com/watch?v=v5bPOsQbq7g' },
    { id: 'rotatie-muur', name: 'Externe rotatie, duwen tegen de muur', amount: '5 × 5 sec per arm', seconds: 45, sides: 2, note: 'Elleboog in 90 graden, buitenkant van je hand tegen de muur, 5 seconden duwen.', muscles: { primary: ['rear_delts'], secondary: ['upper_back'] }, videoUrl: 'https://www.youtube.com/watch?v=Ui80_Sw4Mqc' },
  ],
};

const ANKLE: WarmupSlot = {
  id: 'enkel',
  title: 'Enkels',
  does: 'Je knie verder over je tenen, voor een diepere squat.',
  moves: [
    { id: 'knie-muur', name: 'Knie naar de muur', amount: '8 per kant', seconds: 40, sides: 2, note: 'Voet een handbreedte van de muur, knie over je tenen naar de muur.', muscles: { primary: ['calves'], secondary: ['tibialis'] }, videoUrl: 'https://www.youtube.com/watch?v=kbzYML05Vac' },
    { id: 'squat-wiegen', name: 'Diepe squat, knie naar voren', amount: '8 per kant', seconds: 40, sides: 2, note: 'Onderin, handen aan een rek, knie om de beurt naar voren.', muscles: { primary: ['calves', 'quadriceps'], secondary: ['glutes'] }, videoUrl: 'https://www.youtube.com/watch?v=jT_zkz2RJxE' },
  ],
};

const HIP: WarmupSlot = {
  id: 'heup',
  title: 'Heupen',
  does: 'Je heupen los en diep.',
  moves: [
    { id: 'squat-pauze', name: 'Squat met pauze onderin', amount: '8 keer', seconds: 40, note: 'Zonder gewicht, 2 tellen onderin, knieën over je tenen.', muscles: { primary: ['quadriceps', 'glutes'], secondary: ['hip_adductors'] }, videoUrl: 'https://www.youtube.com/watch?v=m0GcZ24pK6k' },
    { id: 'goblet-pauze-db', name: 'Goblet squat met pauze', amount: '8 keer', seconds: 40, needs: 'dumbbell', note: 'Lichte dumbbell tegen je borst, 2 tellen onderin.', art: 'goblet-squat', videoUrl: 'https://www.youtube.com/watch?v=G3a4h5mDcp4' },
    { id: 'beenzwaaien', name: 'Beenzwaaien voor en achter', amount: '10 per been', seconds: 30, sides: 2, note: 'Hand aan een rek, been ontspannen heen en weer.', muscles: { primary: ['glutes', 'hamstrings'], secondary: ['hip_adductors'] }, videoUrl: 'https://www.youtube.com/watch?v=EBmvMaPc1kg' },
  ],
};

export const WARMUP_UPPER: StrengthWarmup = {
  id: 'boven',
  blocks: [
    { title: 'Op temperatuur', optional: true, slots: [RAISE_UPPER] },
    { title: 'Schouders klaar', slots: [SCAPULA, ROTATION] },
    { title: 'Opwarmsets', slots: [], line: SETS_LINE, seconds: SETS_SECONDS },
  ],
  short: 'Weinig tijd? Alleen de opwarmsets in Forge.',
};

export const WARMUP_LOWER: StrengthWarmup = {
  id: 'benen',
  blocks: [
    { title: 'Op temperatuur', optional: true, slots: [RAISE_LEGS] },
    { title: 'Enkels en heupen los', slots: [ANKLE, HIP] },
    { title: 'Opwarmsets', slots: [], line: SETS_LINE, seconds: SETS_SECONDS },
  ],
  short: 'Weinig tijd? Alleen de opwarmsets in Forge.',
};

export const WARMUPS: StrengthWarmup[] = [WARMUP_UPPER, WARMUP_LOWER];
