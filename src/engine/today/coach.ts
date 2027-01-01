// Fixed rules, no AI. A line only says what is true: it never claims that the app adjusts something it does not.

import { doneText } from '../../text/doneScreen';
import { leftOutText } from '../../text/leftOut';
import { coachText } from '../../text/coach';
import { effectiveStrengthData } from '../forge/exercises/exerciseCorrection';
import { isShortTraining, SHORT_TRAINING_TEXT } from './shortTraining';
import { isStopPain, painReports, significantPain } from '../body/pain';
import type { Program } from '../../models/program';
import type { InjuryNote } from '../../models/injury';
import { complaintPart, sameSpot } from '../body/painComplaint';
import { isOpenOn, isSoreness } from '../body/injuryKind';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { INTENSITY } from '../../data/workoutStructure';
import { addDays } from '../../utils/dates';
import { hasRole } from '../planning/templateRoles';
import { joinNL } from '../../utils/joinNL';
import { hardLogOnEasy, type FitContext } from '../integrations/activityFit';
import { sportOfLog } from '../history/sportOfLog';
import { anySportDefinition } from '../../data/sports';
import { customName } from '../history/sports';

// The top of the planned effort: 4 for "RPE 3-4".
export function plannedRpeTop(template: SessionTemplate, date: string, program: Program | null | undefined): number | undefined {
  const plan = buildWorkoutPlan(template, date, program);
  const levels = plan?.timeline.filter((s) => s.kind !== 'strength' && !s.noTarget).map((s) => s.intensity) ?? [];
  if (levels.length === 0) return undefined;
  const m = INTENSITY[Math.max(...levels) as 1 | 2 | 3 | 4].rpe.match(/(\d+)(?:-(\d+))?/);
  return m ? Number(m[2] ?? m[1]) : undefined;
}

// A session planned at this effort or lower is easy. Feeling light there is the point, never a sign that it could be
// more.
export const EASY_RPE_TOP = 4;

export function feltHeavy(log: SessionLog, template: SessionTemplate | undefined, program: Program | null | undefined): boolean {
  if (log.subjectiveFeel === 'worse') return true;
  if (log.rpe === undefined || !template) return false;
  const top = plannedRpeTop(template, log.completedDate, program);
  return top !== undefined && log.rpe >= top + 2;
}

export interface CoachLineInputs {
  template: SessionTemplate;
  program: Program | null | undefined;
  yesterdayLogs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
}

// Only after pain yesterday and on the day of a test or race. Any other day it is silent: a fixed sentence per kind of
// training knows nothing about how the day is.
export function coachLineForToday({ template, program, yesterdayLogs, templateById }: CoachLineInputs): string | undefined {
  const soreYesterday = yesterdayLogs.flatMap((l) => significantPain(l).map((r) => r.area));
  // A test or race has no short version. After pain or a heavy day a test moves to another day and a race starts
  // slower.
  if (hasRole(template, 'test') || hasRole(template, 'race')) {
    const heavy = yesterdayLogs.some((l) => feltHeavy(l, templateById.get(l.templateId), program));
    const tired = soreYesterday.length > 0 || heavy;
    if (hasRole(template, 'race')) {
      return tired
        ? 'Je benen zijn nog niet helemaal fris. Start rustiger dan je van plan was en bouw pas op als het lekker loopt.'
        : 'Warm goed in en start rustig. Loop de eerste kilometer niet te snel en bouw daarna op.';
    }
    return tired
      ? 'Een test op zware benen is geen goede meting. Voelt het inlopen zwaar, loop dan rustig en test een andere dag.'
      : 'Warm goed in en loop de eerste kilometer niet te snel. Dan laat de test zien wat je kunt.';
  }
  if (soreYesterday.length > 0) {
    return `Gisteren pijn aan je ${joinNL([...new Set(soreYesterday)].map((a) => a.toLowerCase()))}. Voelt het nog niet goed, neem dan de korte versie of verplaats de training.`;
  }
  // A normal day says nothing: the mission card already says what today is.
  return undefined;
}

// Days back in which the same sore spot counts as "again".
const PAIN_WINDOW_DAYS = 14;

