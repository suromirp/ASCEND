// The fixed words of the Briefing and how its sentences are cut and capitalised.

import type { RouteTarget } from '../../../models/route';
import { walkShortText } from '../../route/routeTarget';

export const BRIEFING_TEXT = {
  title: 'Briefing',
  // The line under the row "Briefing" in Week when there is nothing else to say, and the name of the heart card for a
  // screen reader.
  run: 'Wat je loopt',
  doing: 'Wat je doet',
  watch: 'Horloge',
  weather: 'Weer',
  fuel: 'Mee',
  stretch: 'Voor en na',
  spots: 'Plekken',
  spotsLine: 'Waar kun je dit doen?',
  // The sheet behind the row "Mee".
  fuelSheet: 'Eten en drinken',
  // The sheet behind the row "Voor en na".
  warmup: 'Opwarmen',
  cooldown: 'Rekken',
  watchSent: 'Staat erop',
  watchStale: 'Wijziging nog niet erop',
  watchPending: 'Nog niet erop',
  watchLater: 'Gaat later erop',
  watchFailed: 'Versturen lukte niet',
  watchManual: 'Workout zelf instellen',
  watchFields: 'Datavelden',
  noWeather: 'Nog geen weer',
  // Used when the amount to drink is unknown for lack of weather.
  drink: 'drinken',
  // In the row "Horloge": who ticks the training off.
  watchTicks: 'Afvinken gaat vanzelf',
  // On Vandaag under the button "Briefing": why there is no "Gedaan". Without "horloge" or "loop": it can be a hike,
  // recorded by a phone.
  missionTicks: 'Wordt na afloop vanzelf afgevinkt.',
  manual: 'Zelf invullen',
  testRun: 'Een testloop vul je zelf in.',
  race: 'Een wedstrijd vul je zelf in.',
  done: 'Deze training is al gedaan.',
  result: 'Je uitslag.',
  // The row in the sheet of a finished training that opens the Briefing with the result.
  resultRow: 'Je uitslag',
  doneButton: 'Gedaan',
  stop: 'Stop of schakel terug als',
} as const;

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
