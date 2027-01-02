// The read model of the Krachtblok, from the active strategy, the focus in forgePlan, Slim or Vast and the goal. The
// row on Ascend and the sheet Krachtblok take the same fact line from it, so they never differ. A backup without
// those fields gives the advice.

import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { addDays, daysBetween } from '../../../utils/dates';
import { FOCUS_LABEL, FOCUS_ORDER, focusBlock, groupOfFocus, type FocusGroupId } from './focusAdvice';
import { isGymStrengthTemplate } from '../../planning/templateRoles';
import { capForTemplate, resolveTimeCap } from '../session/forgeTimeCap';
import { activeStrengthStrategy, blockWeeks } from './strengthProgram';
import { FOCUS_LEVEL_GROUPS, type FocusLevelGroup } from './strengthSettings/focusLevels';
import { FORGE_MODE_ADVICE, STRENGTH_AIM_ADVICE, type ForgeMode, type StrengthAim } from './strengthSettings/strengthChoices';
import { normalizeStrengthSettings } from './strengthSettings/strengthSettings';

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** "21 november", with the year only when it differs from that of `today`. */
export function dayMonth(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

interface StrengthBlockFocus {
  group?: FocusGroupId;
  /** The word on the screen: "rug", "rug en armen", or "eigen spieren" for a choice that is no group. */
  label: string;
  week: number;
  weeks: number;
  /** The first day after the focus. */
  endsOn: string;
}

export interface StrengthBlockView {
  hasBlock: boolean;
  strategyId?: string;
  perWeek: number;
  /** In the order of the block; a training that no longer exists falls away. */
  trainings: { id: string; name: string }[];
  aim: StrengthAim;
  mode: ForgeMode;
  focus?: StrengthBlockFocus;
  /**
   * The emphasis in words, "Meer: rug en armen. Onderhouden: borst." Only with levels and while the emphasis runs;
   * Normaal is not named.
   */
  emphasisLine?: string;
  /** The week of the block (1 is the first) and its length; `weeks` is absent for an open block. */
  week?: number;
  weeks?: number;
  /** The last day of the block, when there is one. */
  endDate?: string;
  /** On the end date itself the block still runs. */
  overSince?: string;
  /** "3 keer per week, focus rug, blok tot 29 januari 2027"; absent without a block. */
  factLine?: string;
  /** That strength goes on after the end; only when the plan holds it. */
  goesOnLine?: string;
  /** Whether at least one strength training of the block has a time cap. Without one, Slim or Vast does nothing. */
  capActive: boolean;
  /** What Slim or Vast does now, as one line below the choice. */
  modeLine: string;
}

/** The line below Slim or Vast is honest about whether the switch does anything. */
export const MODE_NO_CAP_LINE = 'Je hebt geen tijdsgrens. Forge kort nu niets in.';
export const MODE_FIXED_LINE = 'De zwaarste oefeningen houden al hun sets, de andere leveren in.';
export const MODE_SLIM_LINE = 'Eerst gaan sets weg bij spieren die deze week al genoeg kregen.';

const EMPHASIS_WORD: Record<FocusLevelGroup, string> = { rug: 'rug', borst: 'borst', schouders: 'schouders', armen: 'armen', benen: 'benen', bil: 'bil', kuit: 'kuit', romp: 'romp' };

function listOf(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} en ${words[words.length - 1]}`;
}

// The emphasis is stored on the day of Akkoord; its weeks count from the start of the block.
const focusFrom = (from: string, blockStart: string, today: string): string => (blockStart > from && blockStart <= today ? blockStart : from);

/** The day a block ends; an older block has only its number of weeks. */
export function blockEndDate(strategy: StrengthProgramStrategy): string | undefined {
  const weeks = blockWeeks(strategy);
  return strategy.plannedEndDate ?? (weeks ? addDays(strategy.startDate, weeks * 7) : undefined);
}

/**
 * What stands in the weeks after the block: its own trainings (`same`), or after a block with new trainings the ones
 * from before it (`other`). They stay on purpose: the end is the moment to choose, and without them the weeks up to a
 * goal would hold no strength until you did. The week of the end still belongs to the block (strengthScheduling.ts).
 */
export function strengthAfterEnd(
  strategy: StrengthProgramStrategy, planned: readonly PlannedSession[], templates: readonly (Pick<SessionTemplate, 'id'> & Partial<SessionTemplate>)[], today: string,
): 'same' | 'other' | undefined {
  const end = blockEndDate(strategy);
  if (!end) return undefined;
  const gym = new Set(templates.filter((t) => t.type && isGymStrengthTemplate(t as SessionTemplate)).map((t) => t.id));
  const after = planned.filter((s) => s.weekStartDate >= end && s.scheduledDate > today && s.status !== 'skipped');
  if (after.some((s) => strategy.sessionTemplateIds.includes(s.templateId))) return 'same';
  return after.some((s) => gym.has(s.templateId)) ? 'other' : undefined;
}

export function strengthBlockView(args: {
  strategies: readonly StrengthProgramStrategy[];
  /** With `type` and the rest of the template it can also tell whether there is a time cap. */
  templates: readonly (Pick<SessionTemplate, 'id' | 'name'> & Partial<SessionTemplate>)[];
  /** The raw time caps from the settings. */
  caps?: { forgeCapStrength?: unknown; forgeCapLegs?: unknown };
  /** The raw setting, possibly from an old backup. */
  strengthModel: unknown;
  today: string;
  /** The plan, for `goesOnLine`. */
  planned?: readonly PlannedSession[];
}): StrengthBlockView {
  const stored = normalizeStrengthSettings(args.strengthModel) ?? {};
  const aim = stored.strengthAim ?? STRENGTH_AIM_ADVICE;
  const mode = stored.forgeMode ?? FORGE_MODE_ADVICE;
  const strategy = activeStrengthStrategy([...args.strategies]);
  const capSetting = resolveTimeCap(args.caps);
  const capActiveFor = (ids: readonly string[] | undefined) => args.templates.some((t) => (!ids || ids.includes(t.id)) && t.type === 'strength' && capForTemplate(t as SessionTemplate, capSetting, undefined, args.today) > 0);
  const modeLineFor = (capActive: boolean) => (!capActive ? MODE_NO_CAP_LINE : mode === 'slim' ? MODE_SLIM_LINE : MODE_FIXED_LINE);
  if (!strategy) {
    const capActive = capActiveFor(undefined);
    return { hasBlock: false, perWeek: 0, trainings: [], aim, mode, capActive, modeLine: modeLineFor(capActive) };
  }

  const names = new Map(args.templates.map((t) => [t.id, t.name]));
  const trainings = (strategy.sessionTemplateIds ?? []).flatMap((id) => (names.has(id) ? [{ id, name: names.get(id) as string }] : []));
  const perWeek = Number.isFinite(strategy.sessionsPerWeek) && strategy.sessionsPerWeek > 0 ? Math.round(strategy.sessionsPerWeek) : 0;

  const weeks = blockWeeks(strategy);
  const endDate = blockEndDate(strategy);
  const overSince = endDate && args.today > endDate ? endDate : undefined;
  const elapsed = Math.max(0, Math.floor(daysBetween(strategy.startDate, args.today) / 7)) + 1;
  const waits = strategy.startDate > args.today;
  const week = overSince ? undefined : weeks ? Math.min(elapsed, weeks) : elapsed;

  const storedFocus = stored.forgePlan?.[strategy.id]?.focus;
  const block = focusBlock({ focus: storedFocus ? { muscles: storedFocus.muscles, from: focusFrom(storedFocus.from, strategy.startDate, args.today) } : undefined, date: args.today });
  let focus: StrengthBlockFocus | undefined;
  let emphasisLine: string | undefined;
  if ((block.state === 'loopt' || block.state === 'bijna_klaar') && storedFocus && block.endsOn) {
    // With levels: the groups on Meer, in the fixed order. Without: the old focus of one group.
    const more = storedFocus.levels ? FOCUS_ORDER.filter((g) => storedFocus.levels?.[g] === 'meer') : [];
    const group = more.length === 1 ? more[0] : more.length === 0 ? groupOfFocus(storedFocus.muscles) : undefined;
    const label = more.length > 0 ? listOf(more.map((g) => FOCUS_LABEL[g].toLowerCase())) : group ? FOCUS_LABEL[group].toLowerCase() : 'eigen spieren';
    focus = { ...(group ? { group } : {}), label, week: block.week, weeks: block.weeks, endsOn: block.endsOn };
  }
  if ((block.state === 'loopt' || block.state === 'bijna_klaar') && storedFocus?.levels) {
    const levels = storedFocus.levels;
    const named = (level: string) => FOCUS_LEVEL_GROUPS.filter((g) => levels[g] === level).map((g) => EMPHASIS_WORD[g]);
    const more = named('meer');
    const keep = named('onderhouden');
    const text = [more.length > 0 ? `Meer: ${listOf(more)}.` : '', keep.length > 0 ? `Onderhouden: ${listOf(keep)}.` : ''].filter(Boolean).join(' ');
    emphasisLine = text || undefined;
  }

  const parts: string[] = [];
  if (perWeek > 0) parts.push(`${perWeek} keer per week`);
  if (focus) parts.push(`focus ${focus.label}`);
  if (overSince) parts.push(`blok voorbij sinds ${dayMonth(overSince, args.today)}`);
  else if (endDate) parts.push(waits ? `blok van ${dayMonth(strategy.startDate, args.today)} tot ${dayMonth(endDate, args.today)}` : `blok tot ${dayMonth(endDate, args.today)}`);
  const capActive = capActiveFor(trainings.map((t) => t.id));
  const after = strengthAfterEnd(strategy, args.planned ?? [], args.templates, args.today);

  return {
    hasBlock: true,
    strategyId: strategy.id,
    perWeek,
    trainings,
    aim,
    mode,
    ...(focus ? { focus } : {}),
    ...(emphasisLine ? { emphasisLine } : {}),
    ...(week ? { week } : {}),
    ...(weeks ? { weeks } : {}),
    ...(endDate ? { endDate } : {}),
    ...(overSince ? { overSince } : {}),
    ...(parts.length > 0 ? { factLine: parts.join(', ') } : {}),
    ...(after ? { goesOnLine: strengthBlockText.goesOn[overSince ? 'over' : after] } : {}),
    capActive,
    modeLine: modeLineFor(capActive),
  };
}

/** A new block runs 8 weeks: the advice, and the length of the focus as well. */
export const BLOCK_WEEKS = 8;
