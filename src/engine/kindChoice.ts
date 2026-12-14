// ASCEND: zelf een looptraining van soort veranderen (I-451 stap 1, Andere soort).
// Ontwerp: docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd 2026-12-14.md, deel A.
// Besluit: docs/beslissingen/2026-12-14-andere-soort.md.
//
// Wat je zelf verplaatst is van jou, en wat je zelf van soort verandert ook. Ruilen verwisselt twee dagen,
// Verplaatsen de dag, Andere soort het sjabloon op dezelfde dag. De rij krijgt jouw slot (`lock` door de
// gebruiker), zodat de ronde, het wedstrijdblok en het weekvoorschrift hem laten staan. Wat de rij had staat in
// `kindFrom`, voor Terug naar het plan.
//
// Dit is planning, geen historie: een geplande rij met jouw slot, zoals Verplaatsen. Een log wordt nooit geraakt; een
// training met een log verandert niet van soort (Dit was eigenlijk, achteraf, is een laag over het log en hoort hier niet).
//
// Puur: geen React, geen IndexedDB. Geen zware imports, zodat engine/raceBlock.ts dit kan lezen zonder kring.

import type { KindFrom, PlanLock, PlannedSession, SessionTemplate } from '../models/training';
import { getTrainingGuide } from '../data/trainingGuide';

export type KindGroup = 'rustig' | 'stevig';

// De keuzes, in deze volgorde. Rustig: Rustige duurloop, Herstelloop, Duurloop met versnellingen. Stevig: Tempoloop,
// Intervallen, Heuvelintervallen, Fartlek, Progressieve duurloop.
export const KIND_GROUPS: readonly { group: KindGroup; title: string; ids: readonly string[] }[] = [
  { group: 'rustig', title: 'Rustig', ids: ['tpl_easy_run', 'tpl_recovery_run', 'tpl_strides_run'] },
  { group: 'stevig', title: 'Stevig', ids: ['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_fartlek', 'tpl_progression_run'] },
];

const CHOICE_IDS = new Set(KIND_GROUPS.flatMap((g) => g.ids));
// Een stevige keuze van jou is de stevige training van die week (engine/raceBlock.ts zet er geen tweede naast).
export const STEADY_KIND_IDS: ReadonlySet<string> = new Set(KIND_GROUPS.find((g) => g.group === 'stevig')!.ids);
// Wat van soort mag veranderen: een van de keuzes zelf, en de zaterdag Heuvelsprints en afdalen. Nooit een testloop,
// een wedstrijd, de ijktocht, de lange training of kracht: die staan niet in deze lijst.
const SOURCE_IDS = new Set([...CHOICE_IDS, 'tpl_hills_descent']);

export function isSteadyKind(templateId: string): boolean {
  return STEADY_KIND_IDS.has(templateId);
}

// Mag deze rij nu van soort veranderen? Alleen een open looptraining: niet voorbij, geen log, niet overgeslagen,
// niet samengevoegd of bijgevuld (I-382, I-387), geen vaste afspraak en geen inhaalrij die zelf al weg is.
export function canChangeKind(
  session: PlannedSession,
  template: Pick<SessionTemplate, 'id'>,
  ctx: { logged: boolean; today: string },
): boolean {
  if (ctx.logged || session.scheduledDate < ctx.today || session.status === 'skipped') return false;
  if (session.mergedInto || session.forgeAdd || session.fixed) return false;
  return SOURCE_IDS.has(template.id) || (!!session.kindFrom && SOURCE_IDS.has(session.kindFrom.templateId));
}

export interface KindChoice {
  templateId: string;
  name: string;
  // Eén regel uitleg uit de trainingsgids (het deel na de punt in de ondertitel: "Drempeltempo").
  line?: string;
  // De soort die het plan hier had: kiezen is hetzelfde als Terug naar het plan.
  planned: boolean;
}

export interface KindChoiceGroup {
  group: KindGroup;
  title: string;
  choices: KindChoice[];
}

function guideLine(templateId: string): string | undefined {
  const subtitle = getTrainingGuide(templateId)?.subtitle;
  if (!subtitle) return undefined;
  const tail = subtitle.split('·').at(-1)?.trim();
  return tail ? `${tail.charAt(0).toUpperCase()}${tail.slice(1)}` : undefined;
}

// De keuzes voor deze rij: de sjablonen uit de twee groepen die bestaan, zonder de soort die er nu staat. Een groep
// zonder keuzes valt weg.
export function kindChoices(session: Pick<PlannedSession, 'templateId' | 'kindFrom'>, templates: readonly Pick<SessionTemplate, 'id' | 'name'>[]): KindChoiceGroup[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const planned = session.kindFrom?.templateId;
  return KIND_GROUPS.map((g) => ({
    group: g.group,
    title: g.title,
    choices: g.ids
      .filter((id) => id !== session.templateId && byId.has(id))
      .map((id) => ({ templateId: id, name: byId.get(id)!.name, line: guideLine(id), planned: id === planned })),
  })).filter((g) => g.choices.length > 0);
}

