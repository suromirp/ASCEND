// ASCEND: het blad Krachtblok na Doel afsluiten (Krachtblok-wizard, fase 7, docs/ontwerp/Krachtblok wizard ontwerp en
// bouwplan 2026-12-05.md onderdeel 9). Sluit je een bergdoel af terwijl je krachtdoel Sterk voor de berg is, dan zegt
// het blad dat in één regel en laat het de keuze bij jou. Niets verandert: de flow Doel afsluiten blijft zoals hij is
// en het Krachtblok verandert alleen via de Krachtblok-pagina met Akkoord.
// Puur: geen React, geen opslag.

import type { TrainingGoal } from '../models/goals';
import { addDays } from '../utils/dates';
import { goalKindOf } from './goalLabels';
import { readGoalClosing } from './goalClosingState';
import { MOUNTAIN_KINDS } from './mountainMuscles';
import type { StrengthAim } from './strengthSettings';
import { steeringGoals } from './wishGoal';

export const MOUNTAIN_CLOSED_LINE = 'Je bergdoel is afgesloten. Past je Krachtblok nog?';
// Hoe lang na het afsluiten de regel blijft staan.
export const MOUNTAIN_CLOSED_DAYS = 28;

const isMountain = (g: TrainingGoal) => {
  const kind = goalKindOf(g);
  return kind === undefined || MOUNTAIN_KINDS.has(kind);
};

// De regel, of niets. Alleen bij Sterk voor de berg, als er geen ander bergdoel meer loopt en het laatste bergdoel
// minder dan 28 dagen geleden is afgesloten (een doel dat je teruggezet hebt, is weer actief en telt niet).
export function mountainClosedLine(args: { aim: StrengthAim; goals: readonly TrainingGoal[]; today: string; goalWithoutDate?: unknown }): string | undefined {
  if (args.aim !== 'lopen_bergen') return undefined;
  if (steeringGoals(args.goals, args).some((g) => (g.status === 'active' || g.status === 'paused') && isMountain(g))) return undefined;
  const since = addDays(args.today, -MOUNTAIN_CLOSED_DAYS);
  const recent = args.goals.some((g) => {
    if (g.status !== 'completed' || !isMountain(g)) return false;
    const closing = readGoalClosing(g.closing);
    return !!closing && closing.closedAt.slice(0, 10) >= since;
  });
  return recent ? MOUNTAIN_CLOSED_LINE : undefined;
}
