// "Waar train je?" for a planned training: the choices (data/modalities.ts), the default, the
// stored choice and whether there is a route. The choice holds for that one training; the
// default stays the best choice. Pure; plans nothing and does not reach the log.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { ROLE_LABEL, defaultModality, getModalities, getModality, isFlatWay, type ModalityDefinition } from '../../data/modalities';
import { wantsRouteAt } from './routeTarget';
import { flatVersionText } from '../../text/flatVersion';
import { capitalize } from '../../utils/capitalize';

export interface PlaceChoice {
  key: string;
  label: string;
  // "Beste keuze", "Ook goed", "Als het niet anders kan".
  roleLabel: string;
  environment: ModalityDefinition['environment'];
  // A later phase: visible, not selectable.
  locked: boolean;
}

export function placeChoices(templateId: string): PlaceChoice[] {
  return (getModalities(templateId) ?? []).map((m) => ({
    key: m.key,
    label: m.label,
    roleLabel: ROLE_LABEL[m.role],
    environment: m.environment,
    locked: !!m.locked,
  }));
}

// Splits "Sport, place" into name and sport; a name without comma stays.
export function splitPlaceLabel(label: string): { name: string; sport?: string } {
  const i = label.indexOf(', ');
  if (i < 0) return { name: label };
  const rest = label.slice(i + 2);
  return { name: capitalize(rest), sport: label.slice(0, i) };
}

// Short chip names: the part after the comma, on a clash the sport's first word, else the full
// name, which is in the line below. Two or three chips fit at 360 px.
const SHORT_NAME: Record<string, string> = {
  'Hardlopen en wandelen afgewisseld': 'Afwisselen',
  'Hardlopen, buiten op een heuvel': 'Heuvel',
  'Hardlopen, loopband op helling': 'Loopband',
  [flatVersionText.way]: flatVersionText.wayShort,
  // Bergconditie: two chips and "Meer".
  'Wandelen, loopband op helling': 'Loopband',
  'Wandelen met hoogteverschil, buiten': 'Hoogteverschil',
  'Wandelen op oneffen paden': 'Onverhard',
  'Wandelen, heuvel op en af herhalen': 'Heuvel',
  'Traplopen, buiten': 'Trappen',
  // The rucksack is already in the heading.
  'Buiten met rugzak': 'Buiten',
};

export function shortPlaceLabels(labels: readonly string[]): string[] {
  const split = labels.map((l) => (SHORT_NAME[l] ? { name: SHORT_NAME[l] } : splitPlaceLabel(l)));
  const firstWord = (s: string) => capitalize(s.split(' ')[0]);
  return split.map((p, i) => {
    const same = split.filter((o, j) => j !== i && o.name === p.name);
    if (same.length === 0) return p.name;
    const word = p.sport ? firstWord(p.sport) : undefined;
    if (word && same.every((o) => !o.sport || firstWord(o.sport) !== word)) return word;
    return labels[i];
  });
}

// The best choice. On a rest day the screen only opens to log a walk.
export function defaultPlace(template: Pick<SessionTemplate, 'id' | 'type'>): string | undefined {
  const list = getModalities(template.id);
  if (template.type === 'recovery' && list?.some((m) => m.key === 'recovery_walk')) return 'recovery_walk';
  return defaultModality(template.id);
}

// The stored choice when known and selectable, else the default, silently.
export function resolvePlace(template: Pick<SessionTemplate, 'id' | 'type'>, stored: unknown): string | undefined {
  if (typeof stored === 'string') {
    const found = getModalities(template.id)?.find((m) => m.key === stored);
    if (found && !found.locked) return found.key;
  }
  return defaultPlace(template);
}

// Where a done training was done, as its log says: the way of training, else the way that fits the environment (the
// stored choice when that one fits). Flat only when the log itself says so: a hilly run is outside as well. A log that says neither gives the default, never the stored choice: that was a plan.
export function loggedPlace(template: Pick<SessionTemplate, 'id' | 'type'>, log: Pick<SessionLog, 'outdoorData' | 'cardioData'> | undefined, stored: unknown): string | undefined {
  const data = log?.outdoorData ?? log?.cardioData;
  const ways = getModalities(template.id) ?? [];
  if (ways.some((m) => m.key === data?.modality)) return data?.modality;
  const environment = data?.environment;
  if (!environment) return defaultPlace(template);
  const fits = [stored, defaultPlace(template), ...ways.map((m) => m.key)].find((key) => !isFlatWay(key) && ways.some((m) => m.key === key && m.environment === environment));
  return typeof fits === 'string' ? fits : defaultPlace(template);
}

// Without a chosen place you train outdoors; indoors, treadmill and rest are not outdoors.
// Weather, clothing, hills and places show only outdoors.
export function placeIsOutdoor(templateId: string, placeKey: string | undefined): boolean {
  const modality = placeKey ? getModality(templateId, placeKey) : undefined;
  return !modality || modality.environment === 'outdoor';
}

// One rule for every screen (routeTarget.ts#wantsRouteAt).
export function placeHasRoute(template: SessionTemplate | undefined, key: string | undefined): boolean {
  return wantsRouteAt(template, key);
}

// Whether the route shows for this training given the stored choice.
export function routeShownFor(template: SessionTemplate | undefined, stored: unknown): boolean {
  if (!template) return false;
  return placeHasRoute(template, resolvePlace(template, stored));
}

// The planned training behind a training on a day; skipped ones do not count, of two the first.
export function plannedOn(planned: readonly PlannedSession[], templateId: string, date: string): PlannedSession | undefined {
  return planned
    .filter((p) => p.templateId === templateId && p.scheduledDate === date && p.status !== 'skipped')
    .sort((a, b) => a.order - b.order)[0];
}