// Pain comes first: it decides what tomorrow looks like. Pain-monitoring model: up to 2 of 10 is fine when it is gone
// by the morning, 3 to 5 holds back building on that spot, above 5, worse while going on or on a bone means stop. The
// same spot twice in two weeks is a pattern.
// `injuries`: the complaints on Lichaam; without them the invitation to report stays.
function painReaction(log: SessionLog, history: SessionLog[], injuries?: readonly InjuryNote[]): string | undefined {
  const reports = painReports(log);
  if (reports.length === 0) return undefined;
  const stop = reports.filter(isStopPain);
  if (stop.length > 0) {
    const p = stop[0];
    const why = p.onBone ? 'op één plekje op het bot' : p.worseDuring ? 'die erger werd terwijl je doorging' : `van ${p.score} op 10`;
    return `Pijn aan je ${p.area.toLowerCase()} ${why}: de komende 2 dagen niet lopen of springen op die plek, fietsen en bovenlichaam mogen. Doet wandelen daarna nog pijn, of doet het 's nachts pijn, laat het dan onderzoeken.`;
  }
  const significant = significantPain(log);
  if (significant.length === 0) {
    return `Een beetje pijn aan je ${joinNL(reports.map((r) => r.area.toLowerCase()))}. Tot 2 op 10 mag, als het morgenochtend weer weg is. Morgen volgt de vraag hoe het gaat.`;
  }
  const areas = significant.map((r) => r.area);
  const since = addDays(log.completedDate, -PAIN_WINDOW_DAYS);
  const again = areas.filter((a) => history.some((l) => l.id !== log.id && l.completedDate >= since && l.completedDate <= log.completedDate && significantPain(l).some((r) => r.area === a)));
  const where = joinNL(areas.map((a) => a.toLowerCase()));
  if (again.length > 0) {
    const which = joinNL(again.map((a) => a.toLowerCase()));
    const known = !!injuries && again.every((a) => injuries.some((n) => isOpenOn(n, log.completedDate) && !isSoreness(n) && sameSpot(n, complaintPart(a), undefined)));
    const where2 = known ? 'Het staat bij Lichaam, daar houdt je planning er rekening mee.' : 'Meld het bij Lichaam, dan houdt je planning er rekening mee.';
    return `${which.charAt(0).toUpperCase()}${which.slice(1)} deed de afgelopen twee weken vaker pijn. ${where2} Wordt het erger, laat een fysiotherapeut ernaar kijken.`;
  }
  return `Pijn aan je ${where}. Trainen mag, zolang het morgenochtend niet erger is; de komende 2 weken blijft de opbouw op die plek gelijk. Scherpe pijn of pijn die erger wordt is een reden om te stoppen.`;
}

// More exercises than this are counted, so that the card stays short.
const UNDER_RANGE_NAMED = 3;
// The sets that are still too heavy as logged. An event stays in the log when you correct or untick its set, so it
// only counts while the logged set of its row is no better than it was then.
function underRangeText(log: SessionLog): string | undefined {
  const under = log.forgeLog?.filter((e) => e.kind === 'onder') ?? [];
  const named: string[] = [];
  for (const ex of under.length > 0 ? (effectiveStrengthData(log) ?? []) : []) {
    let warm = 0;
    let work = 0;
    const numbers = ex.sets.flatMap((s) => {
      const label = s.kind === 'warmup' ? `W${++warm}` : String(++work);
      const still = under.some(({ exerciseId, rowId, to }) => exerciseId === ex.exerciseId && rowId === s.rowId
        && (to?.reps === undefined || s.reps <= to.reps) && (to?.kg === undefined || (s.weightKg ?? 0) >= to.kg) && (to?.rir === undefined || s.rir === undefined || s.rir <= to.rir));
      return still ? [label] : [];
    });
    if (numbers.length === 0) continue;
    named.push(coachText.setOf(ex.exerciseName, numbers.length > 1 ? coachText.lastSets(numbers.slice(0, -1).join(', '), numbers[numbers.length - 1]) : numbers[0]));
  }
  if (named.length === 0) return undefined;
  return coachText.underRange(named.slice(0, UNDER_RANGE_NAMED).join('; '), Math.max(0, named.length - UNDER_RANGE_NAMED));
}
export const EXTRA_TRAINING_TEXT = 'Opgeslagen als extra training.';
const HARD_PLANNED_TEXT = 'Dit telt zwaarder dan gepland. Houd je volgende training rustig.';
const WORSE_TEXT = 'Slechter dan normaal, dat hoort erbij. Houd het morgen rustig; goed slapen en eten kan helpen.';
const HARD_LOOSE_TEXT = 'Dit was geen rustige loop. Houd je volgende training rustig.';
// A loose sport has no plan, run or short version, so it has sentences of its own. `template` is derived and only
// exists while the sport counts.
const SPORT_HEAVY_RPE = 7;
const SPORT_HEAVY_TEXT = 'Zwaar geweest. Morgen liever geen zware beendag.';
const SPORT_PLAYED_TEXT = 'Zwaar gespeeld. Morgen liever geen zware beendag.';
function sportReaction(log: SessionLog, template: SessionTemplate | undefined, off = false): string | undefined {
  const { countedSport, customSport } = sportOfLog(log);
  if (!countedSport && !customSport) return undefined;
  const label = countedSport ? anySportDefinition(countedSport).label : customName(customSport!);
  const counts = !!template && (!!template.countedSport || !!template.customSport);
  if (!counts) return off ? `Opgeslagen. ${label} telt niet mee.` : `Opgeslagen. ${label} telt nog niet mee.`;
  if (log.subjectiveFeel === 'worse') return WORSE_TEXT;
  if (log.rpe !== undefined && log.rpe >= SPORT_HEAVY_RPE) return countedSport === 'padel' || countedSport === 'football' ? SPORT_PLAYED_TEXT : SPORT_HEAVY_TEXT;
  if (log.plannedSessionId) return 'Gedaan zoals afgesproken.';
  const legs = template!.baseStressProfile?.lowerBodyLoad;
  if (legs === 'none' || legs === 'light') return `Opgeslagen. ${label} telt mee voor je week, nauwelijks voor je benen.`;
  return `Opgeslagen. ${label} telt mee voor je benen en je week.`;
}

