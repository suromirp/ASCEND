// A derived template per sport that ASCEND cannot plan but that counts, so its logs are read like any other training.
// It is never stored, and it is only in the list while the sport counts; otherwise the logs of that sport count
// nowhere.

import { COUNTED_SPORTS, anySportDefinition, type CountedSportId, type SportDefinition } from '../../data/sports';
import type { SessionTemplate } from '../../models/training';
import { stressProfileOf, type SportIntensity } from './sportStress';
import { resolveSportCounting, sportCounts } from './sportRole';
import { countingCustomTemplates } from './customSport';

const PREFIX = 'sport_';

export function sportTemplateId(sport: CountedSportId): string {
  return `${PREFIX}${sport}`;
}

// Reads the field of the template; the id is only a key to find it.
export function countedSportOfTemplate(template: Pick<SessionTemplate, 'countedSport'>): CountedSportId | undefined {
  return template.countedSport;
}

export function sportTemplate(sport: CountedSportId, intensity?: SportIntensity, opts: { restShort?: boolean } = {}): SessionTemplate {
  const def = anySportDefinition(sport) as SportDefinition;
  return {
    id: sportTemplateId(sport),
    name: def.label,
    type: 'cardio',
    roles: ['counted_sport'],
    countedSport: sport,
    durationVariants: { full: 60 },
    baseStressProfile: stressProfileOf(def, intensity ?? def.typicalIntensity),
    ...(opts.restShort ? { restShort: true } : {}),
  };
}

type CountingSettings = Parameters<typeof sportCounts>[0];

export function countingSportTemplates(settings: CountingSettings): SessionTemplate[] {
  const restShort = resolveSportCounting(settings.sportCounting).rest === 'korter';
  return COUNTED_SPORTS.filter((s) => sportCounts(settings, s.id)).map((s) => sportTemplate(s.id, undefined, { restShort }));
}

// A stored template with the same id goes first.
export function withCountingSports(templates: SessionTemplate[], settings: CountingSettings & { customSports?: unknown }): SessionTemplate[] {
  const ids = new Set(templates.map((t) => t.id));
  return [...templates, ...[...countingSportTemplates(settings), ...countingCustomTemplates(settings)].filter((t) => !ids.has(t.id))];
}

// For display only: every sport that can count by name, also when it does not yet. Never for the leg index or the
// planner.
export function withSportNames(templates: SessionTemplate[]): SessionTemplate[] {
  const ids = new Set(templates.map((t) => t.id));
  return [...templates, ...COUNTED_SPORTS.map((s) => sportTemplate(s.id)).filter((t) => !ids.has(t.id))];
}