// Wat er weg moet als de soort verandert en terug bij Terug naar het plan: de vaste lengte en de merktekens die het
// wedstrijdblok of het herstel na een doel op deze soort zette. Je kiest een andere training, dus zijn eigen lengte.
type Stashed = Pick<PlannedSession, 'plannedMinutes' | 'blockQuiet' | 'afterGoal' | 'lock'>;

function stash(session: PlannedSession): Omit<KindFrom, 'templateId' | 'at'> {
  const out: Omit<KindFrom, 'templateId' | 'at'> = {};
  if (session.plannedMinutes !== undefined) out.plannedMinutes = session.plannedMinutes;
  if (session.blockQuiet) out.blockQuiet = true;
  if (session.afterGoal) out.afterGoal = session.afterGoal;
  if (session.lock) out.lock = session.lock;
  return out;
}

function without(session: PlannedSession): PlannedSession {
  const { plannedMinutes: _m, blockQuiet: _q, afterGoal: _a, lock: _l, kindFrom: _k, ...rest } = session;
  void _m; void _q; void _a; void _l; void _k;
  return rest;
}

// De rij na Andere soort: het nieuwe sjabloon, jouw slot en wat hij eerst had in `kindFrom`. Al eerder veranderd, dan
// blijft het eerste `kindFrom` staan (terug is altijd terug naar het plan). Kies je de soort van het plan, dan is het
// Terug naar het plan.
export function kindRow(session: PlannedSession, toTemplateId: string, lock: PlanLock): PlannedSession {
  if (session.kindFrom && toTemplateId === session.kindFrom.templateId) return backToPlanRow(session);
  if (toTemplateId === session.templateId) return session;
  const kindFrom: KindFrom = session.kindFrom ?? { templateId: session.templateId, at: lock.at, ...stash(session) };
  const keepLock = session.lock?.wasYours ? { ...lock, wasYours: true as const } : lock;
  return { ...without(session), templateId: toTemplateId, lock: keepLock, kindFrom };
}

// Terug naar het plan: het sjabloon en wat de rij had, ook het slot van ervoor (of geen). Zonder `kindFrom` verandert
// er niets.
export function backToPlanRow(session: PlannedSession): PlannedSession {
  const from = session.kindFrom;
  if (!from) return session;
  const back: Stashed = {};
  if (from.plannedMinutes !== undefined) back.plannedMinutes = from.plannedMinutes;
  if (from.blockQuiet) back.blockQuiet = true;
  if (from.afterGoal) back.afterGoal = from.afterGoal;
  if (from.lock) back.lock = from.lock;
  return { ...without(session), templateId: from.templateId, ...back };
}

// Een `kindFrom` die gelezen mag worden: een sjabloon en een tijdstip als tekst, de rest optioneel en van de goede
// vorm. Een met de hand bewerkt bestand kan iets anders bevatten; dat valt weg bij importeren
// (storage/migrationsPlanning.ts#migratePlannedKindFrom) en wordt hier als geen keuze gelezen.
export function validKindFrom(v: unknown): v is KindFrom {
  if (!v || typeof v !== 'object') return false;
  const k = v as Record<string, unknown>;
  if (typeof k.templateId !== 'string' || !k.templateId || typeof k.at !== 'string') return false;
  if (k.plannedMinutes !== undefined && (typeof k.plannedMinutes !== 'number' || !Number.isFinite(k.plannedMinutes) || k.plannedMinutes <= 0)) return false;
  if (k.blockQuiet !== undefined && k.blockQuiet !== true) return false;
  if (k.afterGoal !== undefined) {
    const a = k.afterGoal as Record<string, unknown> | null;
    if (!a || typeof a !== 'object' || typeof a.templateId !== 'string' || typeof a.date !== 'string') return false;
  }
  if (k.lock !== undefined) {
    const l = k.lock as Record<string, unknown> | null;
    if (!l || typeof l !== 'object' || (l.by !== 'user' && l.by !== 'proposal') || typeof l.at !== 'string') return false;
  }
  return true;
}

// De stille tekst op de tweede regel in Week: "was tempoloop". Alleen met een geldige `kindFrom` en een bekend sjabloon.
export function kindFromNote(session: Pick<PlannedSession, 'kindFrom'>, nameOf: (id: string) => string | undefined): string | undefined {
  if (!validKindFrom(session.kindFrom)) return undefined;
  const name = nameOf(session.kindFrom.templateId);
  return name ? `was ${name.toLowerCase()}` : undefined;
}