/** Whether this reaction already asks for a calmer next day. A sentence about progress may stand behind it. */
export const asksCalm = (note: string): boolean => [WORSE_TEXT, HARD_PLANNED_TEXT, HARD_LOOSE_TEXT, SPORT_HEAVY_TEXT, SPORT_PLAYED_TEXT].some((t) => note.startsWith(t));

/**
 * The same note on a screen that just added work to tomorrow. Only the advice about tomorrow or the next training drops
 * out, and what follows the note (the sentence about progress) stays. The note of a loose sport stays as it is. Empty:
 * nothing is left worth a card ("Dit telt zwaarder dan gepland" alone is the app's bookkeeping).
 */
export function noteBesideAddedWork(note: string): string {
  const calm: [string, string][] = [[WORSE_TEXT, doneText.besideAdded.worse], [HARD_PLANNED_TEXT, ''], [HARD_LOOSE_TEXT, doneText.besideAdded.loose]];
  const found = calm.find(([from]) => note.startsWith(from));
  return found ? `${found[1]}${note.slice(found[0].length)}`.trim() : note;
}

export function coachReaction(log: SessionLog, template: SessionTemplate | undefined, program: Program | null | undefined, history: SessionLog[] = [], fit: Pick<FitContext, 'hr' | 'easyPace'> & { sessionMinutes?: number | 'unknown'; sportOff?: boolean; injuries?: readonly InjuryNote[] } = {}): string {
  const pain = painReaction(log, history, fit.injuries);
  if (pain) return pain;
  const sport = sportReaction(log, template, fit.sportOff);
  if (sport) return sport;
  if (!template || template.type === 'recovery') return 'Goed dat je bewoog. Licht en rustig is precies de bedoeling van vandaag.';
  const top = plannedRpeTop(template, log.completedDate, program);
  // Heavy or worse goes first: it says something about tomorrow, also after a short training.
  if (log.rpe !== undefined && top !== undefined && log.rpe >= top + 2) {
    return `Zwaarder dan gepland (zwaarte ${log.rpe}, gepland tot ${top}). Volgende keer iets rustiger? Voelt het weer zo, neem dan de korte versie.`;
  }
  if (log.subjectiveFeel === 'worse') return WORSE_TEXT;
  // Measured by the watch, not filled in.
  const hard = hardLogOnEasy(log, template, program, fit);
  // The number already stands on the card "Van je horloge", so this says what it means.
  if (hard) return log.plannedSessionId ? HARD_PLANNED_TEXT : HARD_LOOSE_TEXT;
  if (isShortTraining(log, template, program, fit.sessionMinutes)) return SHORT_TRAINING_TEXT;
  // Not planned is also not "zoals gepland" or "lichter dan gepland".
  if (!log.plannedSessionId) return EXTRA_TRAINING_TEXT;
  if (log.rpe !== undefined && top !== undefined && top > EASY_RPE_TOP && log.rpe <= top - 3) {
    return 'Lichter dan gepland. Dat kan een teken zijn dat je sterker wordt. Bouw het rustig verder op.';
  }
  // An exercise below the range is not "zoals gepland".
  const under = underRangeText(log);
  if (under) return under;
  if (log.leftOut && log.leftOut.length > 0) return leftOutText.coach(log.leftOut.length);
  return 'Gedaan zoals gepland. Zo bouw je op.';
}
