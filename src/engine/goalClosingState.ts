// ASCEND: of een doel op afsluiten wacht (ontwerp docs/ontwerp/Doel afsluiten 2026-12-03.md, 4.1), los van de rest
// van engine/goalClosing.ts zodat de doelenlijst (goalList.ts) en Racedag (raceDay.ts) het kunnen lezen zonder kring.
//
// Puur: geen React, geen IndexedDB.

import type { GoalClosing, GoalClosingNext, GoalClosingOutcome, GoalKindId, TrainingGoal } from '../models/goals';
import { addDays } from '../utils/dates';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { goalTiming } from './goalRoute';

// --- lezen ----------------------------------------------------------------------------------------

export const OUTCOMES: readonly GoalClosingOutcome[] = ['done', 'cut_short', 'not_started'];
const NEXTS: readonly GoalClosingNext[] = ['goal', 'later', 'direction', 'stop', 'onward'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// De afsluiting van een doel, of niets. De opslag houdt de ruwe waarde (storage/migrations.ts, schema 7); hier
// wordt de vorm getoetst. Een kapotte afsluiting leest als geen afsluiting, een kapot los veld valt weg.
export function readGoalClosing(raw: unknown): GoalClosing | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!OUTCOMES.includes(r.outcome as GoalClosingOutcome)) return undefined;
  if (!NEXTS.includes(r.next as GoalClosingNext)) return undefined;
  if (typeof r.closedAt !== 'string' || r.closedAt.length === 0) return undefined;
  const out: GoalClosing = { outcome: r.outcome as GoalClosingOutcome, next: r.next as GoalClosingNext, closedAt: r.closedAt };
  if (typeof r.minutes === 'number' && Number.isFinite(r.minutes) && r.minutes > 0) out.minutes = r.minutes;
  if (typeof r.logId === 'string' && r.logId.length > 0) out.logId = r.logId;
  if (typeof r.daysDone === 'number' && Number.isInteger(r.daysDone) && r.daysDone >= 0) out.daysDone = r.daysDone;
  const rec = r.recovery as Record<string, unknown> | undefined;
  if (rec && typeof rec === 'object' && [rec.from, rec.noHardUntil, rec.until].every((d) => typeof d === 'string' && ISO.test(d))) {
    out.recovery = { from: rec.from as string, noHardUntil: rec.noHardUntil as string, until: rec.until as string };
  }
  return out;
}

// --- wanneer ---------------------------------------------------------------------------------------

// De twee richtingsoorten hebben geen dag om af te sluiten: ze lopen door (ontwerp 6, Vaardigheid, Fit blijven,
// Sterker worden). Een Vaardigheid is geen TrainingGoal en komt hier nooit.
const NOT_CLOSABLE: ReadonlySet<GoalKindId> = new Set<GoalKindId>(['stronger', 'fit']);
// Een tocht: geen tijd, wel Gelopen, Ingekort of Niet gegaan. Het woord is overal "tocht".
const TREK_KINDS: ReadonlySet<GoalKindId> = new Set<GoalKindId>(['trek_hut', 'trek_tent', 'day_hike', 'mountaineering']);

export function isClosable(goal: TrainingGoal): boolean {
  const kind = goalKindOf(goal);
  return !kind || !NOT_CLOSABLE.has(kind);
}

export function isTrekClosing(goal: TrainingGoal): boolean {
  const kind = goalKindOf(goal);
  return !!kind && TREK_KINDS.has(kind);
}

// Het aantal dagen van het doel (een meerdaagse tocht), zoals goalTiming het leest.
export function eventDays(goal: TrainingGoal): number {
  const req = goal.requirements.find((r) => r.kind === 'eventDays');
  const n = req?.target?.amount;
  if (typeof n === 'number' && n >= 1) return Math.round(n);
  const fromDetails = goalDetailsOf(goal).days;
  return typeof fromDetails === 'number' && fromDetails >= 1 ? Math.round(fromDetails) : 1;
}

// De laatste dag van het doel: de racedag, of de laatste tochtdag.
export function goalEndDay(goal: TrainingGoal): string | undefined {
  if (!goal.targetDate) return undefined;
  const req = goal.requirements.find((r) => r.kind === 'eventDays');
  const days = Math.max(1, Math.round(req?.target?.amount ?? 1));
  return addDays(goal.targetDate, days - 1);
}

// Wacht dit doel op afsluiten (4.1)? Actief, de dag voorbij, nog geen afsluiting.
export function awaitsClosing(goal: TrainingGoal, today: string): boolean {
  if (goal.status !== 'active' || !isClosable(goal)) return false;
  if (readGoalClosing(goal.closing)) return false;
  return goalTiming(goal, today).state === 'past';
}

// Telt het herstel na dit doel nog mee in de planning (raceBlock.ts#afterGoalWindows)? Een actief doel altijd, een
// afgesloten doel alleen met een geldige afsluiting waarbij je echt startte (Gelopen of Ingekort). Niet gestart
// heeft geen herstel. Fase 1: de dagen blijven goalRecoveryDays, nog niet de langere periode uit fase 2.
export function recoversAfterClosing(goal: Pick<TrainingGoal, 'status' | 'closing'>): boolean {
  if (goal.status === 'active') return true;
  if (goal.status !== 'completed') return false;
  const closing = readGoalClosing(goal.closing);
  return !!closing && closing.outcome !== 'not_started';
}

// Fase 1: de planner ziet een afgesloten doel zoals het voor het afsluiten was (actief), zodat Akkoord de week en
// de kop niet verandert. Fase 2 haalt dit weg: dan is een afgesloten hoofddoel geen einddag meer (ontwerp 8).
export function asBeforeClosing<G extends Pick<TrainingGoal, 'status' | 'closing'>>(goal: G): G {
  return goal.status === 'completed' && readGoalClosing(goal.closing) ? { ...goal, status: 'active' } : goal;
}

// Het herstel na elk afgesloten doel, zoals het op de afsluiting staat (ook na een tocht, 14 of 21 dagen). Voor de
// adviezen: in die dagen geen inhaal- of testloopadvies (adviceShared.ts#recoveryWeekGuard). Alleen advies, de
// planner leest het in fase 2.
export function closingRecoveries(goals: readonly Pick<TrainingGoal, 'closing'>[]): { from: string; until: string }[] {
  const out: { from: string; until: string }[] = [];
  for (const g of goals) {
    const r = readGoalClosing(g.closing)?.recovery;
    if (r) out.push({ from: r.from, until: r.until });
  }
  return out;
}
