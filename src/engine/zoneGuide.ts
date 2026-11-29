// ASCEND: het blad Zones achter de zonebalk (spoor 7 van docs/visie/Ontwerp trainingsscherm minimaal.md,
// besluit 2026-11-12-trainingsscherm-en-ontwerpregels.md). Vijf rijen, elk met jouw hartslag en jouw tempo
// waar de app ze heeft, en de hartslag van de zone van vandaag voor de zin onder de balk.
//
// Er wordt niets verzonnen. De hartslag komt uit je instellingen (engine/heartRateZones.ts#zoneBpm, dezelfde
// getallen als de rest van de app); zone 5 is alles boven zone 4. Het tempo komt uit je testloop
// (engine/racePaces.ts), zoals de trainingen het gebruiken: zone 2 het rustige tempo, zone 3 het drempeltempo
// (de tempoloop), zone 4 het 5 km-tempo (de intervallen). Zone 1 en 5 hebben geen eigen tempo.
//
// Pure: no React, no IndexedDB.

import type { Intensity } from '../data/workoutStructure';
import { zoneAimText, zoneBpm, type HeartRateSettings } from './heartRateZones';
import type { PaceRange, RacePaces } from './racePaces';
import { paceRangeText } from './missionFacts';
import { formatDateNL } from '../utils/dates';

export type ZoneNumber = 1 | 2 | 3 | 4 | 5;

export interface ZoneGuideRow {
  zone: ZoneNumber;
  // "130 tot 145 bpm", "boven 158 bpm"; afwezig zonder hartslaginstelling.
  bpm?: string;
  // "6:45 tot 7:40 /km"; afwezig zonder testloop of voor zone 1 en 5.
  pace?: string;
  today: boolean;
}

export interface ZoneGuide {
  rows: ZoneGuideRow[];
  // Het mikpunt van de zone van vandaag ("mik op 152"), voor de zin onder de balk; afwezig zonder instelling of zone.
  todayBpm?: string;
  // Waar de getallen vandaan komen, voor achter de i.
  source: string[];
  // Of er een eigen hartslag is; zonder staat onderaan de weg naar Instellingen.
  ownHr: boolean;
}

export const ZONE_GUIDE_TEXT = {
  title: 'Zones',
  open: 'Alle zones',
  info: 'Waar de getallen vandaan komen',
  lthr: 'Hartslag: uit je drempelhartslag in Instellingen, zoals je horloge hem rekent.',
  maxHr: 'Hartslag: uit je maximale hartslag in Instellingen, zoals je horloge hem rekent.',
  noHr: 'Hartslag: vul je drempel- of maximale hartslag in bij Instellingen, dan staan hier je eigen getallen.',
  toSettings: 'Naar je hartslag',
  five: 'Zone 5 is alles boven zone 4.',
  pace: (date: string) => `Tempo: uit je testloop van ${formatDateNL(date)}.`,
  noPace: 'Tempo: na een testloop staat hier je eigen tempo.',
} as const;

const ZONES: ZoneNumber[] = [1, 2, 3, 4, 5];

function bpmOf(zone: ZoneNumber, hr: HeartRateSettings | undefined): string | undefined {
  if (zone === 5) {
    const four = zoneBpm(4, hr);
    return four ? `boven ${four[1]} bpm` : undefined;
  }
  const band = zoneBpm(zone as Intensity, hr);
  return band ? `${band[0]} tot ${band[1]} bpm` : undefined;
}

function paceOf(zone: ZoneNumber, paces: RacePaces | undefined): PaceRange | undefined {
  if (!paces) return undefined;
  if (zone === 2) return paces.easy;
  if (zone === 3) return paces.threshold;
  if (zone === 4) return paces.interval;
  return undefined;
}

// `running`: alleen bij hardlopen een tempo (op de StairMaster of bij wandelen zegt een tempo per km niets), en dan
// ook de regel waar het tempo vandaan komt.
export function zoneGuide(today: ZoneNumber | undefined, hr: HeartRateSettings | undefined, paces: RacePaces | undefined, running = true): ZoneGuide {
  if (!running) paces = undefined;
  const rows = ZONES.map((zone): ZoneGuideRow => {
    const bpm = bpmOf(zone, hr);
    const pace = paceOf(zone, paces);
    return { zone, today: zone === today, ...(bpm ? { bpm } : {}), ...(pace ? { pace: `${paceRangeText(pace)} /km` } : {}) };
  });
  // Alleen het mikpunt (midden van de zone); het blad Zones houdt de volle bereiken in de rijen.
  const todayBpm = today ? (today === 5 ? rows[4].bpm : zoneAimText(today as Intensity, hr)) : undefined;
  const hasHr = rows.some((r) => r.bpm);
  const lthr = hasHr && typeof hr?.lthr === 'number' && zoneBpm(1, { lthr: hr.lthr }) !== undefined;
  const source = [
    hasHr ? (lthr ? ZONE_GUIDE_TEXT.lthr : ZONE_GUIDE_TEXT.maxHr) : ZONE_GUIDE_TEXT.noHr,
    ...(hasHr ? [ZONE_GUIDE_TEXT.five] : []),
    ...(running ? [paces ? ZONE_GUIDE_TEXT.pace(paces.test.date) : ZONE_GUIDE_TEXT.noPace] : []),
  ];
  return { rows, source, ownHr: hasHr, ...(todayBpm ? { todayBpm } : {}) };
}
