// The notice after the app adjusted your threshold or maximum heart rate by itself: old number, new number, what it rests
// on, and one tap back. The resting heart rate follows your mornings without a notice; the sheet Hartslag shows it.

import type { AnchorEntry } from '../../models/heartAnchor';
import { addDays, formatDateNL } from '../../utils/dates';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { thresholdText } from '../../text/threshold';
import { backAnchor, currentAnchor, previousAnchor, type AnchorPatch } from './heartAnchors';
import { lastAnchor, type AutoField } from './heartMode';
import type { HeartRateSettings } from './heartRateZones';

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  /** The keys of the notices that were seen, joined; the older ones held one key. */
  anchorNoticeSeen?: string;
}

export interface HeartNotice {
  field: AutoField;
  key: string;
  line: string;
  why?: string;
  /** Absent when the field was empty: then there is nothing to go back to. */
  from?: number;
  to: number;
}

const FIELDS = ['lthr', 'maxHr'] as const;
const SEEN_KEPT = 4;
const seenKeys = (s: Settings) => (s.anchorNoticeSeen ?? '').split('|').filter(Boolean);

/** "gisteren" or "30 oktober". */
function dayText(day: string, today: string): string {
  if (day === today) return thresholdText.notice.today;
  return day === addDays(today, -1) ? thresholdText.notice.yesterday : formatDateNL(day);
}

/** What the number rests on, as the end of a sentence. */
function becauseOf(e: AnchorEntry, today: string): string {
  const text = thresholdText.notice;
  const day = dayText(e.measuredOn ?? e.changedOn, today);
  if (e.source === 'testloop') return text.fromTest(day);
  if (e.source === 'wedstrijd') return text.fromRace(day);
  if (e.source === 'eigen logs') return e.field === 'lthr' ? text.fromHardRuns : text.fromRuns(day);
  return text.fromSource(e.source === 'horloge' ? text.watch : e.source);
}

/** Gone after "Begrepen" or going back. */
export function heartNotices(settings: Settings, today: string): HeartNotice[] {
  const seen = seenKeys(settings);
  return FIELDS.flatMap((field): HeartNotice[] => {
    const top = currentAnchor(settings, field);
    // After going back an older line is on top again; that one is no news.
    if (!top?.auto || lastAnchor(settings, field)?.back) return [];
    const key = `${field}:${top.source}:${top.value}:${top.changedOn}`;
    if (seen.includes(key)) return [];
    const from = previousAnchor(settings, field)?.value;
    const text = thresholdText.notice;
    const line = text.line(text.name[field], from, top.value, becauseOf(top, today));
    // Without a threshold the zones come from the maximum.
    const moves = field === 'lthr' || settings.heartRate?.lthr === undefined;
    return [{ field, key, line, ...(moves ? { why: text.zonesMove } : {}), ...(from !== undefined ? { from } : {}), to: top.value }];
  });
}

export function ackHeartNotice(settings: Settings, notice: HeartNotice): { anchorNoticeSeen: string } {
  return { anchorNoticeSeen: [...seenKeys(settings).filter((k) => k !== notice.key), notice.key].slice(-SEEN_KEPT).join('|') };
}

/** What the number rested on does not change it again after this. */
export function undoHeartNotice(settings: Settings, notice: HeartNotice, today: string): (AnchorPatch & { anchorNoticeSeen: string }) | undefined {
  const patch = backAnchor(settings, notice.field, today);
  return patch ? { ...patch, ...ackHeartNotice(settings, notice) } : undefined;
}
