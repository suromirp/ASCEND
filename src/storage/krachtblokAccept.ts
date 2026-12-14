// ASCEND: Akkoord op een Krachtblok, alles of niets (Krachtblok-wizard 5.4 en randgeval R12). De volgorde: eerst de
// gemaakte trainingen, dan je doel en niveaus in de instellingen, dan het blok zelf via activateStrengthProgram (dat
// het voorstel vers rekent en de planning schrijft).
//
// IndexedDB kent geen transactie over deze winkels heen en activateStrengthProgram is een functie van de app (React),
// dus de schrijfacties komen van buiten (`deps`; voor de app `krachtblokStorageDeps`). Zo test
// krachtblokAccept.test.ts het met een opslag die halverwege faalt of hangt.
//
// Terugzetten (Warden fase 2):
// - Faalt een training of de instellingen, dan wijst er nog niets naar de gemaakte trainingen: de instellingen gaan
//   terug (alleen wat dit Akkoord veranderde en wat sindsdien niemand anders veranderde) en de trainingen gaan weg.
// - Geeft het blok false, dan weigerde activateStrengthProgram voor hij iets schreef: ook alles terug.
// - Gooit het blok een fout (of duurt het te lang), dan kunnen strategie en geplande sessies al geschreven zijn, ook
//   als pas `refresh` gooide. Dan verwijdert dit niets en zet het niets terug: de uitkomst zegt eerlijk dat het half
//   is (ACCEPT_FAILED_HALF).
// Werkt het blok een blok van daarnet bij (I-350, strengthBlockWrite.ts), dan verhuist eerst de nadruk onder het id dat
// blijft en volgt daarna het blok. Faalt de verhuizing, dan is aan het blok niets geschreven; faalt het blok daarna,
// dan staat de nadruk al onder het blok dat blijft en meldt dit ACCEPT_FAILED_HALF (er wordt niets verwijderd).
// Een activatie die over de grens van de wachtrij ging schrijft niets meer (ActivationTicket.check).
// Verwijderen kan alleen een `tpl_kb_`-training die dit Akkoord zelf schreef. Liever was dit één transactie over
// alle winkels; zolang dat niet kan, is dit de grens.
//
// De tijdsgrens (E3.7) staat hier, niet alleen in het blad: na de grens start geen volgende stap meer, en een stap
// die te laat toch klaar komt, wordt alsnog teruggezet (een training of de instellingen) in plaats van dat hij het
// terugzetten doorkruist.

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import { isGeneratedTemplateId } from '../engine/krachtblokDraft';
import type { StrengthSettings } from '../engine/strengthSettings';
import { SessionTemplatesRepo, SettingsRepo, type AppSettings } from './database';

export interface KrachtblokAcceptDeps {
  putTemplate: (t: SessionTemplate) => Promise<unknown>;
  deleteTemplate: (id: string) => Promise<unknown>;
  // `settings.strengthModel` zoals het nu in de opslag staat.
  readStrengthModel: () => Promise<StrengthSettings | undefined>;
  // Schrijft `settings.strengthModel` in zijn geheel, in de app via updateSettings (anders loopt de app achter).
  writeStrengthModel: (model: StrengthSettings | undefined) => Promise<unknown>;
  // activateStrengthProgram: false betekent geweigerd voor er iets geschreven is.
  activate: (strategy: StrengthProgramStrategy) => Promise<boolean>;
}

export interface KrachtblokAcceptInput {
  // De gemaakte trainingen (engine/krachtblokDraft.ts#draftTemplates); leeg bij "houden".
  templates: readonly SessionTemplate[];
  strategy: StrengthProgramStrategy;
  // De instellingen na Akkoord (draftStrengthModel) en zoals ze waren toen het concept gerekend werd. Alleen de
  // velden die daartussen verschillen gaan naar de opslag; in `forgePlan` alleen de blokken die verschillen.
  strengthModel?: StrengthSettings;
  previousModel?: StrengthSettings | undefined;
  // Of: een functie die op de vers gelezen instellingen draait (het blokeinde, fase 5). Gaat voor `strengthModel`.
  change?: (fresh: StrengthSettings | undefined) => StrengthSettings;
}

export type KrachtblokAcceptResult = { saved: true } | { saved: false; undone: boolean; note: string };

export const ACCEPT_FAILED = 'Je blok is niet opgeslagen. Er is niets veranderd.';
export const ACCEPT_FAILED_HALF = 'Je blok is niet opgeslagen, en terugzetten lukte niet helemaal. Open het Krachtblok opnieuw.';
// Een stap ging over de grens en loopt nog; het terugzetten volgt als hij klaar komt. Dan kan het blad niet zeggen
// dat er niets veranderde (Lookout fase 5).
export const ACCEPT_FAILED_PENDING = 'Je blok is niet opgeslagen. Controleer straks of je blok klopt.';
export const ACCEPT_TIMEOUT_MS = 15000;

