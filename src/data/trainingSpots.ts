// A place to train climbing and descending: one of your own (storage/route/ownSpots.ts) or an open one
// (engine/route/openPlaces.ts).

export type SpotUse = 'bergop' | 'bergaf' | 'trap' | 'rugzak' | 'heuvelintervallen' | 'lange tocht' | 'vlak' | 'duurloop';

// One measured climb. Heights from the AHN elevation model (bare ground, ±0.5 m) or Climbfinder; lengths along a
// straight line unless the source measured the road.
interface SpotClimb {
  name: string;
  lengthM: number;
  gainM: number;
  gradePct: number;
  surface: string;
}

/**
 * What a training of data/defaultProgram.ts looks like at this spot. `limited`: possible here, but another spot fits
 * better, and the text says which.
 */
export interface SpotSession {
  templateId: string;
  how: string;
  limited?: boolean;
}

export interface TrainingSpot {
  id: string;
  name: string;
  place: string;
  province: string;
  lat: number;
  lon: number;
  /** A parking or starting point, the top, or the middle of the area. */
  coordType: 'start' | 'top' | 'gebied';
  /** "Trap", "Stuwwal", "Duinen". */
  kind: string;
  /** Stairs, whatever `kind` says. */
  stairs?: true;
  /** The highest point, in metres above NAP. */
  topM?: number;
  /** The height difference of one climb or one time up the stairs, in metres. */
  climbM?: number;
  /** What a training there gives. */
  example: string;
  uses: SpotUse[];
  terrain?: string;
  access: string;
  /** In a straight line. */
  station?: { name: string; km: number };
  tip?: string;
  caveat?: string;
  sources: { label: string; url: string }[];
  /** A spot without these gets its trainings from `uses` (engine/route/trainingSpots.ts#spotTrainings). */
  sessions?: SpotSession[];
  climbs?: SpotClimb[];
  parking?: string;
  lighting?: string;
}

/** For who has no hill nearby. */
export const FLAT_COUNTRY_TIPS: string[] = [
  'Een trappenhuis telt ook: het aantal verdiepingen keer 3 m is je D+ en D−. Loop bewust naar beneden, juist dat traint bergaf.',
  'Doe bergaf langzaam en gecontroleerd. Je bovenbenen remmen bij elke stap; dat is wat op een bergtocht het meest pijn doet.',
  'Een loopband of trapmachine traint alleen bergop. Voor bergaf heb je een echte trap, heuvel of duin nodig.',
  'Doe je eerste flinke afdaling minstens 2 weken voor vertrek, en blijf daarna af en toe bergaf trainen, zodat je benen beschermd blijven.',
];
