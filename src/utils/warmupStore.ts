// ASCEND: wat je vandaag van de warming-up deed (docs/beslissingen/2026-11-29-warming-up-kracht.md).
//
// Per training en dag de gedane plekken en de keuzes die alleen voor die dag gelden ("Heb je er een bij je?").
// Geen log: het gaat nooit in het logboek, de export of een SessionLog. Dagen van voor vandaag gaan bij het
// lezen weg. Een lees- of schrijffout valt stil terug op een lege stand; de lijst blijft gewoon bruikbaar.

import { todayISO } from './dates';

const KEY = 'ascend.opwarmen';
const EVENT = 'ascend:opwarmen';

export interface WarmupDay {
  done: string[];
  today: Record<string, string>;
}

type Store = Record<string, WarmupDay>;

const EMPTY: WarmupDay = { done: [], today: {} };
const dayKey = (templateId: string, date: string) => `${templateId}|${date}`;
const isDay = (k: string) => /\|\d{4}-\d{2}-\d{2}$/.test(k);

function cleanDay(raw: unknown): WarmupDay | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<WarmupDay>;
  const done = Array.isArray(r.done) ? [...new Set(r.done.filter((x): x is string => typeof x === 'string' && x.length <= 40))].slice(0, 20) : [];
  const today = r.today && typeof r.today === 'object' && !Array.isArray(r.today)
    ? Object.fromEntries(Object.entries(r.today).filter((e): e is [string, string] => typeof e[1] === 'string' && e[0].length <= 40 && e[1].length <= 60).slice(0, 20))
    : {};
  return { done, today };
}

function readStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const from = todayISO();
    const out: Store = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!isDay(k) || k.slice(-10) < from) continue;
      const day = cleanDay(v);
      if (day) out[k] = day;
    }
    return out;
  } catch {
    return {};
  }
}

export function readWarmupDay(templateId: string, date: string): WarmupDay {
  return readStore()[dayKey(templateId, date)] ?? EMPTY;
}

export function writeWarmupDay(templateId: string, date: string, day: WarmupDay): void {
  const store = readStore();
  const k = dayKey(templateId, date);
  if (day.done.length === 0 && Object.keys(day.today).length === 0) delete store[k];
  else store[k] = { done: [...new Set(day.done)], today: { ...day.today } };
  try {
    if (Object.keys(store).length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Geen vinkjes onthouden is geen ramp.
  }
}

export function onWarmupChange(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
