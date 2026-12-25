// What the Briefing says differently per way of training. The texts of a training (data/sessionStyle.ts,
// data/workoutStructure.ts) are written for the hill outside, and "terug naar beneden" is wrong on a treadmill. Only
// what differs is here. The structure stays the same; the names of the steps also go to the watch
// (engine/integrations/watchWorkout.ts). By the key of the way (data/modalities.ts) and then by the training.

import { flatVersionText } from '../text/flatVersion';

export interface PlaceBrief {
  /** The sentence in the head. */
  purpose?: string;
  /** The word after the sport in the head: "WANDELEN · TRAP" in the place of "· BERGOP". */
  styleLabel?: string;
  /** The label below the second key number ("8 × 1 min" and the label). */
  workLabel?: string;
  /** The third key number. Without `value` the one of the training stays, such as "RPE 8-9". */
  third?: { value?: string; label: string };
  stopSignals?: string[];
  /** From the old name of a step to the new name and explanation. */
  steps?: Record<string, { label: string; detail?: string }>;
  /** What it is good for, when the reasons of the training are not true here. */
  why?: string;
}

const TREADMILL_STEPS = {
  'Hard bergop': { label: 'Hard op de helling', detail: 'Band op 4 tot 5 procent, hard maar beheerst' },
  'Terug naar beneden': { label: 'Rustig op de band', detail: 'Helling en snelheid flink omlaag' },
};
const STAIR_STEPS = {
  'Hard bergop': { label: 'Stevig traplopen', detail: 'Stevig, je stap blijft netjes' },
  'Terug naar beneden': { label: 'Rustig doorstappen', detail: 'Langzaam doorstappen, niet stilstaan' },
};

const TREADMILL_HILLS: PlaceBrief = {
  workLabel: 'hard op de helling',
  third: { label: 'op de loopband' },
  stopSignals: ['je techniek rommelig wordt of je aan de handgrepen gaat hangen', 'je na 2 minuten rustig op de band nog niet hersteld bent'],
  steps: TREADMILL_STEPS,
};
const STAIR_HILLS: PlaceBrief = {
  styleLabel: 'trap',
  purpose: 'Klimkracht in je benen, in korte stevige blokken op de trap.',
  workLabel: 'stevig traplopen',
  third: { label: 'op de trap' },
  stopSignals: ['je stap slordig wordt of je op de handvatten gaat leunen', 'je na 2 minuten rustig doorstappen nog niet hersteld bent'],
  steps: STAIR_STEPS,
};

// Read when asked and not at the start, because the watch gets these names in Dutch whatever the language is.
const flatSteps = () => ({
  'Hard bergop': { label: flatVersionText.hardStep, detail: flatVersionText.hardDetail },
  'Terug naar beneden': { label: flatVersionText.easyStep, detail: flatVersionText.easyDetail },
});
const FLAT_BRIEF: Record<string, Record<string, () => PlaceBrief>> = {
  hill_blocks_flat: {
    tpl_hill_intervals: () => ({
      styleLabel: flatVersionText.style,
      purpose: flatVersionText.blocksPurpose,
      workLabel: flatVersionText.workLabel,
      third: { label: flatVersionText.onFlat },
      stopSignals: [flatVersionText.stopTechnique, flatVersionText.stopRecovery],
      steps: flatSteps(),
      why: flatVersionText.blocksWhy,
    }),
    // The descending is what this training is for, so the third fact says that it is missing.
    tpl_hills_descent: () => ({
      styleLabel: flatVersionText.style,
      purpose: flatVersionText.descentPurpose,
      workLabel: flatVersionText.workLabel,
      third: { value: flatVersionText.noDescent, label: flatVersionText.noDescentLabel },
      stopSignals: [flatVersionText.stopTechnique, flatVersionText.stopPain],
      steps: { ...flatSteps(), 'Afdalen herhalen': { label: flatVersionText.easyRun, detail: flatVersionText.easyRunDetail } },
      why: flatVersionText.blocksWhy,
    }),
  },
  long_run_flat: {
    tpl_long_run: () => ({
      purpose: flatVersionText.longPurpose,
      third: { value: flatVersionText.talk, label: flatVersionText.talkLabel },
      steps: { 'Lange duurloop': { label: flatVersionText.longStep, detail: flatVersionText.longDetail } },
      why: flatVersionText.longWhy,
    }),
  },
};

const PLACE_BRIEF: Record<string, Record<string, PlaceBrief>> = {
  incline_treadmill_intervals: {
    tpl_hill_intervals: TREADMILL_HILLS,
    // A treadmill has no descent, and the third fact says so.
    tpl_hills_descent: {
      purpose: 'Snelheid en klimkracht in één training.',
      workLabel: 'hard op de helling',
      third: { value: 'Geen afdaling', label: 'die mist op de band' },
      stopSignals: ['je techniek rommelig wordt of je aan de handgrepen gaat hangen', 'je scherpe pijn voelt'],
      steps: { ...TREADMILL_STEPS, 'Afdalen herhalen': { label: 'Rustig lopen', detail: 'Rustig op de band, lage helling' } },
    },
  },
  stairmaster_intervals: {
    tpl_hill_intervals: STAIR_HILLS,
    tpl_hills_descent: {
      purpose: 'Snelheid en klimkracht in één training.',
      styleLabel: 'trap',
      workLabel: 'stevig traplopen',
      third: { value: 'Geen afdaling', label: 'die mist op de StairMaster' },
      stopSignals: ['je stap slordig wordt of je op de handvatten gaat leunen', 'je scherpe pijn voelt'],
      steps: { ...STAIR_STEPS, 'Afdalen herhalen': { label: 'Rustig doorstappen', detail: 'Rustig tempo, niet stilstaan' } },
    },
  },
  // No elevation, as outside, but the talk test does hold.
  long_run_treadmill: {
    tpl_long_run: { third: { value: 'Praten kan', label: 'hele zinnen' }, stopSignals: ['het laatste kwartier voelt als een wedstrijd in plaats van rustig', 'je geen hele zinnen meer kunt praten: zet de band langzamer'] },
  },
  run_treadmill: {
    tpl_easy_run: { stopSignals: ['je geen hele zinnen meer kunt praten: zet de band langzamer', 'je benen nog zwaar zijn van de beentraining: loop de korte versie'] },
  },
  run_walk: {
    tpl_easy_run: { stopSignals: ['je in het loopstuk geen hele zinnen meer kunt praten: wandel langer', 'je benen nog zwaar zijn van de beentraining: loop de korte versie'] },
  },
};

export function placeBrief(templateId: string, placeKey: string | undefined): PlaceBrief | undefined {
  return placeKey ? (PLACE_BRIEF[placeKey]?.[templateId] ?? FLAT_BRIEF[placeKey]?.[templateId]?.()) : undefined;
}

/** For the tests. */
export function placeBriefKeys(): { place: string; templateId: string }[] {
  return Object.entries({ ...PLACE_BRIEF, ...FLAT_BRIEF }).flatMap(([place, byTemplate]) => Object.keys(byTemplate).map((templateId) => ({ place, templateId })));
}
