// The next block after the review: which emphasis you can choose, which one the app advises, and the block that comes
// from it. The same emphasis keeps your trainings. Another one makes new trainings by the rules of the wizard, because
// a mark in the settings alone changes little. Trainings you did not let the app make always stay.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { FOCUS_ORDER, type FocusGroupId } from '../forge/program/focusAdvice';
import { focusGroupsOf, type BlockReview, type ReviewState } from '../forge/program/blockReview';
import { draftPreview, draftStrategy, draftTemplates, groupSetsPerWeek, resolveLayout, type DraftContext, type DraftPreview, type StrengthBlockDraft } from '../forge/program/strengthBlockDraft';
import { initialConcept } from '../forge/program/strengthBlockWizard/wizardConcept';
import { fittedConcept, type HasRoom } from '../forge/program/strengthBlockWizard/blockRoom';
import { MAX_DAYS } from '../forge/program/strengthBlockWizard/wizardTrainings';
import { draftFocusPlan, levelOptions } from '../forge/program/strengthBlockWizard/wizardFocus';
import type { FocusLevels } from '../forge/program/strengthSettings/focusLevels';
import type { ForgePlanEntry } from '../forge/program/strengthSettings/forgePlan';
import { resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';
import { blockReviewText } from '../../text/blockReview';
import { newBlockStart } from '../forge/program/strengthProgram';
import { blockEndNext } from './blockEnd';

/** `same` is the emphasis of now when that is no single group: two groups, or muscles of your own. */
export type NextFocus = FocusGroupId | 'none' | 'same';

// Below this share of the trainings the block says little about the emphasis itself.
const ENOUGH_DONE = 0.75;

export function focusNow(entry: ForgePlanEntry | undefined): NextFocus {
  if (!entry?.focus || (entry.focus.muscles.length === 0 && focusGroupsOf(entry.focus).length === 0)) return 'none';
  const [only, ...more] = focusGroupsOf(entry.focus);
  return only && only !== 'romp' && more.length === 0 ? only : 'same';
}

/**
 * The old block as a draft: the same days, minutes, weeks and goal. With `hasRoom` never more days than the plan has
 * room for. Your own trainings always stay.
 */
export function nextDraft(args: { old: StrengthProgramStrategy; templates: readonly SessionTemplate[]; model: StrengthSettings | undefined; ctx: DraftContext; hasRoom?: HasRoom }): StrengthBlockDraft {
  const { old, templates, model, ctx, hasRoom } = args;
  const { draft } = initialConcept({ strategy: old, over: false, aim: resolveStrengthSettings(model).strengthAim, templates, model, ctx, ...(hasRoom ? { hasRoom } : {}) });
  if (!old.generated) return { ...draft, layout: 'keep' };
  return hasRoom ? fittedConcept({ draft, notes: [] }, hasRoom, ctx).draft : draft;
}

// Only the groups on Meer change; what you keep on Onderhouden stays.
function withFocus(draft: StrengthBlockDraft, choice: NextFocus): StrengthBlockDraft {
  if (choice === 'same') return draft;
  const rest = Object.fromEntries(Object.entries(draft.levels).filter(([, level]) => level !== 'meer')) as FocusLevels;
  return { ...draft, levels: choice === 'none' ? rest : { ...rest, [choice]: 'meer' } };
}

export interface NextFocusOption { choice: NextFocus; refused?: string }

// The trainings the block really used, as they are stored.
const trainingsOf = (old: StrengthProgramStrategy, templates: readonly SessionTemplate[]) =>
  old.sessionTemplateIds.slice(0, old.sessionsPerWeek).flatMap((id) => { const t = templates.find((x) => x.id === id); return t?.exercises ? [t.exercises] : []; });

/**
 * The choices in their fixed order. One that the rules refuse is there with its reason, unless you have it now. New
 * trainings that would not give the group more sets than it has now are refused too: more sets is what you ask for.
 */
export function nextFocusOptions(args: { now: NextFocus; old: StrengthProgramStrategy; templates: readonly SessionTemplate[]; draft: StrengthBlockDraft; ctx: DraftContext }): NextFocusOption[] {
  const { now, old, templates, draft, ctx } = args;
  const trainings = trainingsOf(old, templates);
  const noGain = (group: FocusGroupId) => draft.layout !== 'keep'
    && groupSetsPerWeek(draftPreview(withFocus(draft, group), ctx).week.days.map((d) => d.slots), group) <= groupSetsPerWeek(trainings, group);
  const bare = withFocus(draft, 'none');
  const groups = FOCUS_ORDER.map((group): NextFocusOption => {
    const more = levelOptions(bare, ctx, group).find((o) => o.value === 'meer');
    if (group === now) return { choice: group };
    if (more?.disabled) return { choice: group, refused: more.reason ?? '' };
    return { choice: group, ...(noGain(group) ? { refused: blockReviewText.next.noGain } : {}) };
  });
  return [...(now === 'same' ? [{ choice: 'same' as const }] : []), ...groups, { choice: 'none' }];
}

export interface FocusAdvice {
  choice: NextFocus;
  /** `again`: too little done to judge it. `behind`: it did not go up and got fewer sets than your goal asks. */
  why: 'again' | 'behind' | 'none';
  state?: ReviewState;
}

/**
 * Only a label beside a group, never a choice made for you. A group that did not go up while it got fewer sets than your
 * goal asks; the smallest share first. One that had its sets and stayed level gets no advice: more is no answer there.
 */
export function nextFocusAdvice(args: { review: BlockReview; now: NextFocus; options: readonly NextFocusOption[]; draft: StrengthBlockDraft; ctx: DraftContext }): FocusAdvice {
  const { review, now, options, draft, ctx } = args;
  if (review.trainings.planned > 0 && review.trainings.done < ENOUGH_DONE * review.trainings.planned) return now === 'none' ? { choice: 'none', why: 'none' } : { choice: now, why: 'again' };
  const free = new Set(options.filter((o) => o.refused === undefined).map((o) => o.choice));
  const asked = draftFocusPlan(withFocus(draft, 'none'), ctx).groups;
  const share = (g: FocusGroupId): number => (review.hardSets[g] ?? 0) / Math.max(1, asked[g] ?? 1);
  const all = [...review.others, ...(review.focus && review.focus.groups.length === 1 ? [review.focus] : [])];
  const behind = all
    .flatMap((g) => ((g.state === 'same' || g.state === 'down') && g.group !== 'romp' && free.has(g.group) && share(g.group) < 1 ? [{ group: g.group, state: g.state }] : []))
    .sort((a, b) => share(a.group) - share(b.group) || FOCUS_ORDER.indexOf(a.group) - FOCUS_ORDER.indexOf(b.group))[0];
  return behind ? { choice: behind.group, why: 'behind', state: behind.state } : { choice: 'none', why: 'none' };
}

export interface NextBlock {
  /** `same`: nothing changes in the trainings or the emphasis. `mark`: your own trainings with another emphasis. `made`: new trainings. */
  kind: 'same' | 'mark' | 'made';
  strategy: StrengthProgramStrategy;
  /** Only the new ones. */
  templates: SessionTemplate[];
  draft: StrengthBlockDraft;
  preview?: DraftPreview;
  /** Days per week and minutes, only when the rules could not keep those of the old block. */
  rhythm?: { days: number; minutes: number; wasDays: number; wasMinutes: number };
  /** Fewer trainings than the old block, because the plan has no day for more. */
  noRoom?: true;
}

export function nextBlock(args: { choice: NextFocus; now: NextFocus; old: StrengthProgramStrategy; draft: StrengthBlockDraft; ctx: DraftContext; templates: readonly SessionTemplate[]; id: string; today: string; at: string; planned: readonly PlannedSession[]; held?: boolean }): NextBlock {
  const { choice, now, old, ctx, templates, id, today, at, planned } = args;
  const draft = withFocus(args.draft, choice);
  const kept = () => blockEndNext({ old, templates, id, today, now: at, planned });
  const noRoom = draft.layout !== 'keep' && draft.days < Math.min(MAX_DAYS, Math.round(old.sessionsPerWeek));
  // `held`: the plan has a day for every training of the old block, so with the same emphasis they simply go on.
  if (choice === now && (!noRoom || args.held)) return { kind: 'same', strategy: kept(), templates: [], draft };
  if (draft.layout === 'keep') return { kind: 'mark', strategy: kept(), templates: [], draft };
  const preview = draftPreview(draft, ctx);
  const made = draftTemplates({ draft, week: preview.week, blockId: id, existingIds: templates.map((t) => t.id) });
  const layout = resolveLayout(draft, ctx);
  const strategy = draftStrategy({
    draft, start: newBlockStart({ templateIds: made.map((t) => t.id), planned, today }), current: old, over: true, templateIds: made.map((t) => t.id), today, id, now: at,
    ...(layout ? { layout } : {}), weekdays: preview.week.days.map((d) => d.weekday),
  });
  // An older block can lack its minutes; the draft then took them from its trainings.
  const [wasDays, wasMinutes] = [old.sessionsPerWeek, old.minutesPerSession ?? draft.minutes];
  const changed = strategy.sessionsPerWeek !== wasDays || draft.minutes !== wasMinutes;
  return { kind: 'made', strategy, templates: made, draft, preview, ...(changed ? { rhythm: { days: strategy.sessionsPerWeek, minutes: draft.minutes, wasDays, wasMinutes } } : {}), ...(noRoom ? { noRoom: true as const } : {}) };
}
