import { flatChoice } from '../../data/modalities';
import type { SessionTemplate } from '../../models/training';
import type { WatchModel } from '../../data/watchModels';
import type { WatchBrand } from './watchBrand';
import type { WatchStatusKind } from './watchStatus';
import {
  WATCH_KINDS,
  WATCH_SLOTS,
  fieldLabel,
  resolveVersion,
  watchAdvice,
  watchKindOf,
  type WatchKindId,
} from './watchFields';

export interface WatchSheetInput {
  template: Pick<SessionTemplate, 'id' | 'type' | 'roles'>;
  /** The way of training that holds now; on the flat the fields for climbing say nothing. */
  place?: unknown;
  /**
   * The workout to rebuild by hand. `tag` stands behind the sport and the number of steps, such as "met de korte test".
   */
  garmin?: { sport: string; lines: string[]; tag?: string };
  /** Empty for a loose training and while it loads. */
  status?: WatchStatusKind;
  showStatus: boolean;
  fieldsShown: boolean;
  model: WatchModel;
  /** With an Apple Watch only the way through intervals.icu is left; the rest exists for a Garmin alone. */
  brand: WatchBrand;
  /** Unread: a broken value counts as no version of your own. */
  store?: unknown;
  hasZonesNote: boolean;
  statusText?: string;
}

// In the order of the sheet.
type WatchWorkoutPart =
  | { kind: 'status' }
  | { kind: 'unlinked'; text: string; rowTitle: string; to: string }
  | { kind: 'manual'; title: string; sub: string };

interface WatchWorkoutGroup {
  parts: WatchWorkoutPart[];
  emptyText?: string;
}

interface WatchFieldsGroup {
  state: 'ready' | 'noAdvice';
  title: string;
  lines: string[];
  why?: string;
  ownVersionLine?: string;
  noAdviceText?: string;
  rowTitle: string;
  to: string;
}

export interface WatchSheetView {
  hasWatchSheet: boolean;
  workout: WatchWorkoutGroup;
  fields?: WatchFieldsGroup;
  /** `section` travels along as the state of the navigation. */
  zones?: { title: string; to: string; section: string };
  /** The status when there is one, else what the sheet holds. */
  rowSub: string;
}

export const WATCH_SHEET_TEXT = {
  title: 'Je horloge',
  button: 'Horloge',
  notLinked: 'Deze workout staat nog niet op je horloge.',
  linkRow: 'Vanzelf laten sturen',
  manual: 'Zelf nabouwen in Garmin Connect',
  noWorkout: 'Deze training zet je niet op je horloge.',
  noAdvice: 'Voor deze training heb ik geen advies.',
  ownVersion: 'Je hebt ook een eigen versie.',
  fieldsRow: 'Bekijken en aanpassen',
  // One title for the guides with a note about Garmin: zones, an activity of your own and data screens.
  zones: 'Je horloge instellen',
  row: 'Je horloge',
  rowSub: 'Workout en datavelden',
  rowSubWorkout: 'Workout',
} as const;

const WATCH_PAGE = '/koppelen/horloge';
const WATCH_FIELDS_PAGE = '/horloge/datavelden';

// A repeat is a line "Herhaal" and does not count; the steps inside it do.
function stepCount(lines: string[]): number {
  return lines.filter((l) => !/^\s*Herhaal/i.test(l)).length;
}

// The statuses that say the training goes through intervals.icu: linked and switched on.
const LINKED: ReadonlySet<WatchStatusKind> = new Set(['sent', 'stale', 'pending', 'later', 'failed']);

