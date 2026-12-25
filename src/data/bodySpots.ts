// The spots you can point at on the figure of Lichaam: a muscle or a joint, on the front or the back, on the plane of
// 200 by 440. Left and right are those of the person, not of who looks. engine/body/bodyMap.ts searches this list.

export type BodyView = 'front' | 'back';
/** 'midden' only for the spots along the spine (BodySpot.middle). */
export type BodySide = 'links' | 'rechts' | 'midden';

export interface BodySpot {
  id: string;
  view: BodyView;
  /** "Rechterknie". */
  name: string;
  /** The muscle or the joint, in one line. */
  muscle: string;
  /** Below the title of the spot: "Voorkant, rond de knieschijf". */
  where: string;
  side?: BodySide;
  /** A spot along the spine: the side is "Links", "Midden", "Rechts" or "Beide". */
  middle?: boolean;
  /** The centre and half the width and height on the plane of 200 by 440. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /**
   * Names from BODY_PART_OPTIONS (data/bodyAreas.ts). A complaint is stored under the first; the others belong to the
   * spot too.
   */
  injuryParts: string[];
  /**
   * `stretchAreaIds` are groups from PROBLEM_AREAS (data/stretches.ts); `extraStretches` are names from the other
   * lists of that file.
   */
  stretchAreaIds: string[];
  extraStretches?: string[];
  /** The key in data/bodyCare.ts. */
  care: string;
}

type Half = Omit<BodySpot, 'id' | 'name' | 'side' | 'cx'>;

// On the front the right side of the person stands on the left of the screen, on the back the other way round.
function pair(id: string, view: BodyView, label: string, cxRight: number, half: Half): BodySpot[] {
  const mirror = 200 - cxRight;
  const rightX = view === 'front' ? cxRight : mirror;
  const leftX = view === 'front' ? mirror : cxRight;
  return [
    { ...half, id: `${id}-r`, name: `Rechter${label}`, side: 'rechts', cx: rightX },
    { ...half, id: `${id}-l`, name: `Linker${label}`, side: 'links', cx: leftX },
  ];
}

const FRONT: BodySpot[] = [
  {
    id: 'nek', view: 'front', name: 'Nek', muscle: 'Nekspieren en traps', where: 'Voorkant, de hals en de zijkant van de nek',
    cx: 100, cy: 56, rx: 9, ry: 7, middle: true, injuryParts: ['Nek'], stretchAreaIds: ['nek'], care: 'nek',
  },
  ...pair('schouder', 'front', 'schouder', 62, {
    view: 'front', muscle: 'Delts', where: 'Voorkant, rond het schoudergewricht',
    cy: 82, rx: 9, ry: 13, injuryParts: ['Schouder'], stretchAreaIds: ['schouders'], care: 'schouder',
  }),
  {
    id: 'borst', view: 'front', name: 'Borst', muscle: 'Pecs', where: 'Voorkant, de borstspier',
    cx: 100, cy: 94, rx: 22, ry: 10, injuryParts: ['Borst'], stretchAreaIds: ['schouders'], extraStretches: ['Deurpost borststretch'], care: 'borst',
  },
  {
    id: 'buik', view: 'front', name: 'Buik en romp', muscle: 'Romp: buik en zijkant', where: 'Voorkant, buik en zijkant van de romp',
    cx: 100, cy: 150, rx: 13, ry: 30, injuryParts: ['Buik'], stretchAreaIds: ['onderrug'], extraStretches: ['Staande zijwaartse rek (side-bend)'], care: 'buik',
  },
  ...pair('pols', 'front', 'pols en onderarm', 47, {
    view: 'front', muscle: 'Onderarmen', where: 'Voorkant, de onderarm tot de pols',
    cy: 174, rx: 6, ry: 18, injuryParts: ['Pols', 'Onderarm'], stretchAreaIds: ['polsen'], care: 'onderarm',
  }),
  ...pair('heup', 'front', 'heup en lies', 80, {
    view: 'front', muscle: 'Heupbuigers en adductoren', where: 'Voorkant, de heup en de lies',
    cy: 212, rx: 10, ry: 8, injuryParts: ['Heup'], stretchAreaIds: ['heup'], extraStretches: ['Hip flexor-stretch (lunge-stretch)'], care: 'heup',
  }),
  ...pair('dij', 'front', 'dij', 83, {
    view: 'front', muscle: 'Quadriceps', where: 'Voorkant, het bovenbeen',
    cy: 258, rx: 11, ry: 26, injuryParts: ['Quadriceps'], stretchAreaIds: ['quadriceps'], care: 'dij',
  }),
  ...pair('knie', 'front', 'knie', 85, {
    view: 'front', muscle: 'Knieschijf en kniepees', where: 'Voorkant, rond de knieschijf',
    cy: 305, rx: 8, ry: 9, injuryParts: ['Knie'], stretchAreaIds: ['quadriceps', 'kuiten', 'heup'], care: 'knie',
  }),
  ...pair('scheen', 'front', 'scheen', 83, {
    view: 'front', muscle: 'Tibialis', where: 'Voorkant, het onderbeen langs het scheenbeen',
    cy: 352, rx: 6, ry: 22, injuryParts: ['Scheen'], stretchAreaIds: ['kuiten'], care: 'scheen',
  }),
  ...pair('enkel', 'front', 'enkel en voet', 86, {
    view: 'front', muscle: 'Enkelbanden en voetboog', where: 'Voorkant, de enkel en de voet',
    cy: 404, rx: 10, ry: 8, injuryParts: ['Enkel', 'Voet'], stretchAreaIds: ['kuiten'], care: 'enkel',
  }),
];

