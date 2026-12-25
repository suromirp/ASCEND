// The directions for who trains without a goal: how many minutes and strength sessions a week asks for, and whether
// the weeks go in waves. "Naar een doel" is not in this list. Every number has an evidence label and a source.

import { src, type Sourced } from './goalKinds';

export const DIRECTION_IDS = ['maintain', 'improve', 'stronger', 'easy'] as const;
export type DirectionId = (typeof DIRECTION_IDS)[number];

const FOR_EVERYONE = 'ascend-admin/background/research/ascend-for-everyone.md';
const sourced = <T>(value: T, evidence: Sourced<T>['evidence'], part: string): Sourced<T> => ({ value, evidence, source: src(FOR_EVERYONE, part) });

/**
 * Some weeks of building and then a lighter one. `step` is the growth per week (0 is flat), `lightCut` the share that
 * goes off the light week at the same intensity.
 */
export interface WaveShape {
  weeks: number;
  step: number;
  lightCut: number;
}

export interface DirectionSpec {
  id: DirectionId;
  label: string;
  /** One sentence for the card and the sheet. */
  line: string;
  /** What it does to your week. */
  effect: string;
  /** The same line when "Krachttraining" is off. Absent: `effect` always holds. */
  effectNoStrength?: string;
  /**
   * The sentence when "Krachttraining" is off and this direction was chosen all the same. Absent: `line` always
   * holds.
   */
  lineNoStrength?: string;
  /**
   * Per week, where a moderate minute counts 1 and a hard one 2. With "Fitter worden" this is the lower limit for who
   * has no history; otherwise the start follows from your last four weeks.
   */
  minutes: Sourced<number>;
  strength: Sourced<number>;
  /** At most this share of the minutes may be hard. */
  hardShare: Sourced<number>;
  wave: Sourced<WaveShape | null>;
}

const WAVE_OF_FOUR = (step: number): WaveShape => ({ weeks: 4, step, lightCut: 0.35 });

export const DIRECTIONS: Readonly<Record<DirectionId, DirectionSpec>> = {
  maintain: {
    id: 'maintain',
    label: 'Fit blijven',
    line: 'Een vaste week die je kunt volhouden. Geen opbouw, geen eindpunt.',
    effect: '150 minuten en 2 keer kracht. Elke vierde week is lichter.',
    effectNoStrength: '150 minuten. Elke vierde week is lichter.',
    minutes: sourced(150, 'sterk', 'deel 3, de ondergrens van fit'),
    strength: sourced(2, 'sterk', 'deel 3, de ondergrens van fit'),
    hardShare: sourced(0.2, 'expert', 'deel 3, een standaardschema'),
    // No building up, but a lighter week every fourth week.
    wave: sourced(WAVE_OF_FOUR(0), 'expert', 'deel 3, opbouw zonder doel'),
  },
  improve: {
    id: 'improve',
    label: 'Fitter worden',
    line: 'Elke vier weken een stapje meer, en dan een lichtere week.',
    effect: 'Drie weken opbouwen met hoogstens 10% erbij per week, dan een lichte week.',
    minutes: sourced(120, 'afgeleid', 'deel 3, opbouw zonder doel'),
    strength: sourced(2, 'sterk', 'deel 3, de ondergrens van fit'),
    hardShare: sourced(0.2, 'expert', 'deel 3, een standaardschema'),
    wave: sourced(WAVE_OF_FOUR(0.1), 'expert', 'deel 3, opbouw zonder doel'),
  },
  stronger: {
    id: 'stronger',
    label: 'Sterker worden',
    line: 'Kracht staat voorop, duur loopt rustig mee.',
    effect: '3 keer kracht en 120 minuten rustige duur. In de vierde week loop je minder.',
    effectNoStrength: '120 minuten rustige duur. In de vierde week loop je minder.',
    // Only shown when "Sterker worden" was chosen before strength training was turned off.
    lineNoStrength: 'Je kracht staat uit, dus dit is nu vooral rustige duur.',
    minutes: sourced(120, 'afgeleid', 'deel 3, onderhouden is goedkoop'),
    strength: sourced(3, 'matig', 'deel 3, onderhouden is goedkoop'),
    hardShare: sourced(0.1, 'afgeleid', 'deel 3, sporten combineren'),
    wave: sourced(WAVE_OF_FOUR(0), 'expert', 'deel 3, opbouw zonder doel'),
  },
  easy: {
    id: 'easy',
    label: 'Rustig aan',
    line: 'Kort en zacht. Liever iets dan niets.',
    effect: '90 minuten en 1 keer kracht, elke week hetzelfde.',
    effectNoStrength: '90 minuten, elke week hetzelfde.',
    minutes: sourced(90, 'afgeleid', 'deel 3, de ondergrens van fit (minder doen heeft ook nut)'),
    strength: sourced(1, 'afgeleid', 'deel 3, onderhouden is goedkoop'),
    hardShare: sourced(0, 'afgeleid', 'deel 3, een standaardschema'),
    wave: sourced(null, 'expert', 'deel 3, opbouw zonder doel'),
  },
};

/** The guideline for movement (WHO): below this a week is called "onder de richtlijn". */
export const GUIDELINE_MINUTES = 150;
export const GUIDELINE_STRENGTH = 2;
/** Above this the guideline asks for nothing more. */
export const MINUTES_CEILING = 300;
/** "Fitter worden" never starts below this number of minutes. */
export const IMPROVE_FLOOR = 100;
/** What the card shows until you choose one. */
export const ADVICE_DIRECTION: DirectionId = 'maintain';
