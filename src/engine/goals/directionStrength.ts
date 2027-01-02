// Another direction also changes how often you do strength in a week. This calculates the new week shape; it always
// goes into a proposal with Akkoord that names what is added and what goes. The other trainings keep their day, and a
// week without strength, which is your own choice, stays without.

import { DIRECTIONS, type DirectionId } from '../../data/directions';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { activeIllness } from '../body/illness';
import { dayRules } from '../week/dayRules';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { lockLevel, validateWeeks } from '../week/weekValidator';
import { WEEK_SHAPE_STRENGTH, WEEK_SHAPE_TEMPLATE_IDS, parseWeekShape, type WeekShape } from '../history/sports';
import { WEEKDAY_NAMES } from '../planning/firstPlan';
import { shapeSpacingConflicts } from '../week/weekShape';

// The order in which strength stays or is added. Full body only stays: a direction adds the ordinary trainings. Lower B
// comes last, so that a week with four strength trainings loses that one first.
const STRENGTH_PRIORITY: readonly string[] = ['tpl_full_body', 'tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];
// A direction sets at most three. Only the start wizard sets four (engine/week/weekShape.ts).
const DIRECTION_MAX_STRENGTH = 3;
const RECOVERY = 'tpl_herstel';
const FULL_BODY = 'tpl_full_body';

export function strengthTargetFor(id: DirectionId, budget: { strength?: number }): number {
  return Math.max(1, Math.min(DIRECTION_MAX_STRENGTH, budget.strength ?? DIRECTIONS[id].strength.value));
}

export interface StrengthReshape {
  shape: WeekShape;
  from: number;
  to: number;
  added: string[];
  removed: string[];
  /** How often the direction asks for strength. It can be more than fits on your days. */
  target: number;
  /**
   * For the strength block that the planning reads: only the number per week, and which templates come first. The
   * templates and the split of the block stay as you chose them.
   */
  strategy: { sessionsPerWeek: number; keepFirst: string[] };
  /** Plain sentences for the proposal. */
  lines: string[];
}

const byPriority = (ids: readonly string[]): string[] => [...ids].sort((a, b) => STRENGTH_PRIORITY.indexOf(a) - STRENGTH_PRIORITY.indexOf(b));

export function reshapeStrength(input: {
  templates: readonly SessionTemplate[];
  /** AppSettings.weekShape as stored. Without it the normal pattern of the program is the week. */
  weekShape?: unknown;
  target: number;
  restDay?: number;
}): StrengthReshape | undefined {
  const parsed = parseWeekShape(input.weekShape);
  const days: Record<string, number> = parsed
    ? { ...parsed.days }
    : Object.fromEntries(input.templates.filter((t) => t.defaultDayOfWeek && WEEK_SHAPE_TEMPLATE_IDS.includes(t.id)).map((t) => [t.id, t.defaultDayOfWeek as number]));
  const allowed = parsed?.allowed;
  const present = byPriority(Object.keys(days).filter((id) => WEEK_SHAPE_STRENGTH.includes(id)));
  const from = present.length;
  // A week without strength is your own choice and stays that way.
  if (from === 0 || from === input.target) return undefined;

  const names = new Map(input.templates.map((t) => [t.id, t.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const added: string[] = [];
  const removed: string[] = [];
  const addedOn: Record<string, number> = {};

  if (from > input.target) {
    for (const id of [...present].reverse().slice(0, from - input.target)) {
      removed.push(id);
      delete days[id];
    }
  } else {
    const trainingDays = () => Object.entries(days).filter(([id]) => id !== RECOVERY).map(([, d]) => d);
    for (const id of STRENGTH_PRIORITY.filter((s) => s !== FULL_BODY && !(s in days))) {
      if (present.length + added.length >= input.target) break;
      const used = new Set(trainingDays());
      const restDays = new Set<number>([days[RECOVERY], input.restDay].filter((d): d is number => typeof d === 'number'));
      const free = (allowed ?? [1, 2, 3, 4, 5, 6, 7]).filter((d) => !used.has(d) && !restDays.has(d));
      // One weekday stays free for rest.
      const byTemplate = new Map(input.templates.map((t) => [t.id, t]));
      const legHeavy = (tid: string) => { const t = byTemplate.get(tid); return !!t && isLegHeavyTemplate(t); };
      const heavyDays = new Set(Object.entries(days).filter(([tid]) => legHeavy(tid)).map(([, d]) => d));
      // Two leg-heavy days never lie next to each other, also not over the weekend (Sunday and Monday).
      const nextToHeavy = (d: number) => heavyDays.has(d === 1 ? 7 : d - 1) || heavyDays.has(d === 7 ? 1 : d + 1);
      const candidates = free
        .filter((d) => [1, 2, 3, 4, 5].some((w) => w !== d && !used.has(w)))
        .filter((d) => !(legHeavy(id) && nextToHeavy(d)));
      if (candidates.length === 0) break;
      const home = input.templates.find((t) => t.id === id)?.defaultDayOfWeek ?? 3;
      const scored = candidates
        .map((d) => ({ d, conflicts: shapeSpacingConflicts([...input.templates], { ...days, [id]: d }) }))
        .sort((a, b) => a.conflicts - b.conflicts || Math.abs(a.d - home) - Math.abs(b.d - home) || a.d - b.d);
      days[id] = scored[0].d;
      addedOn[id] = scored[0].d;
      added.push(id);
    }
    if (added.length === 0) return undefined;
  }

  const kept = byPriority(Object.keys(days).filter((id) => WEEK_SHAPE_STRENGTH.includes(id)));
  const to = kept.length;
  const lines = [`Kracht gaat van ${from} naar ${to} keer per week.`];
  if (removed.length > 0) lines.push(`Vervalt: ${removed.map(nameOf).join(', ')}.`);
  if (added.length > 0) lines.push(`Erbij: ${added.map((id) => `${nameOf(id)} op ${WEEKDAY_NAMES[addedOn[id] - 1]}`).join(', ')}.`);
  if (added.length > 0 && to < input.target) lines.push('Meer past er niet op de dagen waarop je kunt trainen.');

  return {
    shape: { days, ...(allowed ? { allowed } : {}), ...(parsed?.thirdRunFor ? { thirdRunFor: parsed.thirdRunFor } : {}) },
    from,
    to,
    added,
    removed,
    target: input.target,
    strategy: { sessionsPerWeek: to, keepFirst: kept },
    lines,
  };
}

// The rows of the existing plan that go along. Strength that goes: only from tomorrow, only what the system planned
// and what is not done, never the training that is open in Forge. Strength that is added: only from tomorrow and only
// when weekValidator finds nothing against it, with your leave and illness included. A week without room stays as it
// is and counts in `noRoomWeeks`.
export interface StrengthPlanContext {
  templates: readonly SessionTemplate[];
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  program: Program | null | undefined;
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined;
  pairing: TrainingStrategyProfile['sameDayPairingPreference'];
  today: string;
  restDay?: number;
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  /** The planned session that is open in Forge now: it stays. */
  openPlannedId?: string;
  /** Why, for a change that is not about a direction. */
  reason?: string;
}

export interface StrengthPlanItems {
  items: PlanChangeItem[];
  addedWeeks: number;
  /** Weeks without any room, and weeks where only a part fitted. */
  noRoomWeeks: number;
  partialWeeks: number;
}

export function strengthPlanItems(reshape: Pick<StrengthReshape, 'shape' | 'added' | 'removed' | 'to'>, ctx: StrengthPlanContext): StrengthPlanItems {
  const reason = ctx.reason ?? `Je richting vraagt ${reshape.to} keer kracht per week.`;
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const removing = new Set(reshape.removed);
  const items: PlanChangeItem[] = ctx.plannedSessions
    .filter((s) => s.status !== 'skipped' && s.scheduledDate > ctx.today && s.id !== ctx.openPlannedId && removing.has(s.templateId) && lockLevel(s, logged, ctx.today) === 3)
    .map((s) => ({ plannedSessionId: s.id, action: 'remove' as const, reason, generatedBy: ['engine/directionStrength.ts'] }));

  let addedWeeks = 0;
  let noRoomWeeks = 0;
  let partialWeeks = 0;
  if (reshape.added.length > 0) {
    // The choice of day goes through dayRules, the one rule for leave, the light days around a trek and illness.
    const rules = dayRules({ today: ctx.today, leave: ctx.leave, illness: ctx.illnessEpisodes });
    const templates = [...ctx.templates];
    const byId = new Map(templates.map((t) => [t.id, t]));
    const weekStarts = [...new Set(ctx.plannedSessions.filter((s) => s.scheduledDate > ctx.today).map((s) => s.weekStartDate))].sort();
    for (const weekStart of weekStarts) {
      const week = [...ctx.plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped')];
      let placedHere = false;
      let failedHere = false;
      for (const id of reshape.added) {
        if (week.some((s) => s.templateId === id)) continue;
        const dow = reshape.shape.days[id];
        if (!dow) continue;
        const date = addDays(mondayOfWeek(weekStart), dow - 1);
        if (date <= ctx.today) continue;
        const draft: PlannedSession = { id: `draft:${weekStart}:${id}`, templateId: id, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order: 99 };
        const nextToHeavy = isLegHeavyTemplate(byId.get(id)!) && [-1, 1].some((o) => ctx.plannedSessions.some((x) => x.status !== 'skipped' && x.scheduledDate === addDays(date, o) && !!byId.get(x.templateId) && isLegHeavyTemplate(byId.get(x.templateId)!)) || ctx.logs.some((l) => l.completedDate === addDays(date, o) && !!byId.get(l.templateId) && isLegHeavyTemplate(byId.get(l.templateId)!)));
        const blocked = nextToHeavy || !!rules.leaveDay(date) || rules.holds(date, 'light') || rules.ill(date) || (!!activeIllness(ctx.illnessEpisodes) && date <= addDays(ctx.today, 7));
        const findings = blocked ? [] : validateWeeks({
          sessions: [...ctx.plannedSessions.filter((s) => s.status !== 'skipped'), ...week.filter((s) => s.id.startsWith('draft:')), draft],
          logs: [...ctx.logs] as SessionLog[], templates, today: ctx.today, restDay: ctx.restDay, program: ctx.program,
          dailyTimeBudget: ctx.dailyTimeBudget, sameDayPairingPreference: ctx.pairing, leave: ctx.leave, until: addDays(weekStart, 13),
        }, new Set([weekStart])).filter((f) => f.sessionIds.includes(draft.id) || f.subjectId === draft.id);
        if (blocked || findings.length > 0) { failedHere = true; continue; }
        week.push(draft);
        placedHere = true;
        items.push({
          action: 'add', newSessionDraft: { templateId: id, scheduledDate: date, weekStartDate: weekStart }, reason, generatedBy: ['engine/directionStrength.ts'],
        });
      }
      if (placedHere) addedWeeks++;
      if (failedHere) { if (placedHere) partialWeeks++; else noRoomWeeks++; }
    }
  }
  return { items, addedWeeks, noRoomWeeks, partialWeeks };
}

/** The lines of the proposal, honest about what fitted and what did not. */
export function strengthNotes(reshape: StrengthReshape, outcome: Pick<StrengthPlanItems, 'addedWeeks' | 'noRoomWeeks' | 'partialWeeks'>, blockFollows: boolean): string[] {
  const lines: string[] = [];
  if (reshape.added.length > 0 && outcome.addedWeeks === 0 && (outcome.noRoomWeeks > 0 || outcome.partialWeeks > 0)) {
    lines.push(`Je richting vraagt ${reshape.target} keer kracht; op je dagen past er nu geen extra keer bij.`);
  } else {
    lines.push(...reshape.lines);
    if (outcome.noRoomWeeks > 0) lines.push(`In ${outcome.noRoomWeeks} ${outcome.noRoomWeeks === 1 ? 'week' : 'weken'} paste het niet, daar blijft het bij ${reshape.from} keer.`);
  }
  if (outcome.partialWeeks > 0) lines.push(`In ${outcome.partialWeeks} ${outcome.partialWeeks === 1 ? 'week' : 'weken'} paste maar een deel van de extra kracht, daar komt er minder bij.`);
  if (blockFollows) lines.push(`Je krachtblok gaat mee naar ${reshape.to} keer per week.`);
  return lines;
}
