// A tocht is a trek of your own next to the main goal, stored as a leave period of the kind 'trek' with its details
// on it. So the planning around it is that of engine/week/leave.ts, and changing or removing the tocht takes the
// period with it. It never changes the progress of the main goal by itself: a walk you log counts like any other.

import type { LeavePeriod, TrekDetails, TrekImportance, TrekTerrain } from '../../models/leave';
import { addDays, daysBetween } from '../../utils/dates';
import { dayCount, isTrekHeight, TREK_HEIGHT_RANGE } from '../week/leave';
import { formatNumberNL } from '../../utils/number';
import { trekLightDaysBefore } from './trekTaper';
import { kgLabel } from '../../utils/kg';
import { roundCoordinate } from '../../integrations/openMeteo';

export const TREK_TERRAINS: TrekTerrain[] = ['flat_trail', 'uneven_trail', 'mountain', 'snow'];
export const TREK_TERRAIN_LABEL: Record<TrekTerrain, string> = {
  flat_trail: 'Vlak',
  uneven_trail: 'Heuvels',
  mountain: 'Bergen',
  snow: 'Sneeuw',
};

export const TREK_IMPORTANCES: TrekImportance[] = ['training', 'goal'];
export const TREK_IMPORTANCE_LABEL: Record<TrekImportance, string> = {
  training: 'Training onderweg',
  goal: 'Doel, fris aan de start',
};

/** `goal` is how the text names your goal (goalRef). */
export function trekImportanceHint(importance: TrekImportance, days: number, goal = 'je doel'): string {
  if (importance === 'training') return `Geen afbouw. Alleen de dag ervoor en erna blijft licht. De tocht telt als training richting ${goal}.`;
  const n = trekLightDaysBefore(days, 'goal');
  return `De ${n} dagen ervoor blijven licht, zodat je fris vertrekt. De tocht telt ook als training richting ${goal}.`;
}

export const MAX_TREK_DAYS = 30;
const MAX_PACK_KG = 40;

export interface TrekDraft {
  name: string;
  startDate: string;
  days: number;
  terrain: TrekTerrain;
  packKg?: number;
  /** Only for mountains or snow. */
  highestM?: number;
  /** A place of your own for the mountain weather, only for mountains or snow. */
  place?: TrekPlace;
  tent: boolean;
  importance: TrekImportance;
}

export type TrekPlace = NonNullable<TrekDetails['place']>;

const PLACE_NAME_MAX = 60;

/** Coordinates are stored on two decimals. A broken place gives undefined, and the tocht itself stays. */
export function parseTrekPlace(raw: unknown): TrekPlace | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const p = raw as Record<string, unknown>;
  if (typeof p.name !== 'string' || p.name.trim() === '' || typeof p.lat !== 'number' || typeof p.lon !== 'number') return undefined;
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return undefined;
  return { name: p.name.trim().slice(0, PLACE_NAME_MAX), lat: roundCoordinate(p.lat), lon: roundCoordinate(p.lon) };
}

export const hasHeight = (terrain: TrekTerrain): boolean => terrain === 'mountain' || terrain === 'snow';

/** The message to show, or undefined when all is fine. */
export function validateTrekDraft(draft: TrekDraft, today: string): string | undefined {
  if (!draft.name.trim()) return 'Geef de tocht een naam.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.startDate)) return 'Kies een startdatum.';
  if (!Number.isInteger(draft.days) || draft.days < 1) return 'Een tocht duurt minstens één dag.';
  if (draft.days > MAX_TREK_DAYS) return `Langer dan ${MAX_TREK_DAYS} dagen? Controleer het aantal dagen.`;
  if (addDays(draft.startDate, draft.days - 1) < today) return 'Deze tocht is al voorbij.';
  if (draft.packKg !== undefined && (!Number.isFinite(draft.packKg) || draft.packKg < 0 || draft.packKg > MAX_PACK_KG)) return `Een rugzak van 0 tot ${MAX_PACK_KG} kg.`;
  if (hasHeight(draft.terrain) && draft.highestM !== undefined && !isTrekHeight(draft.highestM)) return `Een hoogste punt van ${formatNumberNL(TREK_HEIGHT_RANGE[0], 0)} tot ${formatNumberNL(TREK_HEIGHT_RANGE[1], 0)} m.`;
  return undefined;
}

/** `id` stays the same when you change a tocht, so that the stored period is replaced and never doubled. */
export function trekToPeriod(draft: TrekDraft, id: string): LeavePeriod {
  const trek: TrekDetails = {
    name: draft.name.trim(),
    terrain: draft.terrain,
    ...(draft.packKg !== undefined && draft.packKg > 0 ? { packKg: draft.packKg } : {}),
    ...(hasHeight(draft.terrain) && isTrekHeight(draft.highestM) ? { highestM: Math.round(draft.highestM) } : {}),
    ...(hasHeight(draft.terrain) && parseTrekPlace(draft.place) ? { place: parseTrekPlace(draft.place) } : {}),
    tent: draft.tent,
    importance: draft.importance,
  };
  return { id, kind: 'trek', startDate: draft.startDate, endDate: addDays(draft.startDate, draft.days - 1), trek };
}

export function periodToTrekDraft(period: LeavePeriod): TrekDraft | undefined {
  if (!period.trek) return undefined;
  return {
    name: period.trek.name, startDate: period.startDate, days: dayCount(period), terrain: period.trek.terrain,
    packKg: period.trek.packKg, highestM: period.trek.highestM, place: period.trek.place, tent: period.trek.tent, importance: period.trek.importance,
  };
}

export function trekPeriods(periods: LeavePeriod[] | undefined): LeavePeriod[] {
  return (periods ?? []).filter((p) => p.kind === 'trek' && !!p.trek).sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
}

export interface NextTrek {
  period: LeavePeriod;
  trek: TrekDetails;
  /** Whole days until the first day. 0 is today, negative is underway. */
  daysUntil: number;
  underway: boolean;
}

/** The first tocht that is not over yet and starts before the day of the main goal. One that is underway counts. */
export function nextTrek(periods: LeavePeriod[] | undefined, today: string, goalDay?: string): NextTrek | undefined {
  const period = trekPeriods(periods).find((p) => p.endDate >= today && (!goalDay || p.startDate < goalDay));
  if (!period?.trek) return undefined;
  const daysUntil = daysBetween(today, period.startDate);
  return { period, trek: period.trek, daysUntil, underway: daysUntil < 0 };
}

export function whenText(next: Pick<NextTrek, 'daysUntil' | 'underway'>): string {
  if (next.underway) return 'bezig';
  if (next.daysUntil === 0) return 'vandaag';
  if (next.daysUntil === 1) return 'morgen';
  return `over ${next.daysUntil} dagen`;
}

/** "Sneeuw, 2 dagen, rugzak 9 kg, met tent" */
export function trekFacts(period: LeavePeriod): string {
  const t = period.trek;
  if (!t) return '';
  const n = dayCount(period);
  const parts = [TREK_TERRAIN_LABEL[t.terrain], `${n} ${n === 1 ? 'dag' : 'dagen'}`];
  if (t.packKg) parts.push(`rugzak ${kgLabel(t.packKg, 2)}`);
  if (t.highestM) parts.push(`tot ${formatNumberNL(t.highestM, 0)} m`);
  parts.push(t.tent ? 'met tent' : 'zonder tent');
  return parts.join(', ');
}
