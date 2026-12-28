// With a test run the pace from that test replaces the general hint ("Praten kan"). Without a test the general fact
// stays and no pace is made up.

import { briefingText } from '../../text/briefing';
import { runRouteText } from '../../text/runRoute';
import type { BriefFact, SessionBrief } from './sessionBrief';
import { formatPace, paceForTemplate, type PaceRange, type RacePaces } from '../running/racePaces';
import type { MeasuredEasy } from '../running/easyAim';
import { formatDateNL } from '../../utils/dates';
import { kmWithClimb } from '../route/planner/runTime';
import { idHasRole } from '../planning/templateRoles';
import { indoorText } from '../../text/indoor';

// 'duur' and 'kern' stand on the card of every training; the others only on a card without a Briefing.
type MissionChipKind = 'duur' | 'kern' | 'zone' | 'tempo' | 'overig';

export interface MissionChip {
  text: string;
  kind: MissionChipKind;
}

export interface MissionFacts {
  chips: MissionChip[];
  // Only present together with the pace chip, or with a distance from recent runs.
  paceNote?: string;
}

// Tempo run, intervals and downhill have their own pace; the easy trainings share the easy pace of the test.
function paceFor(templateId: string, paces: RacePaces): PaceRange | undefined {
  const own = paceForTemplate(templateId, paces)?.range;
  if (own) return own;
  return idHasRole(templateId, 'easy_pace') ? paces.easy : undefined;
}

function formatPaceChip(range: PaceRange): string {
  return `${paceRangeText(range)} /km`;
}

const startsWithNumber = (s: string) => /^[±\d]/.test(s);

// "45 min" stays as it is, "4 × 4 min" gets its label ("hard"), and words such as "Zone 2" stand on their own.
function factText(fact: BriefFact): string {
  if (fact.label === 'totaal') return fact.value;
  if (fact.label.startsWith('zwaarte volgens')) return `Zwaarte volgens ${fact.value}`;
  return startsWithNumber(fact.value) ? `${fact.value} ${fact.label}` : fact.value;
}

function kindOf(fact: BriefFact, index: number): MissionChipKind {
  if (index === 0) return 'duur';
  if (fact.essential) return 'kern';
  if (/^zone \d/i.test(fact.value)) return 'zone';
  return 'overig';
}

// Only for a continuous easy run, where duration and pace together give a distance. `fromRuns` is the number of runs
// behind the pace (true counts as several); with one run the sentence is singular. The pace is one on the flat, so the
// climb the training asks takes kilometres off, as in the route.
export function distanceLine(minutes: number | undefined, range: PaceRange, fromRuns: boolean | number = false, climbM = 0): string | undefined {
  if (!minutes || minutes <= 0 || range.fast <= 0 || range.slow <= 0) return undefined;
  const near = Math.max(1, Math.round(kmWithClimb((minutes * 60) / range.slow, climbM)));
  const far = Math.round(kmWithClimb((minutes * 60) / range.fast, climbM));
  if (far <= 0) return undefined;
  const pace = fromRuns === 1 ? runRouteText.paceOfLastRun : fromRuns ? runRouteText.paceOfLastRuns : '';
  const size = near === far ? String(far) : runRouteText.nearToFar(near, far);
  // The climb is named, or minutes, pace and kilometres seem not to add up.
  return climbM > 0 ? runRouteText.distanceWithClimb(Math.round(climbM), size, pace) : runRouteText.distance(size, pace);
}

// Without a test run only the distance from recent easy runs, if there are any; never a made-up pace.
export function trainingPace(templateId: string, paces: RacePaces | undefined, minutes?: number, recentPace?: PaceRange, recentRuns?: number, climbM = 0, measured?: MeasuredEasy): { range?: PaceRange; note?: string } {
  const range = paces ? paceFor(templateId, paces) : undefined;
  if (!paces || !range) {
    const own = !paces && recentPace && idHasRole(templateId, 'easy_pace') ? distanceLine(minutes, recentPace, recentRuns ?? true, climbM) : undefined;
    return own ? { note: own } : {};
  }
  const continuous = idHasRole(templateId, 'easy_pace');
  // The real pace of recent runs gives a better distance than the pace of the test.
  const km = continuous ? distanceLine(minutes, recentPace ?? range, recentPace ? (recentRuns ?? true) : false, climbM) : undefined;
  if (measured && continuous && range === paces.easy) return { range, note: [briefingText.aim.source(measured.runs), km].filter(Boolean).join(' ') };
  return { range, note: `Tempo uit je testloop van ${formatDateNL(paces.test.date)}.${km ? ` ${km}` : ''}` };
}

// "6:45 tot 7:40", without a unit, in the language of the app.
export function paceRangeText(range: PaceRange): string {
  return indoorText.paceRange(formatPace(range.fast), formatPace(range.slow));
}

export function missionFacts(templateId: string, brief: SessionBrief, paces: RacePaces | undefined, minutes?: number, recentPace?: PaceRange, recentRuns?: number, climbM = 0): MissionFacts {
  const chips: MissionChip[] = brief.facts.map((f, i) => ({ text: factText(f), kind: kindOf(f, i) }));
  const { range, note } = trainingPace(templateId, paces, minutes, recentPace, recentRuns, climbM);
  if (!range) return note ? { chips, paceNote: note } : { chips };
  const pace: MissionChip = { text: formatPaceChip(range), kind: 'tempo' };
  const last = brief.facts.length - 1;
  // A last fact without a number ("Praten kan", "Zone 3") is a loose hint, so the pace takes its place. A number
  // (climb, pack) stays and the pace is added.
  if (last >= 1 && !startsWithNumber(brief.facts[last].value)) chips[last] = pace;
  else chips.push(pace);
  return { chips, paceNote: note };
}
