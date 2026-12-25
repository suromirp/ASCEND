// Apart from `kindAmount.ts`, so `substitutions.ts` can read it without pulling in the week check.

import { KIND_AMOUNT_FACTOR, TRAINING_KINDS, type KindAmount, type TrainingKindId } from '../../data/trainingKinds';
import { defaultRolesOf } from '../../data/templateRoles';
import type { SessionTemplate, TemplateRole } from '../../models/training';
import { templateSport } from '../history/sports';
import { hasRole, isTestOrRace } from './templateRoles';

// An older stored template does not know the roles 'strength' and 'ruck' yet, so the roles of its id count too.
function carries(t: SessionTemplate, role: TemplateRole): boolean {
  return hasRole(t, role) || defaultRolesOf(t.id).includes(role);
}

/** Undefined for rest, a test, a race and a sport that only counts along. */
export function trainingKindOf(t: SessionTemplate): TrainingKindId | undefined {
  if (t.type === 'recovery' || t.countedSport || isTestOrRace(t)) return undefined;
  if (t.type === 'strength' || carries(t, 'strength')) return 'strength';
  for (const k of TRAINING_KINDS) {
    if (k.id === 'strength' || k.id === 'cycling' || !k.role) continue;
    if (carries(t, k.role)) return k.id;
  }
  if (templateSport(t) === 'cycling') return 'cycling';
  if (templateSport(t) === 'running') return 'easy';
  return undefined;
}

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Rounded to 5 minutes and never below 15. `cap` is the 110% of the longest session in 30 days, when that is known. */
export function scaledMinutes(minutes: number, amount: KindAmount | undefined, cap?: number): number {
  if (!amount) return minutes;
  const scaled = Math.max(15, round5(minutes * KIND_AMOUNT_FACTOR[amount]));
  return amount === 'more' && cap !== undefined ? Math.max(minutes, Math.min(scaled, cap)) : scaled;
}

