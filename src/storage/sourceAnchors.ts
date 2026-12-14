// ASCEND: de ronde voor de getallen van je bronnen (I-424 stap 2, engine/sourceAnchors.ts). Leest bij elke
// opening wat de gekoppelde bron als drempel en maximum voor hardlopen houdt (ook als de zones van ASCEND niet
// naar je horloge gaan), bewaart dat op het toestel met het tijdstip, en stelt daarna je maximum en je
// rusthartslag bij als "Getallen van je bronnen" op Automatisch bijstellen staat. Gooit nooit: een bron die niet
// antwoordt laat staan wat er stond en zegt dat in de regel. Geen sleutel, geen getal in een log.

import type { SourceHeartAnchors } from '../models/sourceAnchors';
import type { DataSourceAdapter } from '../integrations/types';
import { createIntervalsIcuAdapter, type FetchOptions, type IntervalsConnection } from '../integrations/intervalsIcu';
import { resolveSourceAnchors, restFromMornings, restPatch, sourceMaxPatch, type MorningRest } from '../engine/sourceAnchors';
import { measuredMaxHr, ownMaxPatch, resolveOwnMax, type MeasuredMax } from '../engine/ownMaxHr';
import { filterRecovery } from '../engine/watchUse';
import { todayISO } from '../utils/dates';
import { DEFAULT_SETTINGS, MetaRepo, RecoveryMetricsRepo, SessionLogsRepo, SettingsRepo } from './database';
import type { AppSettings } from './databaseSettings';
import { getConnection, getWatchState, isFetchDue, MIN_FETCH_INTERVAL_MINUTES } from './externalActivities';

const KEY = 'sourceHeartAnchors';

// Na elke schrijfactie, zodat het blad Hartslag opnieuw leest.
export const SOURCE_ANCHORS_EVENT = 'ascend-source-anchors-changed';

const num = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : undefined);
const str = (s: unknown): string | undefined => (typeof s === 'string' && s ? s : undefined);

export function cleanSourceAnchors(raw: unknown): SourceHeartAnchors | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const source = str(r.source);
  if (!source) return undefined;
  return { source, lthr: num(r.lthr), maxHr: num(r.maxHr), readAt: str(r.readAt), triedAt: str(r.triedAt), ...(r.failed === true ? { failed: true } : {}) };
}

export async function getSourceAnchors(): Promise<SourceHeartAnchors | undefined> {
  return cleanSourceAnchors(await MetaRepo.get<unknown>(KEY));
}

async function put(value: SourceHeartAnchors | undefined): Promise<void> {
  if (value) await MetaRepo.set(KEY, value);
  else await MetaRepo.delete(KEY);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event(SOURCE_ANCHORS_EVENT));
}

// Het midden van je ochtenden zoals de app ze nu leest (wat uit staat telt niet mee).
export async function readMorningRest(today: string = todayISO()): Promise<MorningRest> {
  try {
    const [metrics, state] = await Promise.all([RecoveryMetricsRepo.getAll(), getWatchState()]);
    return restFromMornings(filterRecovery(metrics, state.use), today);
  } catch {
    return { days: 0 };
  }
}

// Je maximum zoals je eigen lopen het zeggen (engine/ownMaxHr.ts). Leest de logs; bij een leesfout niets.
export async function readOwnMax(today: string = todayISO()): Promise<MeasuredMax | undefined> {
  try {
    return measuredMaxHr(await SessionLogsRepo.getAll(), today);
  } catch {
    return undefined;
  }
}

export interface SourceAnchorOptions extends FetchOptions {
  connection?: IntervalsConnection | null;
  adapter?: DataSourceAdapter;
  now?: Date;
  today?: string;
  // Sla de rem van een kwartier over.
  force?: boolean;
}

export interface SourceAnchorResult {
  // Er is een getal in je instellingen veranderd: de app leest opnieuw.
  changed: boolean;
  // Je maximum is bijgesteld: de workouts op je horloge volgen.
  maxChanged: boolean;
}

let running: Promise<SourceAnchorResult> | undefined;

