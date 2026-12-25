// The three boxes at the top of the settings: phase, goal and backup. Each one says where you change it (`target`).

import { RACE_NAMES } from '../goals/goalDraft';
import { daysBetween } from '../../utils/dates';
import { backupAge, backupAgoText, backupNeedsAttention } from './settingsAttention';
import type { SettingsPageId } from '../../data/settingsLayout';
import { DIRECTIONS } from '../../data/directions';
import { settingBudget } from '../week/weekBudget';
import { waveShapeFor, waveWeek } from '../planning/waves';
import { parseDirectionStart } from '../goals/direction';

export interface StatusFacts {
  today: string;
  // The week in the whole programme and the week in the phase, or null when the date is outside it.
  position: { weekInProgram: number; totalWeeks: number; phaseName: string; phaseWeek: number; phaseWeeks: number } | null;
  // The main goal with a date that is still to come, or null.
  goal: { name: string; date: string } | null;
  lastExportedAt: string | undefined;
  // Without a goal the first box says what you work toward: the direction. Leave out with a goal.
  direction?: DirectionStatus;
}

export interface DirectionStatus {
  label: string;
  // Where you are in the wave, or its length when no direction is chosen yet.
  detail: string;
  chosen: boolean;
}

export function directionStatus(settings: { direction?: unknown; weekBudget?: unknown; directionStart?: unknown; waves?: unknown }, today: string): DirectionStatus {
  const w = settingBudget(settings);
  const shape = waveShapeFor(w.id, settings.waves);
  const wave = shape && w.chosen ? waveWeek(parseDirectionStart(settings.directionStart), today, shape.weeks) : undefined;
  const detail = wave ? `golf, week ${wave.week} van ${wave.length}` : shape ? `golven van ${shape.weeks} weken` : 'zonder golven';
  return { label: DIRECTIONS[w.id].label, detail, chosen: w.chosen };
}

export interface StatusCell {
  key: 'fase' | 'richting' | 'doel' | 'backup';
  label: string;
  value: string;
  detail: string;
  // Only the backup box, and only when the backup is old or was never made.
  attention: boolean;
  // Dimmed: nothing is set.
  dim: boolean;
  // Where you change it: the page, the row and whether the sheet opens.
  target: { page: SettingsPageId; row: string; sheet?: boolean };
}

const capitalize = (text: string): string => (text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : text);

// The whole name without its second title ("GR5 / ALPENKLAAR" becomes "GR5"), for places that have room for it.
export function goalTitle(name: string): string {
  return name.split(/\s+[/\u2013\u2014-]\s+/)[0].trim();
}

// The names the app gives a race goal itself, in a form that still says what the goal is.
const NARROW_NAMES: Record<string, string> = {
  Hardloopwedstrijd: 'Wedstrijd', [RACE_NAMES['5k']]: '5 km', [RACE_NAMES['10k']]: '10 km',
  [RACE_NAMES.half]: 'Halve', [RACE_NAMES.marathon]: 'Marathon',
};

// Short enough for a third of the width.
export function shortGoalName(name: string): string {
  const first = goalTitle(name);
  if (NARROW_NAMES[first]) return NARROW_NAMES[first];
  // A distance keeps its unit: "10 kilometer" is never just "10".
  const distance = /^(\d+(?:[.,]\d+)?)\s*(?:km|kilometer|k)\b/i.exec(first);
  if (distance) return `${distance[1]} km`;
  if (first.length <= 10) return first;
  const words = first.split(/\s+/);
  const word = /^\d+$/.test(words[0]) ? words.slice(0, 2).join(' ') : words[0];
  return word.length <= 10 ? word : `${word.slice(0, 9)}…`;
}

export function statusCells(facts: StatusFacts): [StatusCell, StatusCell, StatusCell] {
  const { position, goal, today } = facts;
  const phase: StatusCell = !goal && facts.direction
    ? {
        key: 'richting', label: 'Richting', value: capitalize(facts.direction.label), detail: facts.direction.detail,
        attention: false, dim: !facts.direction.chosen, target: { page: 'doel', row: 'richting', sheet: true },
      }
    : position
    ? {
        key: 'fase', label: 'Fase', value: capitalize(position.phaseName), detail: `week ${position.phaseWeek} van ${position.phaseWeeks}`,
        attention: false, dim: false, target: { page: 'doel', row: 'programma', sheet: true },
      }
    : {
        key: 'fase', label: 'Fase', value: 'Geen', detail: 'buiten het programma',
        attention: false, dim: true, target: { page: 'doel', row: 'programma', sheet: true },
      };
  const left = goal ? Math.max(0, daysBetween(today, goal.date)) : 0;
  const goalCell: StatusCell = goal
    ? {
        key: 'doel', label: 'Doel', value: shortGoalName(goal.name), detail: left === 1 ? 'nog 1 dag' : `nog ${left} dagen`,
        attention: false, dim: false, target: { page: 'doel', row: 'doelen' },
      }
    : {
        key: 'doel', label: 'Doel', value: 'Geen', detail: 'kies een doel',
        attention: false, dim: true, target: { page: 'doel', row: 'doelen' },
      };
  const age = backupAge(facts.lastExportedAt, today);
  const attention = backupNeedsAttention(age);
  const backup: StatusCell = {
    key: 'backup',
    label: 'Back-up',
    value: age.days === null ? 'Nog nooit' : age.days === 0 ? 'Vandaag' : age.days === 1 ? 'Gisteren' : `${age.days} dagen`,
    detail: attention ? 'Nu maken' : 'in orde',
    attention,
    dim: false,
    target: { page: 'app', row: 'backup', sheet: true },
  };
  return [phase, goalCell, backup];
}

// The sentence below the backup box for screen readers.
export function backupSpoken(lastExportedAt: string | undefined, today: string): string {
  const age = backupAge(lastExportedAt, today);
  return `Back-up: ${backupAgoText(age).toLowerCase()}${backupNeedsAttention(age) ? ', nu maken' : ''}`;
}
