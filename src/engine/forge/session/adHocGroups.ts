// Logging a loose training in two steps: first the sport, then at once the most ordinary training of that sport, with
// the exact choice after that. "Kracht" and "Anders" have no ordinary training, so there you choose first. Nothing
// here plans a session.

import type { SessionTemplate } from '../../../models/training';
import { SPORT_LABEL, templateSport } from '../../history/sports';
import { walkKind } from '../../route/routeTarget';

export type AdHocGroupKey = 'hiking' | 'running' | 'cycling' | 'strength' | 'other';

export const AD_HOC_GROUP_ORDER: readonly AdHocGroupKey[] = ['hiking', 'running', 'cycling', 'strength', 'other'];

export const AD_HOC_GROUP_LABEL: Record<AdHocGroupKey, string> = {
  hiking: SPORT_LABEL.hiking,
  running: SPORT_LABEL.running,
  cycling: SPORT_LABEL.cycling,
  strength: 'Kracht',
  other: 'Anders',
};

// Strength and "Anders" are left out on purpose: no training is a fair guess there.
const AD_HOC_DEFAULT_ID: Partial<Record<AdHocGroupKey, string>> = {
  hiking: 'tpl_walk',
  running: 'tpl_easy_run',
  cycling: 'tpl_bike',
};

// Strength is a type, not a sport. A recovery walk is a walk; the rest of recovery, a trip without a sport and a
// sport that only counts fall under "Anders".
export function adHocGroupOf(template: SessionTemplate): AdHocGroupKey {
  if (template.type === 'strength') return 'strength';
  if (walkKind(template) === 'recovery') return 'hiking';
  const sport = templateSport(template);
  return sport === 'hiking' || sport === 'running' || sport === 'cycling' ? sport : 'other';
}

/** Behind "Welke training precies?", and step two for strength and "Anders". */
export function adHocChoices(templates: SessionTemplate[], key: AdHocGroupKey): SessionTemplate[] {
  return templates.filter((t) => adHocGroupOf(t) === key).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
}

// The roles that rule a training out as a calm default.
const NOT_CALM = new Set(['hard_run', 'hard_load', 'hard_effort', 'test', 'race', 'start_only', 'descent', 'ruck', 'long']);

/** The fixed training if it exists, else the shortest calm one of that sport, else none. */
export function adHocDefault(templates: SessionTemplate[], key: AdHocGroupKey): SessionTemplate | undefined {
  if (key === 'strength' || key === 'other') return undefined;
  const list = adHocChoices(templates, key);
  const fixed = list.find((t) => t.id === AD_HOC_DEFAULT_ID[key]);
  if (fixed) return fixed;
  const calm = list.filter((t) => !(t.roles ?? []).some((r) => NOT_CALM.has(r)));
  return [...calm].sort((a, b) => (a.durationVariants?.full ?? 0) - (b.durationVariants?.full ?? 0))[0];
}

export function adHocGroups(templates: SessionTemplate[]): AdHocGroupKey[] {
  return AD_HOC_GROUP_ORDER.filter((key) => templates.some((t) => adHocGroupOf(t) === key));
}
