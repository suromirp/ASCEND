import type { StrengthProgramStrategy } from '../../../../models/strengthProgram';
import type { SessionTemplate } from '../../../../models/training';
import { asBlockLayout } from '../blockLayout';
import { groupOfFocus } from '../focusAdvice';
import { blockMinutes } from '../../session/forgeSlim';
import { ADVICE_WEEKS, DRAFT_MINUTES, NO_LENGTH, keepAvailable, resolveLayout, otherWeek, type DraftContext, type DraftLayout, type StrengthBlockDraft } from '../strengthBlockDraft';
import { blockWeeks } from '../strengthProgram';
import { cleanFocusLevels, type FocusLevel, type FocusLevels } from '../strengthSettings/focusLevels';
import { readStrengthAim, type StrengthAim } from '../strengthSettings/strengthChoices';
import type { StrengthSettings } from '../strengthSettings/strengthSettingsShape';
import { layoutsFor } from '../weekFromRules';
import type { HasRoom } from './blockRoom';
import { MIN_DAYS, MAX_DAYS, automaticLayout } from './wizardTrainings';

/**
 * What you filled in. Nothing of it is in the database until Akkoord; it is in the memory of the page and in
 * sessionStorage (utils/strengthBlockConcept.ts).
 */
export interface WizardConcept {
  draft: StrengthBlockDraft;
  /** With a running block: adjust it (which keeps the end date) or start a new one. Without a choice: adjust. */
  blockChoice?: 'adjust' | 'new';
  /** Lines the page shows because a choice changed by itself ("Bij 4 keer past Heel lichaam niet."). */
  notes: string[];
  /** Your own trainings did not fit the number; back at a number where they fit, they are chosen again. */
  keepLost?: true;
  /**
   * Only in the starting state: the page adjusted something of the block of now (another number than now, or
   * Automatisch no longer chooses its layout). Then Akkoord changes something, also without a choice.
   */
  adjusted?: true;
}

/** On the sheet and below the row on Forge, as long as there is a draft of this block. */
export const BUSY_LINE = 'Je was bezig met je Krachtblok.';
const ADVICE_DAYS = 3;
const ADVICE_MINUTES = 60;

const clampDays = (n: number): number => Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(n)));
const nearest = <T extends number>(options: readonly T[], value: number, fallback: T): T =>
  Number.isFinite(value) && value > 0 ? options.reduce((best, o) => (Math.abs(o - value) < Math.abs(best - value) ? o : best), options[0]) : fallback;

// A running block can have another length than the wizard offers, such as 12 weeks; it keeps that until you choose.
// The ceiling only stops a broken concept.
const MAX_BLOCK_WEEKS = 520;
const isBlockLength = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= NO_LENGTH && n <= MAX_BLOCK_WEEKS;

/**
 * Without a block: the advice. With a running block: what it is now, so Akkoord stays off until something changes. An
 * old block with only a focus on one group shows that group on Meer. Akkoord stores the resolved layout, so a stored
 * layout that Automatisch would choose now shows as Automatisch: the block opens the way it was made.
 */
