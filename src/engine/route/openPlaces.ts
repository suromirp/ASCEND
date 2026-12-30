// Turns the rows of data/openPlaces into training spots, and finds a town by name. Pure: the page passes the files in.
// The rows hold facts only. What nobody measured (parking rules, opening hours, a personal tip) is never made up.

import type { OpenHomesFile, OpenPlacesFile } from '../../data/openPlaces/load';
import type { SpotUse, TrainingSpot } from '../../data/trainingSpots';
import { placesText } from '../../text/places';
import { formatNumberNL } from '../../utils/number';
import { straightKm, type HomeLocation } from './trainingSpots';

export const OSM_SOURCE = { label: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' };
export const AHN_SOURCE = { label: placesText.open.height, url: 'https://www.ahn.nl' };
// Enough paths for a long walk without walking everything twice.
const LONG_HIKE_PATH_KM = 20;
// From this far a station says nothing about getting there on foot.
const STATION_MAX_KM = 5;
// A place of your own with the same use this near is the same place.
const SAME_PLACE_KM = 1;

const text = placesText.open;

function usesOf(kind: number, length: number): SpotUse[] {
  if (kind === 0) return ['bergop', 'bergaf', 'heuvelintervallen', 'rugzak'];
  if (kind === 1) return ['trap', 'bergop', 'bergaf'];
  if (kind === 2) return ['vlak'];
  return length >= LONG_HIKE_PATH_KM ? ['duurloop', 'rugzak', 'lange tocht'] : ['duurloop'];
}

function nameOf(kind: number, name: string, isArea: boolean, town: string): string {
  if (name) return !isArea ? name : kind === 0 ? text.climbIn(name) : text.stairsIn(name);
  if (kind === 0) return text.climbNear(town);
  return kind === 1 ? text.stairsNear(town) : text.trackIn(town);
}

const surfaceOf = (surface: number) => [text.surfaceUnknown, text.paved, text.unpaved][surface];
const timesFor100 = (climbM: number) => Math.ceil(100 / climbM);

function exampleOf(kind: number, size: number, length: number, extra: number): string {
  if (kind === 0) return text.climbFacts(size, formatNumberNL(length, 0), formatNumberNL((size / length) * 100, 1), surfaceOf(extra), timesFor100(size));
  if (kind === 1) return [text.stairsFacts(size, timesFor100(size)), ...(extra > 0 ? [text.steps(extra)] : [])].join(' ');
  if (kind === 2) return text.trackFacts;
  return text.natureFacts(formatNumberNL(length, 0), formatNumberNL(size, 0));
}

export function openSpots(file: OpenPlacesFile): TrainingSpot[] {
  const kinds = [text.climb, text.stairs, text.track, text.nature];
  return file.places.map((row) => {
    const [kind, name, isArea, town, lat, lon, size, length, topM, extra, lit, station, stationKm10, parking] = row;
    const place = file.towns[town];
    return {
      id: `open-${kind}-${lat}-${lon}`,
      name: nameOf(kind, name, isArea === 1, place),
      place,
      province: '',
      lat: lat / 10_000,
      lon: lon / 10_000,
      coordType: 'start',
      kind: kinds[kind],
      ...(kind === 0 ? { topM } : {}),
      ...(kind <= 1 ? { climbM: size } : {}),
      ...(kind === 1 ? { stairs: true as const } : {}),
      example: exampleOf(kind, size, length, extra),
      uses: usesOf(kind, length),
      access: kind === 2 ? text.askClub : text.lookThere,
      ...(stationKm10 <= STATION_MAX_KM * 10 ? { station: { name: file.stations[station], km: stationKm10 / 10 } } : {}),
      ...(parking ? { parking: text.parking } : {}),
      ...(lit ? { lighting: text.lit } : {}),
      sources: kind <= 1 ? [OSM_SOURCE, AHN_SOURCE] : [OSM_SOURCE],
      ...(kind === 0 ? { climbs: [{ name: text.longest, lengthM: length, gainM: size, gradePct: (size / length) * 100, surface: surfaceOf(extra) }] } : {}),
    } satisfies TrainingSpot;
  });
}

/**
 * Your own places first: an open place that is already there, near and with a shared use, is left out. An area of your
 * own without a known climb does not hide a measured one.
 */
export function withOpenSpots(own: readonly TrainingSpot[], open: readonly TrainingSpot[]): TrainingSpot[] {
  return [...own, ...open.filter((o) => !own.some((m) => !(o.climbM && !m.climbM) && m.uses.some((u) => o.uses.includes(u)) && straightKm(m, o) < SAME_PLACE_KM))];
}

// Without accents and apostrophes, straight or curly: a phone types the curly one by itself.
const plain = (s: string) => s.normalize('NFD').replace(/[\p{M}'’‘]/gu, '').toLowerCase().replace(/[-\s]+/g, ' ').trim().replace(/^s /, '');
// The everyday name of a town that the map knows by its official one, or the other way round.
const ALIASES: readonly [string, string][] = [['den bosch', 'hertogenbosch'], ['gravenhage', 'den haag']];
// Shorter, an alias would push other towns out of the list.
const ALIAS_MIN = 5;

// 0 the whole name, 1 the start of it, 2 the start of a later word, 3 no match.
function matchOf(name: string, q: string): number {
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  return name.includes(` ${q}`) ? 2 : 3;
}

// Further away, a town no longer says where you are.
const HOME_NEAR_KM = 6;

/** The town around a point, or the nearest one; none far from every town of the list. */
export function homeAround(file: OpenHomesFile, at: { lat: number; lon: number }): string | undefined {
  let best: { name: string; km: number } | undefined;
  for (const [name, , lat, lon] of file.homes) {
    const km = straightKm(at, { lat: lat / 100, lon: lon / 100 });
    if (km <= HOME_NEAR_KM && (!best || km < best.km)) best = { name, km };
  }
  return best?.name;
}

/** Towns with the text at the start of their name first, then those with it further on; the large ones first. */
export function findHomes(file: OpenHomesFile, text: string, max = 5): HomeLocation[] {
  const q = plain(text);
  if (q.length < 2) return [];
  // An alias adds a town, it never replaces what was typed.
  const aliases = q.length < ALIAS_MIN ? [] : ALIASES.filter(([other]) => matchOf(other, q) < 3);
  return file.homes
    .map((home) => {
      const name = plain(home[0]);
      return { home, match: Math.min(matchOf(name, q), ...aliases.filter(([, town]) => town === name).map(([other]) => matchOf(other, q))) };
    })
    .filter(({ match }) => match < 3)
    .sort((a, b) => a.match - b.match || a.home[1] - b.home[1] || a.home[0].localeCompare(b.home[0], 'nl'))
    .slice(0, max)
    .map(({ home: [name, , lat, lon] }) => ({ name, lat: lat / 100, lon: lon / 100 }));
}
