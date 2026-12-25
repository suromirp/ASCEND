// The sentences and rows of the sheet "Je niveau". The level itself and the rule that writes it are in
// strengthLevel.ts. The sentence with every row is your experience, in the words of the question at the start. A new
// block reads the level at Akkoord; a running block keeps the level of its start.

import type { StrengthLevel } from '../../../data/goalGrowth';
import type { SessionLog } from '../../../models/training';
import { STRENGTH_EXPERIENCE_CHOICES, type StartStrengthSteps } from '../../planning/firstPlan';
import { resolveFigure, type Figure } from '../../settings/figureSettings';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import { partRowsIfOn, type PartRow } from './levelParts';
import { levelLabel, levelNow, levelProposal, resolveLevelMode, levelReasonLine, proposalText, type LevelProposal, type ProposalText } from './strengthLevel';
import { milestoneDate } from './strengthMilestones';
import { cleanLevelHistory, type LevelEntry, type LevelMode } from './strengthSettings/levelHistory';
import { STRENGTH_AIM_ADVICE } from './strengthSettings/strengthChoices';
import { withLevelEntry } from './strengthSettings/strengthSettingsChange';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

export const LEVEL_TITLE = 'Je niveau';
export const LEVEL_LINE = 'Het niveau verandert weinig en je kunt altijd terug.';
export const LEVEL_WHEN = 'Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.';
export const LEVEL_SAVE_FAILED = 'Dat lukte niet. Je niveau is niet veranderd.';
// After the time limit it is not known yet whether it worked: the write can still finish later. So this does not
// claim that nothing changed; when the result still comes, the sentence goes or becomes LEVEL_SAVE_FAILED.
export const LEVEL_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';
/** The time limit of a choice in the sheet, in milliseconds. */
export const LEVEL_SAVE_MS = 8000;

interface LevelSheetRow {
  level: StrengthLevel;
  label: string;
  note: string;
  selected: boolean;
}

export interface LevelSheetView {
  level: StrengthLevel;
  /** Absent or unknown is read as one level. */
  mode: LevelMode;
  /** Only with a level per part; with one level this field is absent. */
  parts?: PartRow[];
  /** What the level rests on: a stored entry (the start, a proposal, your own choice) or what the app assumes. */
  reason: string;
  rows: LevelSheetRow[];
  line: string;
  when: string;
}

export function levelSheetView(args: { settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined; logs: readonly SessionLog[]; today: string }): LevelSheetView {
  const { settings, logs, today } = args;
  const now = levelNow({ levelHistory: cleanLevelHistory(settings?.levelHistory) }, logs, today);
  const parts = partRowsIfOn({ settings, logs, today });
  return {
    level: now.level,
    mode: resolveLevelMode(settings?.levelMode),
    ...(parts ? { parts } : {}),
    reason: levelReasonLine(now, (iso) => milestoneDate(iso, today)),
    rows: STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ level: c.level, label: levelLabel(c.level), note: c.note, selected: c.level === now.level })),
    line: LEVEL_LINE,
    when: LEVEL_WHEN,
  };
}

/** "Je niveau: Gevorderd." */
export const levelStepLine = (level: StrengthLevel): string => `Je niveau: ${levelLabel(level)}.`;

/**
 * Whether the first plan asks for the experience: strength is chosen, and the figure is unknown (the fallback of
 * resolveFigure).
 */
export function startStrengthSteps(strength: boolean | undefined, settings: { figure?: unknown } | undefined): StartStrengthSteps {
  return { strength: strength === true, figureFallback: resolveFigure(settings).source === 'fallback' };
}

/**
 * The answer to the experience question goes along in the strength model of the first proposal: one entry at the end,
 * never an existing one touched. Without an answer nothing.
 */
export function withStartLevel(model: StrengthSettings | undefined, entry: LevelEntry | undefined): StrengthSettings | undefined {
  return entry ? withLevelEntry(model, entry) : undefined;
}

export const PROPOSAL_ROW_TITLE = 'Je bent sterker geworden';
export const PROPOSAL_SAVE_FAILED = 'Dat lukte niet. Er is niets veranderd.';

export interface LevelProposalView {
  proposal: LevelProposal;
  text: ProposalText;
}

/** Writes and plans nothing: Akkoord and Liever niet do that in the sheet. */
export function levelProposalView(args: {
  settings: StrengthSettings | undefined;
  logs: readonly SessionLog[];
  rows: readonly StrengthMilestoneRow[];
  figure: Figure | undefined;
  today: string;
}): LevelProposalView | undefined {
  const { settings, logs, rows, figure, today } = args;
  const proposal = levelProposal({ settings, logs, rows, figure, today });
  if (!proposal) return undefined;
  return { proposal, text: proposalText(proposal, logs, settings?.strengthAim ?? STRENGTH_AIM_ADVICE, today) };
}

/** "Gehaald: Squat 100 kg voor 5, 3 december." A sentence that already ends in a full stop gets the day after it. */
export function proposalMilestoneLine(text: Pick<ProposalText, 'milestone' | 'milestoneDate'>, dateLabel: (iso: string) => string): string {
  return `${text.milestone.replace(/\.$/, '')}, ${dateLabel(text.milestoneDate)}.`;
}
