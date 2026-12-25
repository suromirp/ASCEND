// Which days of a rebuilt pattern still need a training. A row that stays in the plan (logged, or yours) takes the
// place in the week it came from, so the pattern never asks again for a training that is already there. Pure.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { ForgePlanEntry } from '../../engine/forge/program/strengthSettings/forgePlan';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { idHasRole, isGymStrengthTemplate } from '../../engine/planning/templateRoles';
import { activeStrengthStrategy } from '../../engine/forge/program/strengthProgram';
import { patternSlotOf } from '../../engine/planning/programLayout';
import { WEEK_SHAPE_STRENGTH } from '../../engine/history/sports';
import { daysBetween, mondayOfWeek } from '../../utils/dates';

// A leg day that is a walk so close to a race or trek is still that leg day, and comes back when the goal moves.
const kindOf = (row: PlannedSession): string => row.raceEase?.templateId ?? row.templateId;

interface Claim {
  id: string;
  templateId: string;
  // The day the plan first gave this training.
  from: string;
  // The week it stands in now, when it may also take a place there.
  standsIn?: string;
  letGo: boolean;
}

function claimOf(row: PlannedSession): Claim {
  const from = row.catchUp?.fromDate ?? row.movedFromDate ?? row.leave?.from ?? row.scheduledDate;
  return {
    id: row.id,
    // A changed kind keeps the place of the training it was.
    templateId: row.kindFrom?.templateId ?? row.afterGoal?.templateId ?? kindOf(row),
    from,
    letGo: row.status === 'skipped' && WEEK_SHAPE_STRENGTH.includes(row.templateId),
    // A training of an earlier week that you caught up comes on top of the week it was done in, and one that you moved
    // and then skipped loads no legs there.
    ...(row.catchUp || row.status === 'skipped' ? {} : { standsIn: mondayOfWeek(row.scheduledDate) }),
  };
}

// An extra training and a fixed appointment never came from the pattern.
const fromPattern = (row: PlannedSession) => !row.fixed && row.amount?.change !== 'extra';

// The trainings of every default block that a version of the app ever stored. A new default is added here and the old
// ones stay: a stored block is held against the default of its own time.
const DEFAULT_BLOCKS: readonly (readonly string[])[] = [['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']];
const isDefaultBlock = (ids: ReadonlySet<string>) => DEFAULT_BLOCKS.some((d) => d.length === ids.size && d.every((id) => ids.has(id)));

export interface AcceptedBlock {
  isRow: (row: PlannedSession) => boolean;
  /** How many trainings a week the block asks for without naming them: another direction raises only the number. */
  unnamed: number;
}

/**
 * The strength block that runs now, when you accepted it. The block that the app made up from the default week was
 * never accepted, so its rows are the pattern itself.
 *
 * `shaped`: a week shape is stored. The first plan and another direction leave no mark on the block, but they store
 * the week shape in the same Akkoord, and the pattern then already gives that number. A new way to accept a number
 * has to store one of the two, or a rebuild brings the default number back.
 */
export function acceptedBlock(strategies: StrengthProgramStrategy[], plans: Record<string, ForgePlanEntry> | undefined, shaped: boolean): AcceptedBlock | undefined {
  const block = activeStrengthStrategy(strategies);
  if (!block) return undefined;
  const plan = plans?.[block.id];
  const ids = new Set((block.sessionTemplateIds ?? []).slice(0, block.sessionsPerWeek));
  // An older block or one made by hand has no moment of Akkoord, but it does have a length, or trainings that differ
  // from the default block, which has neither.
  const marked = block.generated || block.plannedEndDate || block.plannedBlockWeeks || plan?.acceptedAt || plan?.ramp;
  if (!marked && (shaped || isDefaultBlock(ids))) return undefined;
  return {
    isRow: (row) => ids.has(kindOf(row)) && (!block.plannedEndDate || mondayOfWeek(row.scheduledDate) < block.plannedEndDate),
    unnamed: Math.max(0, Math.round(block.sessionsPerWeek) - ids.size) || 0,
  };
}

/** What a rebuild that you did not ask for has to respect; a reset passes nothing. */
export interface AgreedPlan {
  block?: AcceptedBlock;
  /** The rows that go, and those that you moved to an earlier day and missed there. */
  gone: PlannedSession[];
}

/**
 * The slots that no staying row takes. `slots` are whole weeks, also the days before the rebuild starts: a training
 * that stands twice in a week keeps its second day when only the first was done. Each row takes at most one slot: its
 * own day first, then the nearest day of its own week. A heavy leg day that you moved to another week may take the leg
 * day of that week, because two are too much. A race keeps its day for itself, and a week that keeps rows of your
 * strength block gets no strength of the pattern, except for the trainings the block asks for without naming them.
 * With `agreed` no planned week gets more strength than it had: another direction can ask for more than fits, and the
 * proposal then said that the week stays at the old number. `templates` are the stored ones: the trainings of a block
 * are not in the default program.
 */