export function initialConcept(args: {
  strategy: StrengthProgramStrategy | undefined;
  over: boolean;
  aim: StrengthAim;
  templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[];
  model: StrengthSettings | undefined;
  ctx?: DraftContext;
  /** Without it every number fits. */
  hasRoom?: HasRoom;
}): WizardConcept {
  const { strategy, over, aim, templates, model } = args;
  const ctx = args.ctx ?? {};
  const running = strategy && !over ? strategy : undefined;
  const notes: string[] = [];
  const existingIds = templates.map((t) => t.id);
  const have = running ? Math.round(running.sessionsPerWeek) : 0;
  const minutes = nearest(DRAFT_MINUTES, blockMinutes(running) ?? averageMinutes(running, templates) ?? ADVICE_MINUTES, ADVICE_MINUTES);
  const own = running ? blockWeeks(running) ?? NO_LENGTH : undefined;
  const weeks = isBlockLength(own) ? own : ADVICE_WEEKS;

  const kept = running ? model?.forgePlan?.[running.id]?.focus : undefined;
  let levels: FocusLevels = cleanFocusLevels(kept?.levels) ?? {};
  if (running && kept && !kept.levels) {
    const old = groupOfFocus(kept.muscles);
    if (old) levels = { [old]: 'meer' };
  }
  // Forge counts the chest on Normaal here until this goal has an Akkoord, so the start says the same.
  if (aim === 'lopen_bergen' && kept?.aim !== 'lopen_bergen' && levels.borst === 'meer') {
    const { borst: _chest, ...rest } = levels;
    void _chest;
    levels = rest;
  }

  // Once a week stays once a week when a second training has no day; else two is the proposal.
  const onceFits = have === 1 && args.hasRoom?.({ aim, days: MIN_DAYS, layout: 'auto', minutes, weeks, levels }) === false;
  const days = running && have > 0 ? (onceFits ? 1 : clampDays(have)) : ADVICE_DAYS;
  if (running && have > 0 && have < days) notes.push(`Je traint nu ${have} keer. Twee is het minimum voor een blok dat werkt.`);
  if (running && have > MAX_DAYS) notes.push(`Je traint nu ${have} keer. Vijf is het meeste voor een blok.`);

  let layout: DraftLayout = 'auto';
  if (running) {
    const own = (running.sessionTemplateIds ?? []).filter((id) => existingIds.includes(id));
    if (running.generated) {
      const stored = asBlockLayout(running.splitType);
      const auto = automaticLayout({ aim, days, layout: 'auto', minutes, weeks, levels }, ctx);
      if (!stored || stored === 'auto' || stored === auto) layout = 'auto';
      else if (layoutsFor(days).includes(stored)) layout = stored;
      else if (stored === 'upper_heavy' && days === 4) {
        // Automatisch no longer chooses the day without legs (other levels or running days): upper and lower, with a
        // visible line.
        layout = 'upper_lower';
        notes.push(UPPER_HEAVY_GONE_LINE);
      }
    } else if (own.length > 0 && keepAvailable(running, existingIds, days).ok) layout = 'keep';
  }
  const adjusted = (running && have > 0 && have !== days) || notes.includes(UPPER_HEAVY_GONE_LINE);
  return { draft: { aim, days, layout, minutes, weeks, levels }, notes, ...(adjusted ? { adjusted: true as const } : {}) };
}

/**
 * The lines of the starting state about the number or the layout. They stay as long as both are still those of the
 * starting state, because until then Akkoord would change that.
 */
export function startNotes(initial: WizardConcept, next: StrengthBlockDraft): string[] {
  if (!initial.adjusted) return [];
  if (next.days !== initial.draft.days || next.layout !== initial.draft.layout) return [];
  return layoutNotes(initial.notes);
}

export const UPPER_HEAVY_GONE_LINE ='Bij 4 keer staat nu Upper/lower klaar. De dag zonder benen van je blok kiest Automatisch nu niet.';

function averageMinutes(strategy: StrengthProgramStrategy | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[]): number | undefined {
  if (!strategy) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t.durationVariants.full]));
  const values = (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))).map((id) => byId.get(id)).filter((m): m is number => typeof m === 'number' && m > 0);
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}

export const sortedLevels = (levels: FocusLevels): [string, FocusLevel][] =>
  Object.entries(cleanFocusLevels(levels) ?? {}).filter((e): e is [string, FocusLevel] => e[1] !== 'normaal').sort(([x], [y]) => x.localeCompare(y));

// The lines of the draft: what belongs to the number of trainings and what belongs to the levels.
const isLayoutNote = (n: string): boolean => n.startsWith('Bij ') || n.startsWith('Je traint nu');
export const layoutNotes = (notes: readonly string[]): string[] => notes.filter(isLayoutNote);
export const levelNotes = (notes: readonly string[]): string[] => notes.filter((n) => !isLayoutNote(n));

