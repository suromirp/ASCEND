// Your level per part: the sentences and rows of the screens. The calculation is in strengthLevel.ts. With one level,
// also when `levelMode` is absent or unknown, nothing about parts is shown.

import type { StrengthLevel } from '../../../data/goalGrowth';
import { PART_LABEL, STRENGTH_PARTS, type StrengthPart } from '../../../data/strengthMilestones';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { WeightEntry } from '../../../models/metrics';
import type { SessionLog } from '../../../models/training';
import { STRENGTH_EXPERIENCE_CHOICES } from '../../planning/firstPlan';
import type { Figure } from '../../settings/figureSettings';
import { upcomingLines } from './milestonesSheet';
import { strengthBlockText } from '../../../text/strengthBlock';
import { levelLabel, levelNow, resolveLevelMode, type LevelNow } from './strengthLevel';
import { clearedLine, milestoneDate, parseMilestoneId, partOfRow, strengthTrainings } from './strengthMilestones';
import { cleanLevelHistory, type LevelMode } from './strengthSettings/levelHistory';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

export const LEVEL_MODE_LABEL = 'Hoe de app je niveau bijhoudt';
export const LEVEL_MODE_ADVICE: LevelMode = 'een';
export const LEVEL_MODE_OPTIONS: { value: LevelMode; label: string }[] = [
  { value: 'een', label: 'Eén niveau' },
  { value: 'onderdeel', label: 'Per onderdeel' },
];
export const LEVEL_MODE_LINE = 'Kies per onderdeel als je benen veel sterker of zwakker zijn dan je bovenlichaam.';
/** The one line why the trunk has no level. Only with a level per part. */
export const TRUNK_LINE = 'Je romp heeft geen eigen niveau. Daar verandert het niets.';
export const PART_EMPTY_LINE = 'Je deed hier nog geen trainingen voor, dus je begint voorzichtig als beginner.';
export const PART_NO_MILESTONE_LINE = 'Nog geen mijlpaal gehaald.';
export const PART_FAILED = 'Je niveau kon niet geladen worden.';

export const levelModeLabel = (mode: LevelMode): string => (mode === 'onderdeel' ? 'Per onderdeel' : 'Eén niveau');

/** Turning a level per part on or off writes only `levelMode`: no entry in the list, and the entries stay. */
export const withLevelMode = (model: StrengthSettings | undefined, mode: LevelMode): StrengthSettings => ({ ...model, levelMode: mode });

const lowerLabel = (part: StrengthPart): string => PART_LABEL[part].toLowerCase();

// "Dat koos je zelf op 5 december." or "Sinds 3 december, na je mijlpaal op de bankdruk." Without the word of the
// level, which is on the right in the row.
function partReasonLine(now: LevelNow, part: StrengthPart, today: string): string {
  const entry = now.entry;
  if (entry) {
    const date = milestoneDate(entry.from, today);
    if (entry.source === 'zelf') return `Dat koos je zelf op ${date}.`;
    if (entry.source === 'profiel') return `Dat zei je bij de start, op ${date}.`;
    const p = entry.reason ? parseMilestoneId(entry.reason.split('|')[0]) : undefined;
    return `Sinds ${date}${p?.kind === 'lift' && p.lift ? `, na je mijlpaal op ${p.lift.inSentence}` : ''}.`;
  }
  if (now.level === 'beginner') return strengthBlockText.starter.unknown;
  const n = now.assumed?.yearCount ?? 0;
  return `Dat neemt de app aan uit ${n} ${n === 1 ? 'training' : 'trainingen'} met ${lowerLabel(part)} in het afgelopen jaar.`;
}

export interface PartRow {
  part: StrengthPart;
  label: string;
  level: StrengthLevel;
  /** The level as a word, for the right side of the row. */
  levelText: string;
  /** What it rests on. */
  reason: string;
  /** For screen readers: "Bovenlichaam, gevorderd, sinds 3 december". */
  aria: string;
}