type Model = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// De velden die dit Akkoord verandert (doel, forgePlan).
function changedKeys(before: StrengthSettings | undefined, after: StrengthSettings): string[] {
  const b = (before ?? {}) as Model;
  const a = after as Model;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !same(b[k], a[k]));
}

function withFields(base: StrengthSettings | undefined, from: StrengthSettings | undefined, keys: readonly string[]): StrengthSettings {
  const next: Model = { ...(base ?? {}) };
  const src = (from ?? {}) as Model;
  for (const k of keys) {
    if (src[k] === undefined) delete next[k];
    else next[k] = src[k];
  }
  return next as StrengthSettings;
}

type Plan = Record<string, unknown>;
// Historie in een blok: komt altijd uit wat vers in de opslag staat, nooit uit het concept (Warden fase 5).
const PLAN_HISTORY = new Set(['lightWeeks', 'lightAsked', 'restartAsked', 'rampFull', 'rampRows', 'rampAsked']);

// forgePlan draagt historie (lightWeeks met undoneAt, lightAsked; fase 5): nooit als heel veld en nooit als heel blok
// uit het geheugen terug. Per blok gaan alleen de velden die dit Akkoord veranderde (zoals `focus`) over wat er vers
// staat; de historie van dat blok en elk ander blok blijven zoals ze in de opslag staan.
export function mergeForgePlan(fresh: unknown, before: unknown, after: unknown): Plan | undefined {
  const f = { ...((fresh ?? {}) as Plan) };
  const b = (before ?? {}) as Plan;
  const a = (after ?? {}) as Plan;
  for (const id of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (same(b[id], a[id])) continue;
    const was = (b[id] ?? {}) as Plan;
    const now = (a[id] ?? {}) as Plan;
    const entry: Plan = { ...((f[id] ?? {}) as Plan) };
    for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (PLAN_HISTORY.has(k) || same(was[k], now[k])) continue;
      if (now[k] === undefined) delete entry[k];
      else entry[k] = now[k];
    }
    if (Object.keys(entry).length > 0) f[id] = entry;
    else delete f[id];
  }
  return Object.keys(f).length > 0 ? f : undefined;
}

// De oude vorm (strengthModel en previousModel) als functie op de vers gelezen instellingen.
function legacyChange(input: KrachtblokAcceptInput): (fresh: StrengthSettings | undefined) => StrengthSettings {
  const after = input.strengthModel ?? {};
  const keys = changedKeys(input.previousModel, after);
  return (fresh) => {
    const next = withFields(fresh, after, keys.filter((k) => k !== 'forgePlan')) as Model;
    if (keys.includes('forgePlan')) {
      const plan = mergeForgePlan(fresh?.forgePlan, input.previousModel?.forgePlan, after.forgePlan);
      if (plan === undefined) delete next.forgePlan;
      else next.forgePlan = plan;
    }
    return next as StrengthSettings;
  };
}

// Een stap tegen de grens: 'late' als de tijd eerder om is; de stap zelf loopt dan nog.
type Step<T> = { late: false; value: T } | { late: true };
function against<T>(promise: Promise<T>, deadline: number): Promise<Step<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ late: true }), Math.max(0, deadline - Date.now()));
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve({ late: false, value });
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// Elk Akkoord dat instellingen schrijft krijgt een volgnummer. Terugzetten doet niets als er sindsdien een nieuwer
// Akkoord schreef (I-350): een losgelaten of late stap zet nooit over de keuze van een later Akkoord heen.
let settingsEpoch = 0;