// Automatisch counts as the layout it resolves to now (`resolveLayout`), because a block never stores Automatisch: a
// draft with Automatisch equals a block with that layout.
const layoutKey = (d: StrengthBlockDraft, ctx: DraftContext): DraftLayout => (d.layout === 'auto' ? resolveLayout(d, ctx) ?? 'auto' : d.layout);

export const sameDraft = (a: StrengthBlockDraft, b: StrengthBlockDraft, ctx: DraftContext = {}): boolean =>
  a.aim === b.aim && a.days === b.days && a.minutes === b.minutes && a.weeks === b.weeks
  && JSON.stringify(sortedLevels(a.levels)) === JSON.stringify(sortedLevels(b.levels))
  && (a.layout === b.layout || layoutKey(a, ctx) === layoutKey(b, ctx));

/**
 * Also true when the starting state adjusted something: a block of 1 or 6 times opens on 2 or 5, and Akkoord stores
 * that number.
 */
export function conceptDiffers(args: { concept: WizardConcept; initial: WizardConcept; ctx?: DraftContext }): boolean {
  const { concept, initial, ctx } = args;
  return !sameDraft(concept.draft, initial.draft, ctx) || concept.blockChoice === 'new' || initial.adjusted === true;
}

/**
 * Without a running block it is always a new block; with one, Akkoord is on only when the draft changes something.
 * Choosing to adjust the block without adjusting anything changes nothing, unless the same choices give another week
 * by now: what the overview shows and what Akkoord does are one.
 */
export const acceptOn = (args: { concept: WizardConcept | undefined; initial: WizardConcept; ctx?: DraftContext; running: boolean }): boolean =>
  Boolean(args.concept) && (!args.running || conceptDiffers({ concept: args.concept as WizardConcept, initial: args.initial, ...(args.ctx ? { ctx: args.ctx } : {}) })
    || otherWeek((args.concept as WizardConcept).draft, args.ctx ?? {}));

/** The draft in memory, with the block it belongs to (`conceptBase`). */
export interface HeldConcept { concept: WizardConcept; base: string }

/**
 * What happens to the draft in sessionStorage. Only a draft of the block of now is kept: after Akkoord there is
 * another block, or another layout, and an earlier draft does not belong to it.
 */
export function conceptStore(held: HeldConcept | undefined, base: string, differs: boolean): 'save' | 'clear' | 'none' {
  if (!held || held.base !== base) return 'none';
  return differs ? 'save' : 'clear';
}

/** Only a known shape counts; everything else is no draft. */
export function parseConcept(raw: string | null | undefined): WizardConcept | undefined {
  if (!raw) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  const d = v.draft as Record<string, unknown> | undefined;
  if (!d || typeof d !== 'object') return undefined;
  const aim = readStrengthAim(d.aim);
  if (!aim) return undefined;
  if (typeof d.days !== 'number' || d.days < 1 || d.days > MAX_DAYS || !Number.isInteger(d.days)) return undefined;
  if (!(DRAFT_MINUTES as readonly unknown[]).includes(d.minutes) || !isBlockLength(d.weeks)) return undefined;
  const layout = d.layout === 'keep' ? 'keep' : asBlockLayout(d.layout);
  if (!layout) return undefined;
  const levels = cleanFocusLevels(d.levels) ?? {};
  const notes = Array.isArray(v.notes) ? v.notes.filter((n): n is string => typeof n === 'string').slice(0, 6) : [];
  const blockChoice = v.blockChoice === 'adjust' || v.blockChoice === 'new' ? v.blockChoice : undefined;
  return { draft: { aim, days: d.days, layout, minutes: d.minutes as number, weeks: d.weeks, levels }, notes, ...(blockChoice ? { blockChoice } : {}), ...(v.keepLost === true ? { keepLost: true as const } : {}) };
}