// Eén ronde tegelijk; een tweede aanroep krijgt de uitkomst van de lopende.
export function syncSourceAnchors(options: SourceAnchorOptions = {}): Promise<SourceAnchorResult> {
  if (!running) {
    running = run(options).finally(() => {
      running = undefined;
    });
  }
  return running;
}

// Lezen, beslissen en schrijven in één transactie op de instellingen: de patch wordt gebouwd uit wat er op dat
// moment staat, nooit uit een kopie van voor de netwerkaanroep. Typte je intussen zelf een getal, dan rekent de
// ronde daarmee en blijft je regel in het verloop staan. `make` moet synchroon zijn. Een schrijfpoging die
// mislukt verandert niets en geeft false.
export async function patchSettings(make: (settings: AppSettings) => Partial<AppSettings> | undefined): Promise<boolean> {
  let changed = false;
  try {
    await MetaRepo.update<Partial<AppSettings>>('settings', (stored) => {
      changed = false;
      const patch = make({ ...DEFAULT_SETTINGS, ...stored });
      if (!patch) return stored ?? {};
      changed = true;
      return { ...DEFAULT_SETTINGS, ...stored, ...patch };
    });
  } catch {
    return false;
  }
  return changed;
}

async function run(options: SourceAnchorOptions): Promise<SourceAnchorResult> {
  const result: SourceAnchorResult = { changed: false, maxChanged: false };
  try {
    const now = options.now ?? new Date();
    const today = options.today ?? todayISO();
    const first = await SettingsRepo.get();
    // Eén ronde, twee instellingen: de bron en je eigen lopen kunnen los uit staan.
    const sourceOff = resolveSourceAnchors(first) === 'off';
    const ownOff = resolveOwnMax(first) === 'off';
    if (sourceOff && ownOff) return result;

    // 1. Wat de bron zegt, hoogstens eens per kwartier.
    let stored = await getSourceAnchors();
    let read: SourceHeartAnchors | undefined;
    if (!sourceOff) {
      const connection = options.connection === undefined ? await getConnection() : options.connection;
      const adapter = options.adapter ?? createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
      if (adapter.isConnected() && adapter.fetchHeartAnchors && (options.force || isFetchDue(stored?.triedAt, now, MIN_FETCH_INTERVAL_MINUTES))) {
        const at = now.toISOString();
        try {
          const got = await adapter.fetchHeartAnchors();
          if (got) {
            // Deze ronde echt gelezen; alleen daarop mag je maximum bewegen.
            read = { source: got.source, lthr: got.lthr, maxHr: got.maxHr, readAt: at, triedAt: at };
            // Een geslaagde lezing zonder getal (de bron heeft geen instelling voor hardlopen) wist het laatst bekende niet.
            const old = stored?.source === got.source ? stored : undefined;
            stored = { ...read, lthr: got.lthr ?? old?.lthr, maxHr: got.maxHr ?? old?.maxHr };
          }
        } catch {
          stored = { ...(stored ?? { source: adapter.id }), triedAt: at, failed: true };
        }
        await put(stored);
      } else if (!adapter.isConnected() && stored) {
        await put(undefined);
      }
    }

    // 2. Je maximum: de keuze en de getallen worden in de schrijfstap zelf opnieuw gelezen.
    if (read && (await patchSettings((s) => sourceMaxPatch(s, read, today)))) {
      result.changed = true;
      result.maxChanged = true;
    }
    // 3. Je maximum uit je eigen lopen (I-424 stap 3): na de bron, zodat een hogere loop de bron overtreft.
    if (!ownOff) {
      const own = await readOwnMax(today);
      if (await patchSettings((s) => ownMaxPatch(s, own, today))) {
        result.changed = true;
        result.maxChanged = true;
      }
    }
    // 4. Je rusthartslag uit je ochtenden (hoort bij de instelling voor je bronnen).
    if (!sourceOff) {
      const rest = await readMorningRest(today);
      if (await patchSettings((s) => restPatch(s, rest, today))) result.changed = true;
    }
  } catch (err) {
    console.error('Source anchors round failed', err instanceof Error ? err.name : 'error');
  }
  return result;
}
