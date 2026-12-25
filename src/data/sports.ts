// The one source for the sports: name, pictogram, colour, traits and the types of intervals.icu. The lists elsewhere
// are derived from it. Imports nothing from engine/ or models/, so everything can read it without a circle.

import type { PictogramName } from '../components/core/pictograms';

/** 0 is none, 1 low, 2 medium, 3 high. */
export type TraitLevel = 0 | 1 | 2 | 3;

/** Derived from research and not tested: starting values. */
export interface SportTraits {
  /** Ground reaction force per step, jumping, landing. */
  impact: TraitLevel;
  /** Braking and descending: muscle damage. */
  eccentric: TraitLevel;
  /** Changes of direction and sprints. */
  stopStart: TraitLevel;
  upperBody: TraitLevel;
  technique: TraitLevel;
}

/** 'plan': the app plans it; 'fixed': a fixed appointment in the week; 'count': it only counts; 'off': nothing. */
export type SportRole = 'plan' | 'fixed' | 'count' | 'off';

export interface SportDefinition {
  id: string;
  label: string;
  /** The verb in running text ("hardlopen") and the name as a discipline in a goal. */
  verb: string;
  disciplineLabel: string;
  /** Undefined means that it has none of its own, on purpose. */
  pictogram: PictogramName | undefined;
  /** As var(--color-sport-...). */
  colorToken: string;
  traits: SportTraits;
  typicalIntensity: 'low' | 'moderate' | 'high';
  /** Whether the app can plan it. */
  plannable: boolean;
  roles: readonly SportRole[];
  /** The types of intervals.icu that belong to it. */
  externalKinds: readonly string[];
  /**
   * For when the calculation from the traits is wrong (engine/history/sportStress.ts#stressProfileOf). Cycling: the
   * legs work, without impact.
   */
  stressOverride?: Partial<SportStress>;
}

// The same shape as SessionStressProfile in models/prescription.ts, repeated here because this file imports nothing
// from models/.
type Load = 'none' | 'light' | 'moderate' | 'heavy';
interface SportStress {
  lowerBodyLoad: Load;
  impact: Load;
  eccentricLoad: Load;
  intensity: 'low' | 'moderate' | 'high';
  upperBodyLoad?: Load;
  cardioLoad?: Load;
}

export const SPORTS = [
  {
    id: 'running',
    label: 'Hardlopen',
    verb: 'hardlopen',
    disciplineLabel: 'Hardlopen',
    pictogram: 'lopen',
    colorToken: 'var(--color-sport-run)',
    traits: { impact: 3, eccentric: 2, stopStart: 0, upperBody: 0, technique: 1 },
    typicalIntensity: 'low',
    plannable: true,
    roles: ['plan', 'fixed', 'count', 'off'],
    externalKinds: ['Run', 'TrailRun', 'VirtualRun'],
  },
  {
    id: 'hiking',
    label: 'Wandelen',
    verb: 'wandelen',
    disciplineLabel: 'Wandelen / hiken',
    pictogram: 'wandelen',
    colorToken: 'var(--color-sport-walk)',
    traits: { impact: 1, eccentric: 1, stopStart: 0, upperBody: 0, technique: 0 },
    typicalIntensity: 'moderate',
    plannable: true,
    roles: ['plan', 'fixed', 'count', 'off'],
    externalKinds: ['Hike', 'Walk'],
  },
  {
    id: 'cycling',
    label: 'Fietsen',
    verb: 'fietsen',
    disciplineLabel: 'Fietsen',
    pictogram: 'fietsen',
    colorToken: 'var(--color-sport-stretch)',
    traits: { impact: 0, eccentric: 0, stopStart: 0, upperBody: 0, technique: 1 },
    typicalIntensity: 'moderate',
    plannable: true,
    roles: ['plan', 'fixed', 'count', 'off'],
    externalKinds: ['Ride', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide', 'Cyclocross', 'TrackRide', 'VirtualRide', 'Velomobile'],
    // The same load as tpl_bike in data/defaultProgram.ts, so a ride weighs the same in both.
    stressOverride: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'none', upperBodyLoad: 'none' },
  },
] as const satisfies readonly SportDefinition[];

