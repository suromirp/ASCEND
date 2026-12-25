// A sport ASCEND does not know (tennis, rowing, climbing). Your answer to where you feel it most fills in the traits,
// so it counts for your legs without code per sport. The week check reads only the sports in data/sports.ts; a custom
// sport counts in your legs and your week.

import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import type { SportTraits } from '../../data/sports';
import type { SessionTemplate } from '../../models/training';
import { stressProfileOf } from './sportStress';
import { resolveSportCounting } from './sportRole';
import { capitalize } from '../../utils/capitalize';

export type CustomFeel = 'legs' | 'arms' | 'whole';

export interface CustomSport {
  // custom_<type>, from the name the source gives the type.
  id: string;
  label: string;
  // The type as the source names it, for example "Tennis".
  type: string;
  feel: CustomFeel;
  role: 'count' | 'off';
}

export const FEEL_LABEL: Record<CustomFeel, string> = {
  legs: 'Vooral in mijn benen',
  arms: 'In mijn armen en schouders',
  whole: 'In mijn hele lijf',
};
export const FEEL_ADVICE: CustomFeel = 'whole';

// Derived, not tested. Legs: a ball sport or jumping. Arms: rowing, paddling, climbing. Whole body: in between.
const FEEL_TRAITS: Record<CustomFeel, SportTraits> = {
  legs: { impact: 2, eccentric: 1, stopStart: 2, upperBody: 0, technique: 1 },
  arms: { impact: 0, eccentric: 0, stopStart: 0, upperBody: 3, technique: 2 },
  whole: { impact: 1, eccentric: 1, stopStart: 1, upperBody: 2, technique: 2 },
};

export function customIdOf(type: string): string {
  return `custom_${type.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
}

// "VirtualRowing" or "Rock_Climbing" as plain words.
export function customLabelOf(type: string): string {
  const words = type.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return capitalize(words);
}

const MAX_CUSTOM = 20;

export function parseCustomSports(raw: unknown): { value: CustomSport[] | undefined; skipped: number } {
  if (raw === undefined) return { value: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const out: CustomSport[] = [];
  let skipped = 0;
  for (const r of raw) {
    const e = r && typeof r === 'object' ? (r as Record<string, unknown>) : {};
    const type = typeof e.type === 'string' && e.type.trim().length > 0 && e.type.length <= 60 ? e.type.trim() : undefined;
    const feel = (['legs', 'arms', 'whole'] as const).find((f) => f === e.feel);
    const role = e.role === 'count' || e.role === 'off' ? e.role : undefined;
    if (!type || !feel || !role || out.some((c) => c.type === type) || out.length >= MAX_CUSTOM) { skipped++; continue; }
    const label = typeof e.label === 'string' && e.label.trim().length > 0 && e.label.length <= 40 ? e.label.trim() : customLabelOf(type);
    out.push({ id: customIdOf(type), label, type, feel, role });
  }
  return { value: out.length > 0 ? out : undefined, skipped };
}

export function customTemplate(sport: CustomSport): SessionTemplate {
  return {
    id: `sport_${sport.id}`,
    name: sport.label,
    type: 'cardio',
    roles: ['counted_sport'],
    customSport: sport.id,
    durationVariants: { full: 60 },
    baseStressProfile: stressProfileOf({ traits: FEEL_TRAITS[sport.feel], typicalIntensity: 'moderate' }),
  };
}

// The custom sports that count.
export function countingCustomTemplates(settings: { customSports?: unknown; sportCounting?: unknown }): SessionTemplate[] {
  return (parseCustomSports(settings.customSports).value ?? []).filter((c) => c.role === 'count').map(customTemplate);
}

export interface CustomQuestion {
  type: string;
  label: string;
  activity: ExternalActivity;
}

// The new types that wait for an answer, newest first. None when "Vragen bij een nieuwe sport" is off.
export function pendingCustomSports(activities: readonly ExternalActivity[], settings: { customSports?: unknown; sportCounting?: unknown }, today: string): CustomQuestion[] {
  if (!resolveSportCounting(settings.sportCounting).askNew) return [];
  const known = new Set((parseCustomSports(settings.customSports).value ?? []).map((c) => c.type));
  const out = new Map<string, CustomQuestion>();
  for (const a of [...activities].sort((x, y) => y.start.localeCompare(x.start))) {
    if (!a.otherType || a.countedSport || known.has(a.otherType) || a.start.slice(0, 10) > today || out.has(a.otherType)) continue;
    out.set(a.otherType, { type: a.otherType, label: customLabelOf(a.otherType), activity: a });
  }
  return [...out.values()];
}

// With the question off a new type counts at once, with the advised traits.
export function autoCustomSports(activities: readonly ExternalActivity[], settings: { customSports?: unknown; sportCounting?: unknown }): CustomSport[] {
  if (resolveSportCounting(settings.sportCounting).askNew) return [];
  const known = new Set((parseCustomSports(settings.customSports).value ?? []).map((c) => c.type));
  const out: CustomSport[] = [];
  for (const a of activities) {
    if (!a.otherType || a.countedSport || known.has(a.otherType) || out.some((c) => c.type === a.otherType)) continue;
    out.push({ id: customIdOf(a.otherType), label: customLabelOf(a.otherType), type: a.otherType, feel: FEEL_ADVICE, role: 'count' });
  }
  return out;
}

export function customQuestionLine(q: CustomQuestion): string {
  return `Je deed iets nieuws: ${q.label.toLowerCase()}. Hoe telt dit?`;
}
