// ASCEND: wat het blad aan het blokeinde schrijft (Krachtblok-wizard fase 5). Elk met een tijdsgrens; de aanroeper
// toont de uitkomst en neemt de teruggegeven instellingen over.
//
// forgePlan draagt historie (lightWeeks met undoneAt): het gaat nooit als heel veld uit het geheugen terug. Alles hier
// draait op wat vers in de opslag staat, in één settings-transactie.
// - Akkoord: `blockEndAcceptChange` is de functie die acceptKrachtblok op de vers gelezen instellingen draait. De
//   nadruk en de lichte week gaan in het blok van het nieuwe id (samengevoegd met wat er al stond); een hoger niveau
//   gaat door `levelOnly` (alleen erbij, met tijdstip, R31).
// - Liever niet aan het blokeinde: eerst het blok (vers gelezen, alleen einde, lengte en updatedAt), dan in één
//   transactie de dag in `lightAsked` en, als er een niveauvoorstel was, de dag in `levelAsked`.
// - Het losse voorstel voor een lichte week: één rij erbij, of de dag van Liever niet.
// - Rustig terug beginnen (fase 6): de weken als rijen met `from: 'pauze'`, of de dag van je laatste krachtlog in
//   `restartAsked`; Stoppen zet `undoneAt` op de resterende weken. Allemaal via `writeLightChange`.

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { blockEndDeclined, blockEndModel, lightDeclined } from '../engine/blockEnd';
import { restartDeclined, type RestartDue } from '../engine/restartAfterBreak';
import { acceptLevelProposal, declineLevelProposal, type LevelProposal } from '../engine/strengthLevel';
import type { StrengthSettings } from '../engine/strengthSettings';
import { withTimeout } from '../utils/withTimeout';
import { DEFAULT_SETTINGS, MetaRepo, StrengthProgramStrategiesRepo, type AppSettings } from './database';
import { levelOnly } from './strengthLevelWrite';

export const BLOCK_END_WRITE_MS = 15000;

export type ModelChange = (model: StrengthSettings | undefined) => StrengthSettings;
export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

// Het blok staat er, maar de dag van Liever niet niet: de uitkomst zegt dat het half is.
export class HalfWrittenError extends Error {
  constructor() {
    super('half geschreven');
    this.name = 'HalfWrittenError';
  }
}

// Alleen `forgePlan` en wat `levelOnly` toelaat gaat terug; de rest van het opgeslagen model blijft zoals het stond.
export function forgePlanOnly(fresh: StrengthSettings | undefined, next: StrengthSettings): StrengthSettings | undefined {
  if (JSON.stringify(fresh?.forgePlan) === JSON.stringify(next.forgePlan)) return fresh;
  const out: StrengthSettings = { ...(fresh ?? {}) };
  if (next.forgePlan === undefined) delete out.forgePlan;
  else out.forgePlan = next.forgePlan;
  return out;
}

export function writeForgePlanChange(change: ModelChange, update: SettingsUpdate = settingsUpdate, at: string = new Date().toISOString()): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    const next = change(base.strengthModel);
    const plan = forgePlanOnly(base.strengthModel, next);
    const model = levelOnly(plan, next, at);
    return model === base.strengthModel ? base : { ...base, strengthModel: model };
  });
}

// Akkoord aan het blokeinde, als functie op de vers gelezen instellingen (voor acceptKrachtblok).
// Met `restart` is de schakelaar Begin rustig terug (R45).
export function blockEndAcceptChange(args: { oldId: string; newId: string; light: boolean; today: string; now: string; level?: LevelProposal; restart?: Pick<RestartDue, 'weekStart' | 'weeks' | 'blockId' | 'lastDate'> }): ModelChange {
  const { oldId, newId, light, today, now, level, restart } = args;
  return (fresh) => {
    const after = blockEndModel({ model: fresh, oldId, newId, light, today, now, ...(restart ? { restart } : {}) });
    if (!level) return after;
    return levelOnly(after, acceptLevelProposal(after, level, today), now) ?? after;
  };
}

// Liever niet aan het blokeinde: de dag in lightAsked en, met een niveauvoorstel, ook dat voorstel afgewezen. Stond
// Rustig terug in het blad, dan ook die pauze (`restartAsked`), zodat hij niet meteen als los blad terugkomt.
export function blockEndDeclineChange(args: { blockId: string; today: string; level?: LevelProposal; restart?: Pick<RestartDue, 'blockId' | 'lastDate'> }): ModelChange {
  return (fresh) => {
    const light = lightDeclined(fresh, args.blockId, args.today);
    const after = args.restart ? restartDeclined(light, args.restart) : light;
    return args.level ? declineLevelProposal(after, args.level, args.today) : after;
  };
}

export interface BlockEndWriteDeps {
  updateSettings?: SettingsUpdate;
  readStrategies?: () => Promise<StrengthProgramStrategy[]>;
  putStrategy?: (s: StrengthProgramStrategy) => Promise<unknown>;
  timeoutMs?: number;
  now?: () => string;
}

// Liever niet aan het blokeinde. Eerst het blok: lukt dat niet, dan is er niets veranderd. Daarna de dagen in de
// instellingen; lukt dat niet, dan gooit het HalfWrittenError (het blok loopt dan wel door).
// `shownEnd` is het einde dat het blad toonde. Staat het einde in de opslag daar al voorbij (een eerdere tik kwam na
// 'Nog niet bevestigd' toch aan), dan schrijft dit het blok niet nog eens: een tweede tik verlengt niet opnieuw.
export async function writeBlockEndDecline(args: { blockId: string; today: string; shownEnd: string | undefined; change: ModelChange }, deps: BlockEndWriteDeps = {}): Promise<AppSettings> {
  const read = deps.readStrategies ?? (() => StrengthProgramStrategiesRepo.getAll());
  const put = deps.putStrategy ?? ((s: StrengthProgramStrategy) => StrengthProgramStrategiesRepo.put(s));
  const now = (deps.now ?? (() => new Date().toISOString()))();
  const work = (async () => {
    const fresh = (await read()).find((s) => s.id === args.blockId);
    if (!fresh) throw new Error('blok niet gevonden');
    const later = blockEndDeclined(fresh, args.today, now);
    const already = (fresh.plannedEndDate ?? '') > (args.shownEnd ?? '');
    if (!already) await put({ ...fresh, plannedEndDate: later.plannedEndDate, plannedBlockWeeks: later.plannedBlockWeeks, updatedAt: later.updatedAt });
    try {
      return await writeForgePlanChange(args.change, deps.updateSettings ?? settingsUpdate, now);
    } catch {
      throw new HalfWrittenError();
    }
  })();
  return withTimeout(work, deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}

// Akkoord of Liever niet op de losse lichte week.
export function writeLightChange(change: ModelChange, deps: BlockEndWriteDeps = {}): Promise<AppSettings> {
  return withTimeout(writeForgePlanChange(change, deps.updateSettings ?? settingsUpdate), deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}
