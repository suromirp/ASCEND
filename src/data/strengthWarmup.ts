// ASCEND: de warming-up voor een krachtdag, ongeveer 3 minuten: only
// what demonstrably helps or is cheap and well argued (production feedback:
// "de combi van nuttig en snel, de workouts zelf zijn al lang")
// (docs/onderzoek/Warming up voor krachttraining.md). What the research
// supports most is the specific part: one or two warm-up sets of the first
// exercise, which Forge does itself (engine/warmup.ts). Light cardio only when
// you're not warm yet (Barroso 2013). Short dynamic drills, no long static holds
// (Behm e.a. 2016). The shoulder drills follow the handball programme that lowered
// shoulder problems (Andersson e.a. 2017); the ankle and hip drills are for squat depth.
//
// Een stap is een plek (slot) met oefeningen die hetzelfde werk doen, beste eerst. De
// vervangers zijn afgeleid, niet los onderzocht; elke plek heeft er een zonder gereedschap
// (docs/beslissingen/2026-11-29-warming-up-kracht.md, engine/warmupPlan.ts).
//
// Video's (I-270 stap 2): elke videoUrl is een korte demonstratie van een ziekenhuis, fysiotherapie- of
// revalidatiekliniek, erkende sportorganisatie (Special Olympics, NASM, BESS, Concept2) of zorgbedrijf (Hinge
// Health, Bupa); geen influencers met merch of supplementen. Op 2 december 2026 elk via YouTube oEmbed gecontroleerd
// op titel en kanaal. Een link die niet te controleren is, komt er niet in (de beweging heeft dan geen videoUrl).

import type { MuscleGroup } from '../models/exercise';

// Gereedschap dat niet elke sportschool heeft. Dumbbells en eigen gewicht zijn er altijd
// in een sportschool; buiten de sportschool alleen eigen gewicht.
export type WarmupGear = 'band' | 'kabel' | 'roeier' | 'fiets' | 'loopband';
export type WarmupNeed = WarmupGear | 'dumbbell';

export const WARMUP_GEAR: WarmupGear[] = ['band', 'kabel', 'roeier', 'fiets', 'loopband'];
// Wat een gewone sportschool heeft, zonder elastiek (keuze van de eigenaar).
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
  amount: string; // "60 sec", "15 keer", "12 per arm"
  seconds: number; // werktijd voor de timer
  // Per kant: de timer geeft halverwege een teken.
  sides?: 2;
  note?: string;
  // Afwezig: eigen gewicht.
  needs?: WarmupNeed;
  videoUrl?: string;
  // Het plaatje bij de beweging (I-270 stap 1, docs/beslissingen/2026-12-02-plaatjes-bij-opwarmen.md): een oefening uit de
  // bibliotheek met dezelfde beweging (haar tekening, anders haar spierkaart), of anders de eigen spieren voor de
  // spierkaart. Elke beweging heeft er een van de twee (engine/warmupArt.test.ts).
  art?: string;
  muscles?: { primary: MuscleGroup[]; secondary?: MuscleGroup[] };
}

export interface WarmupSlot {
  id: string;
  title: string; // de naam in het blad Ruilen
  does: string; // wat de plek doet, één zin
  moves: WarmupMove[]; // beste eerst; de eerste die kan is het advies
}

interface WarmupBlock {
  title: string;
  // Alleen als je koud bent: telt niet mee in de teller en niet in de minuten.
  optional?: boolean;
  slots: WarmupSlot[];
  // Een blok zonder plekken (de opwarmsets): alleen een gedimde regel in plaats van de kop; de tijd telt mee.
  line?: string;
  seconds?: number;
}

export interface StrengthWarmup {
  id: 'boven' | 'benen';
  blocks: WarmupBlock[];
  short: string; // als er maar 3 minuten zijn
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
