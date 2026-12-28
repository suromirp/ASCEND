// The sheet Zones behind the zone bar. Nothing is invented: a row without a heart rate setting or test run stays
// without that number. Zone 5 is everything above zone 4. The pace comes from the test run, as the trainings use it:
// zone 2 easy, zone 3 threshold, zone 4 the 5 km pace. Zones 1 and 5 have no pace of their own.

import type { Intensity } from '../../data/workoutStructure';
import { usableLt1, zoneAimText, zoneBpm, type HeartRateSettings } from './heartRateZones';
import { thresholdText } from '../../text/threshold';
import type { PaceRange, RacePaces } from '../running/racePaces';
import { paceRangeText } from '../today/missionFacts';
import { aroundPace, type MeasuredEasy } from '../running/easyAim';
import { briefingText } from '../../text/briefing';
import { formatDateNL } from '../../utils/dates';

export type ZoneNumber = 1 | 2 | 3 | 4 | 5;

interface ZoneGuideRow {
  zone: ZoneNumber;
  // "130 tot 145 bpm" or "boven 158 bpm"; absent without a heart rate setting.
  bpm?: string;
  // "6:45 tot 7:40 /km"; absent without a test run and for zones 1 and 5.
  pace?: string;
  today: boolean;
}

export interface ZoneGuide {
  rows: ZoneGuideRow[];
  // The aim of today's zone ("mik op 143"); absent without a setting or zone.
  todayBpm?: string;
  // Where the numbers come from, for behind the i.
  source: string[];
  // Without an own heart rate the sheet shows the way to Instellingen.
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
  pace: (date: string) => `Tempo: geschat uit je testloop van ${formatDateNL(date)}.`,
  noPace: 'Tempo: na een testloop staat hier je eigen tempo.',
} as const;

const ZONES: ZoneNumber[] = [1, 2, 3, 4, 5];

function bpmOf(zone: ZoneNumber, hr: HeartRateSettings | undefined): string | undefined {
  if (zone === 5) {
    const four = zoneBpm(4, hr);
    return four ? `boven ${four[1]} bpm` : undefined;
  }
  const band = zoneBpm(zone as Intensity, hr);
  return band ? thresholdText.zoneRange(band[0], band[1]) : undefined;
}

function paceOf(zone: ZoneNumber, paces: RacePaces | undefined): PaceRange | undefined {
  if (!paces) return undefined;
  if (zone === 2) return paces.easy;
  if (zone === 3) return paces.threshold;
  if (zone === 4) return paces.interval;
  return undefined;
}

/** `running`: only a run has a pace, because on the StairMaster or while walking a pace per km says
 * nothing. `measured`: your own pace at zone 2, in place of the one from the test. */
export function zoneGuide(today: ZoneNumber | undefined, hr: HeartRateSettings | undefined, paces: RacePaces | undefined, running = true, measured?: MeasuredEasy): ZoneGuide {
  if (!running) paces = measured = undefined;
  const rows = ZONES.map((zone): ZoneGuideRow => {
    const bpm = bpmOf(zone, hr);
    const range = paceOf(zone, paces);
    const pace = zone === 2 && measured ? aroundPace(measured) : range && paceRangeText(range);
    return { zone, today: zone === today, ...(bpm ? { bpm } : {}), ...(pace ? { pace: `${pace} /km` } : {}) };
  });
  // Only the aim (the middle of the zone); the rows keep the full ranges.
  const todayBpm = today ? (today === 5 ? rows[4].bpm : zoneAimText(today as Intensity, hr)) : undefined;
  const hasHr = rows.some((r) => r.bpm);
  const lthr = hasHr && typeof hr?.lthr === 'number' && zoneBpm(1, { lthr: hr.lthr }) !== undefined;
  const source = [
    hasHr ? (lthr ? ZONE_GUIDE_TEXT.lthr : ZONE_GUIDE_TEXT.maxHr) : ZONE_GUIDE_TEXT.noHr,
    ...(usableLt1(hr) !== undefined ? [thresholdText.zone2Top] : []),
    ...(hasHr ? [ZONE_GUIDE_TEXT.five] : []),
    ...(running && paces ? [ZONE_GUIDE_TEXT.pace(paces.test.date)] : []),
    ...(running && !paces && !measured ? [ZONE_GUIDE_TEXT.noPace] : []),
    ...(measured ? [briefingText.aim.source(measured.runs)] : []),
  ];
  return { rows, source, ownHr: hasHr, ...(todayBpm ? { todayBpm } : {}) };
}
