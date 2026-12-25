// One line about hills and stairs nearby for a hill training or stair and mountain fitness, with
// a map link. It never changes the plan. A hill training wants a slope of at least 20 m or a
// stair; fitness takes the nearest. Without height a slope counts without a size. On a day
// without gym with "Heuvels in de buurt" on, every run gets the hill line.

import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { SessionTemplate } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { hasRole, type RoleCarrier } from '../planning/templateRoles';
import { dayRules, type DayRules } from '../week/dayRules';
import { resolveNoGym } from '../forge/exercises/noGymDetails';
import { isNoGymRun } from '../forge/exercises/noGym';

const MIN_HILL_HEIGHT_M = 20;
const OSM_SITE = 'https://www.openstreetmap.org/';

export type TerrainWish = 'hills' | 'stairs_or_climb';

// A hill training is recognised by role; stair and mountain fitness has no role in stored
// programs, so the built-in template id counts.
const HILL_IDS = new Set(['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_hill_easy']);
const CLIMB_IDS = new Set(['tpl_bergconditie']);

export function terrainWish(template: RoleCarrier & Pick<SessionTemplate, 'id'>): TerrainWish | undefined {
  if (hasRole(template, 'hills') || HILL_IDS.has(template.id)) return 'hills';
  if (CLIMB_IDS.has(template.id)) return 'stairs_or_climb';
  return undefined;
}

// The training's own wish, or on a day without gym with "Heuvels in de buurt" a slope for every
// run.
export function terrainWishOn(template: SessionTemplate, date: string, periods: LeavePeriod[] | undefined): TerrainWish | undefined {
  const own = terrainWish(template);
  if (own) return own;
  if (!periods?.length || !isNoGymRun(template)) return undefined;
  // Without gym via the one day rule.
  const noGym = periodRules(periods).noGymPeriod(date);
  return noGym && resolveNoGym(noGym).hills ? 'hills' : undefined;
}

// One rule per list of periods, not per call. noGymPeriod ignores today, so the build day does
// not matter; a new list rebuilds it.
const RULES = new WeakMap<readonly LeavePeriod[], DayRules>();
export function periodRules(periods: readonly LeavePeriod[]): DayRules {
  let rules = RULES.get(periods);
  if (!rules) {
    rules = dayRules({ today: '1970-01-01', leave: periods });
    RULES.set(periods, rules);
  }
  return rules;
}

const usableHill = (f: TerrainFeature) => f.kind === 'hill' && (f.heightM === undefined || f.heightM >= MIN_HILL_HEIGHT_M);

export function pickTerrain(wish: TerrainWish, terrain: NearbyTerrain): TerrainFeature | undefined {
  const byDistance = (a: TerrainFeature, b: TerrainFeature) => a.distanceM - b.distanceM;
  const hills = terrain.features.filter(usableHill).sort(byDistance);
  const steps = terrain.features.filter((f) => f.kind === 'steps').sort(byDistance);
  if (wish === 'hills') return hills[0] ?? steps[0];
  return [hills[0], steps[0]].filter((f): f is TerrainFeature => !!f).sort(byDistance)[0];
}

// "400 m" below a kilometre, then "1,2 km".
export function distanceText(meters: number): string {
  if (meters < 1000) return `${Math.max(50, Math.round(meters / 50) * 50)} m`;
  return `${(Math.round(meters / 100) / 10).toFixed(1).replace('.', ',')} km`;
}

export function mapLink(f: Pick<TerrainFeature, 'lat' | 'lon'>): string {
  return `${OSM_SITE}?mlat=${f.lat}&mlon=${f.lon}#map=17/${f.lat}/${f.lon}`;
}

export interface TerrainLine {
  text: string;
  url: string;
  linkLabel: string;
}

export function terrainLine(template: RoleCarrier & Pick<SessionTemplate, 'id'>, terrain: NearbyTerrain | undefined, wish: TerrainWish | undefined = terrainWish(template)): TerrainLine | undefined {
  if (!wish || !terrain) return undefined;
  const f = pickTerrain(wish, terrain);
  if (!f) return undefined;
  const far = distanceText(f.distanceM);
  const what = f.kind === 'steps'
    ? 'een trap'
    : f.heightM !== undefined ? `een helling van ${Math.round(f.heightM / 5) * 5} m` : 'een helling';
  return { text: `Op ${far} ${what}.`, url: mapLink(f), linkLabel: 'Bekijk op de kaart' };
}
