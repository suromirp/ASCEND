// The fixed words of the Briefing (text/briefing) and how its sentences are cut and capitalised.

import type { RouteTarget } from '../../../models/route';
import { briefingText } from '../../../text/briefing';
import { walkShortText } from '../../route/routeTarget';

export const BRIEFING_TEXT = briefingText.words;

// "12 km", without the climb. A hike reads "3 uur, ongeveer 8 km", because the duration leads.
export function kmText(target: RouteTarget): string {
  return walkShortText(target) ?? `${String(target.distanceKm).replace('.', ',')} km`;
}

export function oneSentence(s: string): string {
  const end = s.search(/[.!?](\s|$)/);
  return end < 0 ? s : s.slice(0, end + 1);
}

export function upperFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function firstSentence(s: string): string {
  const end = s.search(/\.(\s|$)/);
  return end < 0 ? s : s.slice(0, end);
}

export function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
