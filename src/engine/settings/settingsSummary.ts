// What the rows and groups of the settings say. One place, so the search field, the overview and the group pages never
// say different things. A row has the title on the left, the value on the right and at most one line below (`sub`): a
// fact or a source, never an explanation.

import { SHEET_ROWS, SHOW_WHEN, isRowShown } from '../../data/settingsLayout';
import type { RowContext } from '../../data/settingsLayout';
import { ADVICE_SPECS } from './settingsDiff';
import { isOutOfSight } from './fixedSettings';
import { isRowPending, isRowUnknown, type SettingsSource } from './settingsPending';
import type { RowSummary, SettingsFacts } from './summary/summaryTypes';
import { resolveWatchBrand } from '../integrations/watchBrand';
import { deviceOf } from './summary/summaryFormat';
import { planningRow } from './summary/summaryPlanning';
import { goalRow } from './summary/summaryGoal';
import { forgeRow } from './summary/summaryForge';
import { bodyRow } from './summary/summaryBody';
import { todayRow } from './summary/summaryToday';
import { routeRow } from './summary/summaryRoute';
import { insightRow } from './summary/summaryInsight';
import { connectionsRow } from './summary/summaryConnections';
import { dataRow } from './summary/summaryData';

// One line below a row fits on 360 px. A test keeps every line within this length.
export const SUB_MAX_LENGTH = 40;

export function rowContext(f: SettingsFacts): RowContext {
  const support = f.notice?.support ?? 'ready';
  return {
    garminWatch: resolveWatchBrand(f.settings.watchBrand, f.phone?.appleMobile === true) === 'garmin',
    androidPhone: f.phone?.appleMobile !== true,
    strap: f.phone?.strap === true,
    offline: f.phone?.offline === true,
    garmin: f.watch?.linked === true,
    healthConnect: f.healthConnect?.enabled === true,
    activities: f.watch?.use.activities !== false,
    sendToWatch: f.watch?.sendEnabled === true,
    goal: f.goal !== null,
    program: f.position !== null,
    trek: f.treks > 0,
    trekGoal: f.trekGoal === true,
    mountain: f.mountain === true,
    strengthTrainings: f.strengthDurations.length > 0,
    longSundayVisible: f.longSundayVisible,
    calmStart: f.calmStartOpen === true,
    strengthStart: f.strengthStart !== undefined,
    noGoal: f.noGoal === true,
    race: !!f.raceGoal,
    timedRace: f.goalUse?.timedRace === true,
    strengthGoal: f.goalUse?.strength === true,
    limitGoal: f.goalUse?.limit === true,
    backButton: f.phone?.appleMobile !== true,
    sameDayAllowed: f.pairing !== 'never',
    folderSupported: f.folderSupported || f.autoBackup?.platform === 'app',
    noticeAvailable: support !== 'unavailable' && support !== 'not_installed',
    timed: deviceOf(f)?.timed === true,
    liveUpdate: f.liveUpdate === true,
    bodyFat: f.hasBodyFat === true,
  };
}

// Whether the row belongs here now (`hidden`) comes from SHOW_WHEN in data/settingsLayout.ts, so the dependencies are
// in one place.
export function rowSummary(rowId: string, f: SettingsFacts): RowSummary {
  const waiting = unsettledRow(rowId, f);
  if (waiting) return { ...waitingSummary(baseSummary(rowId, f), waiting), hidden: false };
  const base = isRowPending(rowId, f.pending)
    ? waitingSummary(baseSummary(rowId, f), 'Bezig…')
    : isRowUnknown(rowId, f.unknown)
      ? waitingSummary(baseSummary(rowId, f), 'Onbekend')
      : baseSummary(rowId, f);
  if (SHOW_WHEN[rowId]) return { ...base, hidden: !isRowShown(rowId, f.settings, rowContext(f)) };
  return isEmptySheet(rowId, f) ? { ...base, hidden: true } : base;
}

// A row that only opens a sheet goes when nothing in that sheet has a place now.
function isEmptySheet(rowId: string, f: SettingsFacts): boolean {
  const inside = SHEET_ROWS[rowId];
  return inside !== undefined && !inside.some((id) => !isOutOfSight(id, f.settings) && !rowSummary(id, f).hidden);
}

// The conditions of rowContext that come from a source. While that source is not in or unknown we do not know whether
// the row belongs here, so it stays visible with a word for that instead of disappearing.
const CONTEXT_OF_SOURCE: Partial<Record<SettingsSource, (keyof RowContext)[]>> = {
  watch: ['garmin', 'activities', 'sendToWatch'],
  healthConnect: ['healthConnect'],
  device: ['timed', 'noticeAvailable'],
  autoBackup: ['folderSupported'],
};

function unsettledRow(rowId: string, f: SettingsFacts): 'Bezig…' | 'Onbekend' | undefined {
  if (!SHOW_WHEN[rowId]) return undefined;
  const ctx = rowContext(f);
  if (isRowShown(rowId, f.settings, ctx)) return undefined;
  const open = (list: readonly SettingsSource[] | undefined) => (list ?? []).flatMap((src) => CONTEXT_OF_SOURCE[src] ?? []);
  const guess = { ...ctx };
  for (const key of [...open(f.pending), ...open(f.unknown)]) guess[key] = true;
  if (!isRowShown(rowId, f.settings, guess)) return undefined;
  // While at least one source still loads the row says so; otherwise the source is unknown.
  return open(f.pending).length > 0 ? 'Bezig…' : 'Onbekend';
}

// A row that waits for a source, or got no answer: only the title and this word, dimmed, without a line below that
// would be a fact we do not know.
const waitingSummary = (base: RowSummary, value: string): RowSummary => ({ title: base.title, auto: base.auto, value, dim: true });

// Each domain answers for its own rows; a row without a value gets an empty summary.
function baseSummary(rowId: string, f: SettingsFacts): RowSummary {
  return (
    planningRow(rowId, f) ??
    goalRow(rowId, f) ??
    forgeRow(rowId, f) ??
    bodyRow(rowId, f) ??
    todayRow(rowId, f) ??
    routeRow(rowId, f) ??
    insightRow(rowId, f) ??
    connectionsRow(rowId, f) ??
    dataRow(rowId, f) ??
    {}
  );
}

// The value as a search result shows it.
export function searchValue(rowId: string, f: SettingsFacts): { text: string; dim: boolean } {
  const r = rowSummary(rowId, f);
  if (r.checked !== undefined) return { text: r.checked ? 'Aan' : 'Uit', dim: !r.checked };
  return { text: r.value ?? '', dim: !!r.dim };
}

// Always the value of the setting itself, never that of the row whose sheet holds it. First its own summary, then the
// value from the list of adjusted settings; without a value of its own it shows none.
export function searchResultValue(settingId: string, f: SettingsFacts): { text: string; dim: boolean } {
  const own = searchValue(settingId, f);
  if (own.text) return own;
  const spec = ADVICE_SPECS.find((a) => a.id === settingId);
  return spec ? { text: spec.value(f.settings), dim: false } : own;
}