function workoutGroup(input: WatchSheetInput): WatchWorkoutGroup {
  const { garmin, status, showStatus } = input;
  const linked = !!status && LINKED.has(status);
  const manual: WatchWorkoutPart | undefined = garmin
    ? { kind: 'manual', title: WATCH_SHEET_TEXT.manual, sub: `${garmin.sport}, ${stepCount(garmin.lines)} ${stepCount(garmin.lines) === 1 ? 'stap' : 'stappen'}${garmin.tag ? `, ${garmin.tag}` : ''}` }
    : undefined;
  const parts: WatchWorkoutPart[] = [];
  // The way through intervals.icu stands first, rebuilding by hand in Garmin Connect second. With "Laten zien of het
  // gelukt is" off it does not ask to link either, like the line on the training screen.
  if (linked && showStatus) parts.push({ kind: 'status' });
  if (!linked && status === 'unlinked' && showStatus) {
    parts.push({ kind: 'unlinked', text: WATCH_SHEET_TEXT.notLinked, rowTitle: WATCH_SHEET_TEXT.linkRow, to: WATCH_PAGE });
  }
  if (manual) parts.push(manual);
  const goesToWatch = !!garmin || (!!status && status !== 'none');
  return goesToWatch ? { parts } : { parts, emptyText: WATCH_SHEET_TEXT.noWorkout };
}

function kindLabel(kind: WatchKindId): string {
  return WATCH_KINDS.find((k) => k.id === kind)?.label ?? '';
}

function fieldsGroup(input: WatchSheetInput, kind: WatchKindId | undefined): WatchFieldsGroup | undefined {
  if (!input.fieldsShown) return undefined;
  const advice = watchAdvice(kind, input.model);
  if (!kind || !advice) {
    return {
      state: 'noAdvice',
      title: 'Datavelden',
      lines: [],
      noAdviceText: WATCH_SHEET_TEXT.noAdvice,
      rowTitle: WATCH_SHEET_TEXT.fieldsRow,
      // Without a kind the page opens on "Zone 2".
      to: WATCH_FIELDS_PAGE,
    };
  }
  const own = WATCH_SLOTS.some((slot) => !!resolveVersion(input.store, kind, slot, input.model));
  return {
    state: 'ready',
    title: `Datavelden · ${kindLabel(kind)}`,
    lines: advice.pages.map((p, i) => `Pagina ${i + 1}: ${p.fields.map((id) => fieldLabel(input.model, id)).join(', ')}`),
    why: advice.pages[0]?.why,
    ownVersionLine: own ? WATCH_SHEET_TEXT.ownVersion : undefined,
    rowTitle: WATCH_SHEET_TEXT.fieldsRow,
    to: `${WATCH_FIELDS_PAGE}?soort=${kind}`,
  };
}

export function watchSheet(asked: WatchSheetInput): WatchSheetView {
  const other = asked.brand !== 'garmin';
  const input = other ? { ...asked, garmin: undefined, fieldsShown: false, hasZonesNote: false } : asked;
  const workout = workoutGroup(input);
  const hasWorkout = !workout.emptyText && (!other || workout.parts.length > 0);
  const ownKind = watchKindOf(input.template);
  const kind = ownKind === 'hills' && flatChoice(input.template.id, input.place) ? 'intervals' : ownKind;
  const hasAdvice = !!kind && !!watchAdvice(kind, input.model);
  // Only for a training that can go on a watch. Strength and rest have neither a workout nor advice for the fields. A
  // race and a test run have a workout, but no advice for the fields.
  const hasWatchSheet = hasWorkout || (input.fieldsShown && hasAdvice);
  const fields = hasWatchSheet ? fieldsGroup(input, kind) : undefined;
  const zones = hasWatchSheet && input.hasZonesNote ? { title: WATCH_SHEET_TEXT.zones, to: WATCH_PAGE, section: 'horloge-instellen' } : undefined;
  const linkedShown = input.showStatus && !!input.status && LINKED.has(input.status) && !!input.statusText;
  const rowSub = linkedShown ? input.statusText! : other ? WATCH_SHEET_TEXT.rowSubWorkout : WATCH_SHEET_TEXT.rowSub;
  return { hasWatchSheet, workout, fields, zones, rowSub };
}
