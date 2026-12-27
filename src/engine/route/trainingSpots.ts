// Distance and how to get to the training spots (data/trainingSpots.ts). Pure and local: this calculation sends the
// home location nowhere. Straight-line distance times a route factor, so estimates, and the page says so.

import { isFlatWay } from '../../data/modalities';
import type { SpotSession, SpotUse, TrainingSpot } from '../../data/trainingSpots';
import { placesText } from '../../text/places';
import { formatNumberNL } from '../../utils/number';
import { placeIsOutdoor } from './trainingPlace';

export interface HomeLocation {
  name: string;
  lat: number;
  lon: number;
}

export function straightKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ASCEND_HEURISTIC(ROUTE-FACTOR): roads and bike paths are about 20 to 40% longer than a
// straight line; 1.3 is in between.
const ROUTE_FACTOR = 1.3;
// Relaxed road-bike pace, including stops.
const BIKE_KMH = 22;
// Mixed roads, door to door.
const CAR_KMH = 65;
// One way; further than this, car or train.
const MAX_BIKE_KM = 35;

export interface TravelAdvice {
  routeKm: number;
  mode: 'lopen' | 'fiets' | 'auto';
  minutes: number;
  text: string;
}

// One-way estimate in minutes from the straight distance, the same rule of thumb for the route
// planner's drive time.
const WALK_MIN_PER_KM = 12;
export const roadKm = (straight: number): number => Math.round(straight * ROUTE_FACTOR);
export const driveMinutes = (straight: number): number => Math.round((roadKm(straight) / CAR_KMH) * 60);
export const walkMinutes = (straight: number): number => Math.round(roadKm(straight) * WALK_MIN_PER_KM);
// Walkable up to here (travelAdvice: 'lopen').
export const WALKABLE_ROAD_KM = 3;

export function travelAdvice(home: HomeLocation, spot: TrainingSpot): TravelAdvice {
  const routeKm = roadKm(straightKm(home, spot));
  if (routeKm <= WALKABLE_ROAD_KM) {
    return { routeKm, mode: 'lopen', minutes: Math.round(routeKm * WALK_MIN_PER_KM), text: placesText.travel.walk(formatNumberNL(routeKm, 1)) };
  }
  if (routeKm <= MAX_BIKE_KM) {
    const minutes = Math.round((routeKm / BIKE_KMH) * 60);
    return { routeKm, mode: 'fiets', minutes, text: placesText.travel.bike(formatNumberNL(routeKm, 1), minutes) };
  }
  const minutes = Math.round((routeKm / CAR_KMH) * 60);
  const train = spot.station ? ` ${placesText.travel.train(spot.station.name, formatNumberNL(Math.round(spot.station.km * ROUTE_FACTOR * 10) / 10, 1))}` : '';
  return { routeKm, mode: 'auto', minutes, text: placesText.travel.car(formatNumberNL(routeKm, 1), minutes) + train };
}

export function spotsByDistance(spots: TrainingSpot[], home: HomeLocation | undefined, use?: SpotUse): TrainingSpot[] {
  const filtered = use ? spots.filter((s) => s.uses.includes(use)) : spots;
  if (!home) return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  // Once per place: the start screen sorts the whole list while it opens.
  return filtered.map((spot) => ({ spot, km: straightKm(home, spot) })).sort((a, b) => a.km - b.km).map((x) => x.spot);
}

// Spots researched in detail list their trainings with a "how"; the others derive them from what
// they offer.
const USE_TRAININGS: Record<SpotUse, string[]> = {
  bergop: ['tpl_bergconditie', 'tpl_mountain_hike'],
  bergaf: ['tpl_hills_descent'],
  trap: ['tpl_bergconditie', 'tpl_hills_descent'],
  rugzak: ['tpl_ruck_walk', 'tpl_mountain_hike'],
  heuvelintervallen: ['tpl_hill_intervals'],
  'lange tocht': ['tpl_mountain_hike', 'tpl_long_run'],
  vlak: ['tpl_tempo_run', 'tpl_intervals', 'tpl_test_run'],
  duurloop: ['tpl_easy_run', 'tpl_long_run'],
};

export function spotTrainings(spot: TrainingSpot): string[] {
  if (spot.sessions) return spot.sessions.map((s) => s.templateId);
  return [...new Set(spot.uses.flatMap((u) => USE_TRAININGS[u]))];
}

export function spotSession(spot: TrainingSpot, templateIds: string[]): SpotSession | undefined {
  return spot.sessions?.find((s) => templateIds.includes(s.templateId));
}

// The filters on the Trainingsplekken page, by training.
export interface TrainingFilter {
  label: string;
  templateIds: string[];
}

export const TRAINING_FILTERS: TrainingFilter[] = [
  { label: placesText.filter.hillIntervals, templateIds: ['tpl_hill_intervals'] },
  { label: placesText.filter.hillSprints, templateIds: ['tpl_hills_descent'] },
  { label: placesText.filter.uphill, templateIds: ['tpl_bergconditie'] },
  { label: placesText.filter.pack, templateIds: ['tpl_ruck_walk'] },
  { label: placesText.filter.mountain, templateIds: ['tpl_mountain_hike', 'tpl_hike_day_one'] },
  { label: placesText.filter.long, templateIds: ['tpl_long_run', 'tpl_easy_run', 'tpl_recovery_run', 'tpl_strides_run', 'tpl_fartlek', 'tpl_progression_run'] },
  { label: placesText.filter.tempo, templateIds: ['tpl_tempo_run', 'tpl_intervals'] },
  { label: placesText.filter.test, templateIds: ['tpl_test_run', 'tpl_race'] },
];

export function filterForTraining(templateId: string | undefined): TrainingFilter | undefined {
  return templateId ? TRAINING_FILTERS.find((f) => f.templateIds.includes(templateId)) : undefined;
}

// Whether "Waar kun je dit doen?" belongs to this training: one with a filter, ascent (D+) or a
// walk, and only outdoors.
export function showSpotsFor(template: { id: string; type: string } | undefined, keyTag?: string, placeKey?: string): boolean {
  if (!template || !placeIsOutdoor(template.id, placeKey) || isFlatWay(placeKey)) return false;
  return !!filterForTraining(template.id) || !!keyTag?.includes('D+') || template.type === 'hiking';
}

// The Trainingsplekken page for this training, filtered if there is a filter.
export function spotsPageFor(templateId: string): string {
  return filterForTraining(templateId) ? `/plekken?training=${templateId}` : '/plekken';
}

// Nearest first; limited fits come after the good ones.
export function spotsForTraining(spots: TrainingSpot[], home: HomeLocation | undefined, filter?: TrainingFilter): TrainingSpot[] {
  const sorted = spotsByDistance(spots, home);
  if (!filter) return sorted;
  const fits = sorted.filter((s) => spotTrainings(s).some((id) => filter.templateIds.includes(id)));
  const limited = (s: TrainingSpot) => (spotSession(s, filter.templateIds)?.limited ? 1 : 0);
  return [...fits].sort((a, b) => limited(a) - limited(b));
}