export function openSlots(slots: PlannedSession[], staying: PlannedSession[], templates: SessionTemplate[], agreed?: AgreedPlan): PlannedSession[] {
  const block = agreed?.block;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const byWeek = new Map<string, PlannedSession[]>();
  for (const slot of slots) byWeek.set(slot.weekStartDate, [...(byWeek.get(slot.weekStartDate) ?? []), slot]);
  const taken = new Set<string>();

  // The same training first. Only one that the week does not have takes the place of its variant, and a strength
  // training of your own block that of a pattern strength training, legs for legs. A training of the pattern that is
  // skipped, by you or because the number went down, takes no other one with it.
  const candidates = (claim: Claim, week: string): PlannedSession[] => {
    const all = byWeek.get(week) ?? [];
    const free = (match: (slot: PlannedSession) => boolean) => all.filter((slot) => !taken.has(slot.id) && match(slot));
    if (all.some((slot) => slot.templateId === claim.templateId)) return free((slot) => slot.templateId === claim.templateId);
    const variant = free((slot) => patternSlotOf(slot.templateId) === patternSlotOf(claim.templateId));
    const own = byId.get(claim.templateId);
    if (variant.length > 0 || !own || !isGymStrengthTemplate(own) || claim.letGo) return variant;
    const strengthLike = (match: (t: SessionTemplate) => boolean) =>
      free((slot) => { const t = byId.get(slot.templateId); return !!t && isGymStrengthTemplate(t) && match(t); });
    const alike = strengthLike((t) => isLegHeavyTemplate(t) === isLegHeavyTemplate(own));
    return alike.length > 0 ? alike : strengthLike(() => true);
  };
  const nearest = (claim: Claim, week: string) => candidates(claim, week)
    .sort((a, b) => Math.abs(daysBetween(claim.from, a.scheduledDate)) - Math.abs(daysBetween(claim.from, b.scheduledDate)) || a.scheduledDate.localeCompare(b.scheduledDate))[0];

  const isLegDay = (templateId: string) => { const t = byId.get(templateId); return !!t && isGymStrengthTemplate(t) && isLegHeavyTemplate(t); };

  // Round by round over all rows, so that no row takes the place that belongs more to another one.
  const rounds: ((claim: Claim) => PlannedSession | undefined)[] = [
    (claim) => candidates(claim, mondayOfWeek(claim.from)).find((slot) => slot.scheduledDate === claim.from),
    (claim) => nearest(claim, mondayOfWeek(claim.from)),
    (claim) => (claim.standsIn && isLegDay(claim.templateId) ? nearest(claim, claim.standsIn) : undefined),
  ];
  let waiting = staying.filter(fromPattern).map(claimOf).sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id));
  for (const take of rounds) {
    waiting = waiting.filter((claim) => {
      const slot = take(claim);
      if (slot) taken.add(slot.id);
      return !slot;
    });
  }
  const planned = staying.filter((row) => row.status !== 'skipped');
  const raceDays = new Set(planned.filter((row) => idHasRole(row.templateId, 'race', byId)).map((row) => row.scheduledDate));
  const homeWeek = (row: PlannedSession) => mondayOfWeek(claimOf(row).from);
  const isStrength = (templateId: string) => { const t = byId.get(templateId); return !!t && isGymStrengthTemplate(t); };
  // Every week the block filled, also when you skipped its trainings or moved them to another week.
  const blockWeeks = new Set(staying.filter((row) => !row.catchUp && block?.isRow(row)).map(homeWeek));
  const open = slots.filter((slot) => !taken.has(slot.id) && !raceDays.has(slot.scheduledDate));
  if (!agreed) return open;
  // Per week the strength that goes, which is also the most that comes back. A week without strength of its own has no
  // entry and follows the pattern. What "Minder" left out counts, because the planning run leaves it out again, and what
  // "Meer" added does not, because the run adds it again.
  const went = new Map<string, string[]>();
  for (const row of staying) if (fromPattern(row) && !row.catchUp && isStrength(kindOf(row))) went.set(homeWeek(row), []);
  for (const row of agreed.gone) {
    if (!fromPattern(row) || row.catchUp || !isStrength(kindOf(row)) || block?.isRow(row)) continue;
    const ids = went.get(homeWeek(row)) ?? [];
    if (row.status !== 'skipped' || row.amount?.change === 'left_out') ids.push(patternSlotOf(kindOf(row)));
    went.set(homeWeek(row), ids);
  }
  const strength = open.filter((slot) => isStrength(slot.templateId) && went.has(slot.weekStartDate));
  const back = new Set<string>();
  for (const [week, ids] of went) {
    const inBlock = blockWeeks.has(week);
    const fits = strength.filter((slot) => slot.weekStartDate === week && !(inBlock && block?.isRow(slot)));
    // The trainings the week had come first, so that an extra one of the pattern never pushes them out.
    const had = (slot: PlannedSession) => ids.includes(patternSlotOf(slot.templateId));
    const most = inBlock ? Math.min(ids.length, block?.unnamed ?? 0) : ids.length;
    for (const slot of [...fits.filter(had), ...fits.filter((slot) => !had(slot))].slice(0, most)) back.add(slot.id);
  }
  return open.filter((slot) => !strength.includes(slot) || back.has(slot.id));
}