const BACK: BodySpot[] = [
  {
    id: 'nek-a', view: 'back', name: 'Nek', muscle: 'Traps en nekspieren', where: 'Achterkant, de nek',
    cx: 100, cy: 58, rx: 9, ry: 7, middle: true, injuryParts: ['Nek'], stretchAreaIds: ['nek'], care: 'nek',
  },
  {
    id: 'bovenrug', view: 'back', name: 'Schouders en bovenrug', muscle: 'Traps en schouderbladen', where: 'Achterkant, tussen en boven de schouderbladen',
    cx: 100, cy: 96, rx: 26, ry: 16, middle: true, injuryParts: ['Bovenrug', 'Schouder'], stretchAreaIds: ['schouders'], care: 'bovenrug',
  },
  {
    id: 'onderrug', view: 'back', name: 'Onderrug', muscle: 'Onderrugspieren', where: 'Achterkant, onder de ribben tot het bekken',
    cx: 100, cy: 168, rx: 16, ry: 16, middle: true, injuryParts: ['Onderrug'], stretchAreaIds: ['onderrug'], care: 'onderrug',
  },
  ...pair('bil', 'back', 'bil', 84, {
    view: 'back', muscle: 'Bilspieren en piriformis', where: 'Achterkant, de bil',
    cy: 216, rx: 13, ry: 13, injuryParts: ['Bil', 'Heup'], stretchAreaIds: ['bilspieren'], care: 'bil',
  }),
  ...pair('ham', 'back', 'hamstring', 84, {
    view: 'back', muscle: 'Hamstrings', where: 'Achterkant, het bovenbeen',
    cy: 268, rx: 10, ry: 24, injuryParts: ['Hamstring'], stretchAreaIds: ['hamstrings'], care: 'hamstring',
  }),
  ...pair('kuit', 'back', 'kuit', 84, {
    view: 'back', muscle: 'Kuiten', where: 'Achterkant, het onderbeen',
    cy: 336, rx: 10, ry: 20, injuryParts: ['Kuit'], stretchAreaIds: ['kuiten'], care: 'kuit',
  }),
  ...pair('achilles', 'back', 'achillespees', 87, {
    view: 'back', muscle: 'Achillespees', where: 'Achterkant, boven de hiel',
    cy: 390, rx: 4, ry: 10, injuryParts: ['Achillespees'], stretchAreaIds: ['kuiten'], care: 'achilles',
  }),
];

export const BODY_SPOTS: BodySpot[] = [...FRONT, ...BACK];

/** Where an old link to a group of stretches (/stretches/:areaId) goes now. */
export const STRETCH_AREA_SPOT: Record<string, string> = {
  nek: 'nek',
  schouders: 'bovenrug',
  onderrug: 'onderrug',
  kuiten: 'kuit-r',
  heup: 'heup-r',
  bilspieren: 'bil-r',
  hamstrings: 'ham-r',
  quadriceps: 'dij-r',
  polsen: 'pols-r',
};
