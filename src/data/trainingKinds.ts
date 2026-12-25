// The kinds of training for "Hoeveel per soort". A template belongs to a kind through its role
// (engine/planning/templateRoles.ts), never through a list of ids here. Imports nothing from engine/.

import type { TemplateRole } from '../models/training';

export type TrainingKindId = 'strength' | 'easy' | 'long' | 'hard' | 'ruck' | 'cycling';

export interface TrainingKind {
  id: TrainingKindId;
  label: string;
  /** Cycling has none: it is a sport and no role. */
  role?: TemplateRole;
  /** Only shown with a trek as goal. */
  onlyWithTrek?: boolean;
}

/** The order also decides which kind a template gets: a long run is easy too, but counts as "Lange duur". */
export const TRAINING_KINDS: readonly TrainingKind[] = [
  { id: 'strength', label: 'Kracht', role: 'strength' },
  { id: 'long', label: 'Lange duur', role: 'long' },
  { id: 'hard', label: 'Harde training', role: 'hard_run' },
  { id: 'ruck', label: 'Rugzakwandeling', role: 'ruck', onlyWithTrek: true },
  { id: 'easy', label: 'Rustige duur', role: 'easy_pace' },
  { id: 'cycling', label: 'Fietsen' },
];

export type KindAmount = 'less' | 'more';
export type KindAmountMap = Partial<Record<TrainingKindId, KindAmount>>;

export const KIND_AMOUNT_LABEL: Record<KindAmount | 'normal', string> = { less: 'Minder', normal: 'Normaal', more: 'Meer' };

/** Fifteen percent shorter or longer, rounded to 5 minutes. */
export const KIND_AMOUNT_FACTOR: Record<KindAmount, number> = { less: 0.85, more: 1.15 };
