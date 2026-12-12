// ASCEND: het loopbandkaartje (I-389). Bij een intervalsessie op de loopband staan de stappen als korte lijst:
// helling, tempo, duur en rust per interval, zodat je ze in de profielbouwer van de band kunt tikken. Alleen
// tekst uit het plan van de week (engine/workoutPlan.ts); er is geen loopbandkoppeling. Helling en tempo zijn
// bereiken, geen voorschrift: het tempo volgt de inspanning (RPE) en de band moet het volhouden.

import type { PlanStep, WorkoutPlan } from './workoutPlan';
import { formatClock } from './workoutPlan';
import { INTENSITY } from '../data/workoutStructure';
import { findModalityByKey } from '../data/modalities';

export interface TreadmillCard {
  title: string;
  // Eén regel per stap, herhalingen ingesprongen onder "Herhaal n×".
  lines: string[];
  // Dezelfde regels met kop, zoals ze op het klembord komen.
  text: string;
}

// Per manier met een band: de helling van de harde en de rustige stap. De band op helling heeft de helling uit
// data/modalities.ts (4 tot 5 procent, rust flink omlaag); de vlakke band heeft er geen.
const INCLINE: Record<string, { work?: string; easy?: string } | undefined> = {
  incline_treadmill_intervals: { work: '4 tot 5%', easy: '0 tot 1%' },
  run_treadmill: {},
};

const EASY_PACE: Partial<Record<PlanStep['kind'], string>> = {
  warmup: 'rustig, hele zinnen',
  cooldown: 'rustig, hele zinnen',
  recover: 'wandelen of heel rustig joggen',
};

function stepLine(step: PlanStep, incline: { work?: string; easy?: string }, indent: string): string {
  const work = step.kind === 'work' || step.intensity >= 4;
  const level = INTENSITY[step.intensity];
  const slope = work ? incline.work : incline.easy;
  const pace = work ? `${level.label.toLowerCase()}, ${level.rpe}` : EASY_PACE[step.kind] ?? `${level.label.toLowerCase()}, ${level.rpe}`;
  const name = step.kind === 'recover' ? 'Rust' : step.kind === 'work' ? 'Hard' : step.kind === 'warmup' ? 'Warming-up' : step.kind === 'cooldown' ? 'Uitlopen' : step.label;
  const parts = [name, formatClock(step.seconds), ...(slope ? [`helling ${slope}`] : []), `tempo ${pace}`];
  return `${indent}${parts.join(' · ')}`;
}

// undefined als de manier geen band is of de training geen herhalingen heeft.
export function treadmillCard(plan: WorkoutPlan | undefined, placeKey: string | undefined, name: string): TreadmillCard | undefined {
  const incline = placeKey ? INCLINE[placeKey] : undefined;
  if (!plan || !incline) return undefined;
  if (!plan.items.some((it) => 'repeat' in it)) return undefined;
  const lines = plan.items.flatMap((it) =>
    'step' in it
      ? [stepLine(it.step, incline, '')]
      : [`Herhaal ${it.repeat}×`, ...it.steps.map((s) => stepLine(s, incline, '   '))],
  );
  const title = `${name}, op de loopband`;
  return { title, lines, text: [title, ...lines].join('\n') };
}

export const TREADMILL_HINT = 'Op de band? Kies de band voor het kaartje.';

// De ene regel die naar Anders kiezen wijst (I-394): alleen bij herhalingen, alleen als de plek buiten of onbepaald
// is (een band, trap of andere binnenplek heeft zijn eigen weergave), alleen als kiezen kan en je niet al een
// route aan het kiezen bent.
export function treadmillHint(plan: WorkoutPlan | undefined, placeKey: string | undefined, canAnother: boolean, choosingRoute: boolean): string | undefined {
  if (!plan || !canAnother || choosingRoute) return undefined;
  if (!plan.items.some((it) => 'repeat' in it)) return undefined;
  const env = findModalityByKey(placeKey)?.environment;
  if (placeKey && env !== 'outdoor') return undefined;
  return TREADMILL_HINT;
}
