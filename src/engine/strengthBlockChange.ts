// ASCEND: het gevolg van een wijziging in het Krachtblok, in gewone woorden (docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md,
// paragraaf 3.3). Het blad toont dit en niets van de motorzin of de redenen in het voorstel van
// engine/strengthScheduling.ts: wat verandert, waar, de eerste week als voorbeeld en of het ergens niet past.
// Puur: leest het voorstel en de planning, schrijft niets en plant niets.

import type { PlanChangeItem } from '../models/planChange';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { addDays, formatDateNL, mondayOfWeek, weekdayShortNL } from '../utils/dates';
import { applyPlanChangeItems } from './proposalEngine';

const MAX_FIRST_WEEK_LINES = 3;
export const NO_CHANGE_LINE = 'Je planning klopt hier al mee.';

// De zin "In N weken is er geen dag voor nog een krachttraining ..." uit het gevolg van een voorstel
// (engine/strengthScheduling.ts voegt hem toe, ook als er wel wijzigingen zijn). Leest alleen, plant niets.
export function noDayLine(consequences: string | undefined): string | undefined {
  return consequences?.match(/In \d+ weke?n? is er geen dag voor nog een krachttraining[^.]*\.[^.]*\./)?.[0];
}

type Named = Pick<SessionTemplate, 'id' | 'name'>;

export const dayNL = (iso: string | undefined) => (iso ? `${weekdayShortNL(iso).toLowerCase()} ${formatDateNL(iso)}` : '');
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`);

// De week (maandag) waar een wijziging in valt.
function weekOf(c: PlanChangeItem): string | undefined {
  const date = c.fromDate ?? c.toDate ?? c.newSessionDraft?.scheduledDate;
  return date ? mondayOfWeek(date) : undefined;
}

// Eén regel per wijziging, met de naam van de training in plaats van de reden van de motor.
export function changeLines(changes: readonly PlanChangeItem[], sessions: readonly PlannedSession[], templates: readonly Named[]): string[] {
  const name = (templateId: string | undefined) => templates.find((t) => t.id === templateId)?.name ?? 'Training';
  const nameOfSession = (id: string | undefined) => name(sessions.find((s) => s.id === id)?.templateId);
  return changes.flatMap((c) => {
    if (c.action === 'remove') return [`Weg: ${dayNL(c.fromDate)}, ${nameOfSession(c.plannedSessionId)}`];
    if (c.action === 'move') return [`${dayNL(c.fromDate)} naar ${dayNL(c.toDate)}: ${nameOfSession(c.plannedSessionId)}`];
    if (c.action === 'add') return [`Erbij: ${dayNL(c.newSessionDraft?.scheduledDate)}, ${name(c.newSessionDraft?.templateId)}`];
    return [];
  });
}

export interface BlockEffect {
  // "Vanaf ma 14 december: Benen B erbij, Bovenlichaam B weg." Ontbreekt zonder wijziging in de trainingen.
  headline?: string;
  // "31 weken veranderen. Deze en volgende week blijven staan." of "Je planning klopt hier al mee."
  where: string;
  // De eerste week die verandert, hoogstens drie regels.
  firstWeek: string[];
  // Amber: in hoeveel weken niet alles past.
  warning?: string;
  weeksChanged: number;
  weeksNotFitting: number;
}

export function blockEffect(args: {
  changes: readonly PlanChangeItem[];
  sessions: readonly PlannedSession[];
  templates: readonly Named[];
  pickedIds: readonly string[];
  addedIds: readonly string[];
  removedIds: readonly string[];
  asOf: string;
}): BlockEffect {
  const { changes, sessions, templates, pickedIds, addedIds, removedIds, asOf } = args;
  const forecastStart = addDays(mondayOfWeek(asOf), 14);
  const names = (ids: readonly string[]) => ids.map((id) => templates.find((t) => t.id === id)?.name).filter((n): n is string => Boolean(n));

  const parts = [
    addedIds.length > 0 ? `${list(names(addedIds))} erbij` : '',
    removedIds.length > 0 ? `${list(names(removedIds))} weg` : '',
  ].filter(Boolean);
  const headline = parts.length > 0 ? `Vanaf ${dayNL(forecastStart)}: ${parts.join(', ')}.` : undefined;

  const weeks = new Set(changes.map(weekOf).filter((w): w is string => Boolean(w)));
  const weeksChanged = weeks.size;
  const where = weeksChanged === 0
    ? NO_CHANGE_LINE
    : `${weeksChanged} ${weeksChanged === 1 ? 'week verandert' : 'weken veranderen'}. Deze en volgende week blijven staan.`;
  const first = [...weeks].sort()[0];
  const firstWeek = first
    ? changeLines(changes.filter((c) => weekOf(c) === first), sessions, templates).slice(0, MAX_FIRST_WEEK_LINES)
    : [];

  // Pas de wijzigingen toe op een kopie en tel de weken vanaf de voorspelling waar minder krachttrainingen uit de keuze staan.
  let weeksNotFitting = 0;
  if (pickedIds.length > 0) {
    const after = applyPlanChangeItems([...changes], [...sessions]).sessions;
    const picked = new Set(pickedIds);
    const perWeek = new Map<string, number>();
    for (const s of after) {
      if (s.weekStartDate < forecastStart) continue;
      perWeek.set(s.weekStartDate, (perWeek.get(s.weekStartDate) ?? 0) + (s.status !== 'skipped' && picked.has(s.templateId) ? 1 : 0));
    }
    weeksNotFitting = [...perWeek.values()].filter((n) => n < pickedIds.length).length;
  }
  const warning = weeksNotFitting > 0
    ? `In ${weeksNotFitting} ${weeksNotFitting === 1 ? 'week' : 'weken'} past niet alles. ${weeksNotFitting === 1 ? 'Die week krijgt' : 'Die weken krijgen'} minder krachttrainingen.`
    : undefined;

  return { ...(headline ? { headline } : {}), where, firstWeek, ...(warning ? { warning } : {}), weeksChanged, weeksNotFitting };
}