/**
 * Sports that can count but that the app does not plan. The traits are derived and not tested. They have no colour of
 * their own because they are not planned. Tennis is not padel, on purpose.
 */
export const COUNTED_SPORTS = [
  {
    id: 'swimming',
    label: 'Zwemmen',
    verb: 'zwemmen',
    disciplineLabel: 'Zwemmen',
    pictogram: 'zwemmen',
    colorToken: 'var(--color-sage)',
    traits: { impact: 0, eccentric: 0, stopStart: 0, upperBody: 3, technique: 3 },
    typicalIntensity: 'moderate',
    plannable: false,
    roles: ['fixed', 'count', 'off'],
    externalKinds: ['Swim', 'OpenWaterSwim'],
  },
  {
    id: 'padel',
    label: 'Padel',
    verb: 'padel spelen',
    disciplineLabel: 'Padel',
    pictogram: 'padel',
    colorToken: 'var(--color-sage)',
    traits: { impact: 2, eccentric: 2, stopStart: 3, upperBody: 2, technique: 2 },
    typicalIntensity: 'moderate',
    plannable: false,
    roles: ['fixed', 'count', 'off'],
    externalKinds: ['Padel'],
  },
  {
    id: 'football',
    label: 'Voetbal',
    verb: 'voetballen',
    disciplineLabel: 'Voetbal',
    pictogram: 'voetbal',
    colorToken: 'var(--color-sage)',
    traits: { impact: 3, eccentric: 3, stopStart: 3, upperBody: 1, technique: 2 },
    typicalIntensity: 'high',
    plannable: false,
    roles: ['fixed', 'count', 'off'],
    externalKinds: ['Soccer'],
  },
  // Hardly any impact, some upper body and much technique, also derived. The pictogram is the one for stretching.
  {
    id: 'yoga',
    label: 'Yoga',
    verb: 'yoga doen',
    disciplineLabel: 'Yoga',
    pictogram: 'rekken',
    colorToken: 'var(--color-sage)',
    traits: { impact: 0, eccentric: 0, stopStart: 0, upperBody: 1, technique: 2 },
    typicalIntensity: 'low',
    plannable: false,
    roles: ['fixed', 'count', 'off'],
    externalKinds: ['Yoga'],
  },
] as const satisfies readonly SportDefinition[];

export type CountedSportId = (typeof COUNTED_SPORTS)[number]['id'];
/** Every sport the app knows, planned or only counted. */
export type AnySportId = SportId | CountedSportId;
export const ALL_SPORTS: readonly SportDefinition[] = [...SPORTS, ...COUNTED_SPORTS];
export const ALL_SPORT_IDS = ALL_SPORTS.map((s) => s.id) as AnySportId[];

export function anySportDefinition(id: AnySportId): SportDefinition {
  return ALL_SPORTS.find((s) => s.id === id) as SportDefinition;
}

/** Apart from sportOfExternalType, so these sports are only imported when you chose that. */
export function countedSportOfExternalType(type: string): CountedSportId | undefined {
  return COUNTED_SPORTS.find((s) => (s.externalKinds as readonly string[]).includes(type))?.id;
}

export type SportId = (typeof SPORTS)[number]['id'];

export const SPORT_IDS: SportId[] = SPORTS.map((s) => s.id);

export function sportDefinition(id: SportId): SportDefinition {
  return SPORTS.find((s) => s.id === id) as SportDefinition;
}

/** Undefined for strength and everything else. */
export function sportOfExternalType(type: string): SportId | undefined {
  return SPORTS.find((s) => (s.externalKinds as readonly string[]).includes(type))?.id;
}