export function partRows(args: { settings: Pick<StrengthSettings, 'levelHistory'> | undefined; logs: readonly SessionLog[]; today: string }): PartRow[] {
  const { settings, logs, today } = args;
  const model = { levelHistory: cleanLevelHistory(settings?.levelHistory) };
  return STRENGTH_PARTS.map((part) => {
    const now = levelNow(model, logs, today, part);
    const reason = partReasonLine(now, part, today);
    const levelText = levelLabel(now.level);
    return { part, label: PART_LABEL[part], level: now.level, levelText, reason, aria: `${PART_LABEL[part]}, ${levelText.toLowerCase()}, ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` };
  });
}

// "bovenlichaam gevorderd, benen en bil beginner"
const levelPartsText = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string =>
  rows.map((r) => `${lowerLabel(r.part)} ${r.level}`).join(', ');

/** The line on step 1 with a level per part. With one level it is `levelStepLine`. */
export const levelPartsStepLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Je niveau: ${levelPartsText(rows)}. Klopt dit?`;
/** On step 4: the same facts, without the question. The sets below already count with the level. */
export const levelPartsFactLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Je niveau: ${levelPartsText(rows)}.`;
/** On step 5, behind the goal. */
export const levelPartsSummaryLine = (rows: readonly Pick<PartRow, 'part' | 'level'>[]): string => `Niveau: ${levelPartsText(rows)}.`;

/** The rows with a level per part, otherwise nothing. */
export function partRowsIfOn(args: { settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined; logs: readonly SessionLog[]; today: string }): PartRow[] | undefined {
  return resolveLevelMode(args.settings?.levelMode) === 'onderdeel' ? partRows(args) : undefined;
}

interface PartSheetRow {
  level: StrengthLevel;
  label: string;
  note: string;
  selected: boolean;
}

export interface PartSheetView {
  part: StrengthPart;
  eyebrow: string;
  title: string;
  level: StrengthLevel;
  /** The number the level rests on, from the same function as the engine (strengthTrainings with the part). */
  trainingCount: number;
  /**
   * Short lines with a number: trainings, last reached, next step. A part without trainings has only the empty line.
   */
  facts: string[];
  empty: boolean;
  rows: PartSheetRow[];
  when: string;
}

export const PART_SHEET_WHEN = 'Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.';

export function partSheetView(args: {
  part: StrengthPart;
  settings: Pick<StrengthSettings, 'levelHistory'> | undefined;
  logs: readonly SessionLog[];
  /** The milestones you reached; absent while loading, and then only the number and the choice show. */
  rows: readonly StrengthMilestoneRow[] | undefined;
  weights: readonly WeightEntry[];
  figure: Figure | undefined;
  today: string;
}): PartSheetView {
  const { part, settings, logs, rows, weights, figure, today } = args;
  const model = { levelHistory: cleanLevelHistory(settings?.levelHistory) };
  const now = levelNow(model, logs, today, part);
  const trainings = strengthTrainings(logs, today, part);
  const count = trainings.length;
  const facts: string[] = [];
  if (count === 0) facts.push(PART_EMPTY_LINE);
  else facts.push(`${count} ${count === 1 ? 'training' : 'trainingen'} met ${lowerLabel(part)}, de eerste op ${milestoneDate(trainings[0].completedDate, today)}.`);
  if (rows && count > 0) {
    const mine = rows.filter((r) => partOfRow(r) === part).sort((a, b) => b.clearedDate.localeCompare(a.clearedDate) || b.id.localeCompare(a.id));
    facts.push(mine.length === 0 ? PART_NO_MILESTONE_LINE : `Laatst gehaald. ${clearedLine(mine[0], today)}`);
    const next = upcomingLines({ rows, logs, weights, figure, today }).find((u) => u.part === part);
    if (next) facts.push(`Volgende stap. ${next.text}`);
  }
  return {
    part,
    eyebrow: 'Je niveau',
    title: PART_LABEL[part],
    level: now.level,
    trainingCount: count,
    facts,
    empty: count === 0,
    rows: STRENGTH_EXPERIENCE_CHOICES.map((c) => ({ level: c.level, label: levelLabel(c.level), note: c.note, selected: c.level === now.level })),
    when: PART_SHEET_WHEN,
  };
}
