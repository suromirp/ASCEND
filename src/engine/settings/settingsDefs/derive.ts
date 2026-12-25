// Derives the index, the rows, the places, the conditions and the keys of the explanations from the definitions.
// data/settingsIndex.ts and data/settingsLayout.ts read them here; data/settingsHelp.ts builds the text itself.

import type { PageRows, SettingsPageId } from '../../../data/settingsLayout';
import type { SettingsIndexItem } from '../../../data/settingsIndex';
import type { Blocker, ChoiceDef, SettingDef } from './types';
import { ALL_DEFS, DEFS, PAGE_ORDER } from './index';
import { INDEX_ORDER } from './order';
import { ALL_SHOWN, SHOWN_PAGE } from '../shownSettings';

// Follows a list of ids; an id that is not in it comes after the last one of its group.
function inOrder<T extends { id: string; page: SettingsPageId }>(items: readonly T[], order: readonly string[]): T[] {
  const pos = new Map(order.map((id, i) => [id, i]));
  const result = items.filter((d) => pos.has(d.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  for (const d of items.filter((x) => !pos.has(x.id))) {
    let at = -1;
    result.forEach((r, i) => { if (r.page === d.page) at = i; });
    result.splice(at === -1 ? result.length : at + 1, 0, d);
  }
  return result;
}

export function deriveIndex(defs: readonly SettingDef[] = ALL_DEFS): SettingsIndexItem[] {
  return inOrder(defs.filter((d) => d.search !== false), INDEX_ORDER).map((d) => ({
    id: d.id,
    title: d.title,
    group: d.page,
    note: d.note ?? '',
    keywords: d.keywords ?? [],
    ...(d.route ? { route: d.route } : {}),
  }));
}

// The sentence of a setting; with strength training off the variant without strength, when there is one.
export function noteFor(id: string, strengthOn: boolean, defs: readonly SettingDef[] = ALL_DEFS): string {
  const d = defs.find((x) => x.id === id);
  return (!strengthOn && d?.noteNoStrength) || d?.note || '';
}

const shownAt = (id: string): number => (ALL_SHOWN as readonly string[]).indexOf(id);

export function derivePageRows(defs: readonly SettingDef[] = ALL_DEFS): Record<SettingsPageId, PageRows> {
  const out = {} as Record<SettingsPageId, PageRows>;
  for (const page of PAGE_ORDER) {
    const rows = defs.filter((d) => d.page === page && 'row' in d.place);
    // These come from every group file, so their order is that of the page and not of the files.
    if (page === SHOWN_PAGE) rows.sort((a, b) => shownAt(a.id) - shownAt(b.id));
    const kind = (d: SettingDef) => ('row' in d.place ? (d.place.advanced ? 'advanced' : d.place.footer ? 'footer' : 'rows') : null);
    const footer = rows.filter((d) => kind(d) === 'footer').map((d) => d.id);
    out[page] = {
      rows: rows.filter((d) => kind(d) === 'rows').map((d) => d.id),
      advanced: rows.filter((d) => kind(d) === 'advanced').map((d) => d.id),
      ...(footer.length > 0 ? { footer } : {}),
    };
  }
  return out;
}

export function deriveLinks(defs: readonly SettingDef[] = ALL_DEFS): Record<string, SettingsPageId> {
  return Object.fromEntries(defs.filter((d) => 'link' in d.place).map((d) => [d.id, d.page]));
}

export function deriveMoved(defs: readonly SettingDef[] = ALL_DEFS): Record<string, { row: string; sheet?: boolean }> {
  return Object.fromEntries(defs.flatMap((d) => ('in' in d.place ? [[d.id, { row: d.place.in, sheet: true }]] : 'on' in d.place ? [[d.id, { row: d.place.on }]] : [])));
}

export function deriveShowWhen(defs: readonly SettingDef[] = ALL_DEFS): Record<string, Blocker[]> {
  return Object.fromEntries(defs.flatMap((d) => (d.showWhen ? [[d.id, d.showWhen]] : [])));
}

// The key of the explanation: its own, or that of the definition it borrows from.
function helpKeyOf(def: SettingDef, defs: readonly SettingDef[] = ALL_DEFS): string | undefined {
  if (!def.help) return undefined;
  if (def.help !== true) {
    const from = def.help.from;
    const owner = defs.find((d) => d.id === from);
    return owner ? helpKeyOf(owner, defs) : undefined;
  }
  return def.helpKey ?? def.id;
}

// The explanation behind the i of a row on the group page, unless the row shows no i (`rowInfo: false`).
export function rowHelpKey(id: string, defs: readonly SettingDef[] = ALL_DEFS): string | undefined {
  const def = defs === ALL_DEFS ? DEFS[id] : defs.find((d) => d.id === id);
  return def && def.rowInfo !== false ? helpKeyOf(def, defs) : undefined;
}

// The keys that have an explanation. Light, because the text only loads in the settings (data/settingsHelpKeys.ts). A
// key that is made twice is in `doubles`.
export function deriveHelpKeys(defs: readonly SettingDef[] = ALL_DEFS): { keys: string[]; doubles: string[] } {
  const keys: string[] = [];
  const doubles: string[] = [];
  for (const d of defs) {
    if (d.help !== true) continue;
    const key = d.helpKey ?? d.id;
    if (keys.includes(key)) doubles.push(key);
    else keys.push(key);
  }
  return { keys, doubles };
}

export function deriveChoices(defs: readonly SettingDef[] = ALL_DEFS): { choices: Record<string, ChoiceDef<string | number>>; doubles: string[] } {
  const choices: Record<string, ChoiceDef<string | number>> = {};
  const doubles: string[] = [];
  for (const d of defs) {
    if (!d.choice) continue;
    if (choices[d.choice.key]) doubles.push(d.choice.key);
    choices[d.choice.key] = d.choice.def;
  }
  return { choices, doubles };
}
