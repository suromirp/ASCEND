// Per heart rate number: does the app adjust it from your data, or did you set it yourself. Automatic is the default and
// also holds for a number typed long ago; a number you set yourself is never overwritten. The three choices live in the
// settings that were there already, so an old back-up keeps them ("Alleen tonen" counts as set yourself).

import type { AnchorEntry, AnchorField } from '../../models/heartAnchor';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { anchorHistory, chosenUntil } from './heartAnchors';

export type AutoField = Exclude<AnchorField, 'lt1Hr'>;

export interface HeartModeSettings {
  zonesAfterTest?: unknown;
  ownMaxHr?: unknown;
  sourceAnchors?: unknown;
}

const byHand = (v: unknown) => v === 'show' || v === 'off';

export function heartIsAuto(settings: HeartModeSettings | undefined, field: AutoField): boolean {
  if (field === 'lthr') return settings?.zonesAfterTest !== false;
  return !byHand(field === 'maxHr' ? settings?.ownMaxHr : settings?.sourceAnchors);
}

export interface HeartModePatch {
  zonesAfterTest?: boolean;
  ownMaxHr?: 'auto' | 'off';
  sourceAnchors?: 'auto' | 'off';
}

export function heartModePatch(field: AutoField, auto: boolean): HeartModePatch {
  if (field === 'lthr') return { zonesAfterTest: auto };
  return field === 'maxHr' ? { ownMaxHr: auto ? 'auto' : 'off' } : { sourceAnchors: auto ? 'auto' : 'off' };
}

interface History {
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
}

/** The last thing that happened to this number, also when that was going back. */
export function lastAnchor(settings: History, field: AnchorField): AnchorEntry | undefined {
  return anchorHistory(settings).filter((e) => e.field === field).at(-1);
}

/**
 * Only a measurement after this day may change the number. A number you typed or put back holds against everything measured
 * up to that day; a measured number against everything up to its own day. Empty when nothing is known about it.
 */
export function anchorHoldsUntil(settings: History, field: AnchorField): string {
  const last = lastAnchor(settings, field);
  return chosenUntil(last) || (last && !last.baseline ? (last.measuredOn ?? last.changedOn) : '');
}
