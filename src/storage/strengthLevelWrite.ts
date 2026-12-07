// ASCEND: je niveau schrijven zonder het krachtmodel uit geheugen terug te zetten (Krachtblok-wizard fase 4, Warden
// punt C). Het blad Je niveau, het voorstel en de start rekenen een nieuw model met een functie uit
// engine/strengthLevel.ts; hier gaat die functie in één settings-transactie over wat er nu echt staat, en komt alleen
// wat erbij kwam in levelHistory (achteraan) en levelAsked (per mijlpaal de dag) terug. Elk ander veld van het
// krachtmodel blijft zoals het in de opslag staat, ook als een ander tabblad het net veranderde.

import { MetaRepo, DEFAULT_SETTINGS, type AppSettings } from './database';
import type { LevelEntry, StrengthSettings } from '../engine/strengthSettings';
import { withStartLevel } from '../engine/levelSheet';

export type LevelChange = (model: StrengthSettings | undefined) => StrengthSettings | undefined;

// Wat de opslag nodig heeft; de tests geven er een eigen in.
export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

// Alleen wat er bij kwam: regels achter de regels die er al stonden, dagen in levelAsked en de stand `levelMode`. Een functie die een
// regel weghaalt of herschrijft heeft geen effect op wat er stond (append-only).
// Een nieuwe regel krijgt het tijdstip `at` (R31: een mijlpaal en een keuze op dezelfde dag op volgorde).
export function levelOnly(fresh: StrengthSettings | undefined, next: StrengthSettings | undefined, at?: string): StrengthSettings | undefined {
  const had = fresh?.levelHistory ?? [];
  const after = next?.levelHistory ?? [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const prefix = after.length >= had.length && had.every((e, i) => same(e, after[i]));
  const added = (prefix ? after.slice(had.length) : []).map((e) => (at && !e.at ? { ...e, at } : e));
  const asked = { ...(fresh?.levelAsked ?? {}) };
  let askedChanged = false;
  for (const [id, date] of Object.entries(next?.levelAsked ?? {})) {
    if (asked[id] !== date && (!asked[id] || date > asked[id])) { asked[id] = date; askedChanged = true; }
  }
  // De stand (Eén niveau of Per onderdeel, fase 4b) is een voorkeur en geen regel: alleen een geldige waarde die
  // verschilt van wat er staat gaat terug, en zonder waarde in `next` blijft de opgeslagen staan.
  const mode = next?.levelMode === 'een' || next?.levelMode === 'onderdeel' ? next.levelMode : undefined;
  const modeChanged = mode !== undefined && mode !== fresh?.levelMode;
  if (added.length === 0 && !askedChanged && !modeChanged) return fresh;
  return {
    ...(fresh ?? {}),
    ...(modeChanged ? { levelMode: mode } : {}),
    ...(added.length > 0 ? { levelHistory: [...had, ...added] } : {}),
    ...(askedChanged ? { levelAsked: asked } : {}),
  } as StrengthSettings;
}

// Eén transactie: vers lezen, de functie toepassen, alleen de aanvulling schrijven. Geeft de instellingen zoals ze nu
// zijn, zodat het scherm ze kan overnemen.
export async function writeLevelChange(change: LevelChange, update: SettingsUpdate = settingsUpdate, now: () => string = () => new Date().toISOString()): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    const model = levelOnly(base.strengthModel, change(base.strengthModel), now());
    return model === base.strengthModel ? base : { ...base, strengthModel: model };
  });
}

// Het antwoord op de ervaringsvraag van de start, na Akkoord: één regel achteraan.
export function writeStartLevel(entry: LevelEntry, update: SettingsUpdate = settingsUpdate): Promise<AppSettings> {
  return writeLevelChange((m) => withStartLevel(m, entry) ?? m, update);
}
