// How fast the planned minutes of runs and hikes build up. No choice here lifts the limit of 110% of the longest
// session in 30 days (Nielsen et al. 2025): tendons and bones adapt more slowly than heart and lungs. Stevig falls
// back to Standaard while the signals of the last 14 days say so, so that a bad patch never builds on.

import { hasSignificantPain } from '../body/pain';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { plannedRpeTop } from '../today/coach';
import { addDays } from '../../utils/dates';

import type { Ambition } from './ambitionLevels';

const SIGNAL_DAYS = 14;

export interface EffectiveAmbition {
  chosen: Ambition;
  effective: Ambition;
  /** Why Stevig is on hold, in one sentence for the screen. */
  reason?: string;
}

export function effectiveAmbition(
  chosen: Ambition | undefined,
  logs: SessionLog[],
  templateById: Map<string, SessionTemplate>,
  program: Program | null | undefined,
  today: string,
): EffectiveAmbition {
  const c = chosen ?? 'standaard';
  if (c !== 'stevig') return { chosen: c, effective: c };
  const since = addDays(today, -SIGNAL_DAYS);
  const recent = logs.filter((l) => l.completedDate >= since && l.completedDate <= today);
  if (recent.some(hasSignificantPain)) {
    return { chosen: c, effective: 'standaard', reason: 'Je gaf de afgelopen twee weken pijn aan na een training.' };
  }
  const heavy = recent.filter((l) => {
    if (l.subjectiveFeel === 'worse') return true;
    const t = templateById.get(l.templateId);
    const top = t && l.rpe !== undefined ? plannedRpeTop(t, l.completedDate, program) : undefined;
    return top !== undefined && l.rpe! >= top + 2;
  });
  if (heavy.length >= 2) {
    return { chosen: c, effective: 'standaard', reason: `${heavy.length} trainingen voelden de afgelopen twee weken zwaarder dan gepland.` };
  }
  return { chosen: c, effective: c };
}

