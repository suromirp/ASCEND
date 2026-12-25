// Search in the settings (data/settingsIndex.ts). Capitals and accents do not matter. Every word must fit somewhere
// (title, keywords, explanation or group); the better it fits and the earlier in the title, the higher the result.
// Equal scores keep the order of the index, so the outcome is predictable.

import type { SettingsGroupId } from '../../data/settingsIndex';
import { settingsPageAlso, settingsPageTitle } from '../../data/settingsLayout';

export interface SearchableSetting {
  id: string;
  title: string;
  note: string;
  group: SettingsGroupId;
  keywords: string[];
}

export interface SettingsSearchResult<T extends SearchableSetting = SearchableSetting> {
  item: T;
  score: number;
}

export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// Words without punctuation at the edges: "horloge." finds the same as "horloge", and "intervals.icu" stays whole.
const words = (text: string): string[] =>
  normalizeSearch(text)
    .split(/[^a-z0-9.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);

// What one word of the search gives for one setting; 0 does not fit.
function tokenScore(token: string, item: SearchableSetting): number {
  const titleWords = words(item.title);
  const title = normalizeSearch(item.title);
  let best = 0;
  if (titleWords.includes(token)) best = Math.max(best, 10);
  else if (titleWords.some((w) => w.startsWith(token))) best = Math.max(best, 8);
  else if (title.includes(token)) best = Math.max(best, 5);

  // The first keyword is the main synonym and weighs a little more.
  item.keywords.forEach((keyword, position) => {
    const k = normalizeSearch(keyword);
    if (k === token || words(keyword).includes(token)) best = Math.max(best, position === 0 ? 9 : 7);
    else if (words(keyword).some((w) => w.startsWith(token))) best = Math.max(best, 5);
    else if (k.includes(token)) best = Math.max(best, 3);
  });

  const note = normalizeSearch(item.note);
  if (words(item.note).some((w) => w.startsWith(token))) best = Math.max(best, 2);
  else if (note.includes(token)) best = Math.max(best, 1);

  const groupNames = `${settingsPageTitle(item.group)} ${settingsPageAlso(item.group)}`;
  if (normalizeSearch(groupNames).includes(token)) best = Math.max(best, 1);
  return best;
}

export function searchSettings<T extends SearchableSetting>(query: string, index: readonly T[]): SettingsSearchResult<T>[] {
  const tokens = words(query);
  if (tokens.length === 0) return [];
  const whole = normalizeSearch(query);
  const scored: { item: T; score: number; order: number }[] = [];
  index.forEach((item, order) => {
    let total = 0;
    for (const token of tokens) {
      const s = tokenScore(token, item);
      if (s === 0) return;
      total += s;
    }
    // The whole search at the start of the title is a clear hit.
    if (normalizeSearch(item.title).startsWith(whole)) total += 5;
    scored.push({ item, score: total, order });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ item, score }) => ({ item, score }));
}