export async function acceptKrachtblok(
  input: KrachtblokAcceptInput,
  deps: KrachtblokAcceptDeps,
  options: { timeoutMs?: number } = {},
): Promise<KrachtblokAcceptResult> {
  // Alleen gemaakte trainingen: een andere id schrijft en verwijdert dit nooit.
  if (input.templates.some((t) => !isGeneratedTemplateId(t.id))) return { saved: false, undone: true, note: ACCEPT_FAILED };
  const deadline = Date.now() + (options.timeoutMs ?? ACCEPT_TIMEOUT_MS);
  const change = input.change ?? legacyChange(input);
  // Wat er vers stond en wat dit Akkoord schreef; terugzetten gaat naar `fresh`, alleen voor wat nog `target` is.
  let fresh: StrengthSettings | undefined;
  let target: StrengthSettings = {};
  let keys: string[] = [];
  const written: string[] = [];
  let settingsTouched = false;
  // Trainingen en instellingen staan er, op tijd: pas dan het blok.
  let ready = false;
  // Een stap die over de grens ging en nog loopt: die wordt teruggezet zodra hij alsnog klaar is.
  let late: { kind: 'template'; id: string; pending: Promise<unknown> } | { kind: 'settings'; pending: Promise<unknown> } | undefined;

  let myEpoch = -1;
  const restoreSettings = async (): Promise<void> => {
    if (settingsEpoch !== myEpoch) return;
    const now = await deps.readStrengthModel();
    // Alleen wat nog is zoals dit Akkoord het schreef; een tussentijdse wijziging blijft staan.
    const ours = keys.filter((k) => same((now as Model | undefined)?.[k], (target as Model)[k]));
    if (ours.length === 0) return;
    if (settingsEpoch !== myEpoch) return;
    await deps.writeStrengthModel(withFields(now, fresh, ours));
  };

  try {
    for (const t of input.templates) {
      const pending = deps.putTemplate(t);
      const step = await against(pending, deadline);
      if (step.late) {
        late = { kind: 'template', id: t.id, pending };
        break;
      }
      written.push(t.id);
    }
    // Lezen en schrijven staan allebei onder dezelfde grens (Lookout fase 5): een lees die hangt, laat Akkoord niet
    // eindeloos op Bezig staan. Na een te late lees is er niets geschreven.
    if (!late) {
      const read = await against(deps.readStrengthModel(), deadline);
      if (!read.late) {
        fresh = read.value;
        target = change(fresh);
        keys = changedKeys(fresh, target);
        settingsTouched = true;
        myEpoch = ++settingsEpoch;
        const pending = deps.writeStrengthModel(withFields(fresh, target, keys));
        const step = await against(pending, deadline);
        if (step.late) late = { kind: 'settings', pending };
        else ready = true;
      }
    }
  } catch {
    // Valt door naar terugzetten: er wijst nog niets naar de trainingen.
  }

  if (ready && Date.now() <= deadline) {
    let refused = false;
    try {
      const step = await against(deps.activate(input.strategy), deadline);
      if (!step.late && step.value) return { saved: true };
      refused = !step.late;
    } catch {
      // Gegooid: misschien al deels geschreven.
    }
    // Gooide of hing het blok, dan kan de planning al geschreven zijn: niets verwijderen, niets terugzetten.
    if (!refused) return { saved: false, undone: false, note: ACCEPT_FAILED_HALF };
  }

  let undone = true;
  if (settingsTouched && late?.kind !== 'settings') {
    try {
      await restoreSettings();
    } catch {
      undone = false;
    }
  }
  for (const id of [...written].reverse()) {
    try {
      await deps.deleteTemplate(id);
    } catch {
      undone = false;
    }
  }
  // Te laat toch klaar: dan alsnog terug. Er wijst niets naar, want het blok is niet geschreven.
  if (late?.kind === 'template') {
    const id = late.id;
    late.pending.then(() => deps.deleteTemplate(id)).catch(() => undefined);
  } else if (late?.kind === 'settings') {
    late.pending.then(restoreSettings, restoreSettings).catch(() => undefined);
  }
  if (late) return { saved: false, undone: false, note: undone ? ACCEPT_FAILED_PENDING : ACCEPT_FAILED_HALF };
  return { saved: false, undone, note: undone ? ACCEPT_FAILED : ACCEPT_FAILED_HALF };
}

// De enige plek die een training verwijdert: alleen een gemaakte training (`tpl_kb_`), en alleen bij het terugzetten
// van een Akkoord dat mislukte. Een andere id gooit.
export async function deleteGeneratedTemplate(id: string): Promise<void> {
  if (!isGeneratedTemplateId(id)) throw new Error(`Alleen een gemaakte training mag weg: ${id}`);
  await SessionTemplatesRepo.delete(id);
}

// De schrijfacties van de app: trainingen in de opslag, je doel via updateSettings, het blok via
// activateStrengthProgram.
export function krachtblokStorageDeps(app: {
  updateSettings: (patch: Partial<AppSettings>) => Promise<unknown>;
  activate: (strategy: StrengthProgramStrategy) => Promise<boolean>;
}): KrachtblokAcceptDeps {
  return {
    putTemplate: (t) => SessionTemplatesRepo.put(t),
    deleteTemplate: deleteGeneratedTemplate,
    readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
    writeStrengthModel: (model) => app.updateSettings({ strengthModel: model }),
    activate: app.activate,
  };
}
