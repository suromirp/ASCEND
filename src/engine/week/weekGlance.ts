// The words of the sheet "Je week tot nu": the line below the days, at most two lines to pay attention to, and one line
// about next week. Every fact stands there once.

import { plural } from '../../text/plural';
import { formatHoursMinutesNL } from '../../utils/dates';
import { hoursMinutes } from '../../utils/hoursMinutes';
import { joinNames } from './weekHighlights';
import type { ElsewhereWeek, WeekReview } from './weekReview';

const time = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  return m >= 60 ? `${hoursMinutes(m)} uur` : `${m} min`;
};

const capital = (s: string) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : s);
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s);

/**
 * The one line below the days, such as "1 gedaan · 1:04 uur", or "4 van 5 gedaan · 5:10 uur" for a past week. A
 * loose training, outside the planning, counts in the time but not as done, so it is named: "0 gedaan · 1 losse
 * training · 56 min". A training done in another week than planned counts in the week of doing. The planned week
 * says where it went ("1 in de week erna") and the week of doing where it came from ("1 uit de week ervoor").
 */
export function weekCountLine(r: WeekReview): string {
  const notes = elsewhereNotes(r);
  const extra = r.extraLogged ?? 0;
  const loose = extra > 0 ? `${extra} ${extra === 1 ? 'losse training' : 'losse trainingen'}` : undefined;
  const only = onlyElsewhereText(r);
  if (only) return [only, loose, r.minutes > 0 ? time(r.minutes) : undefined].filter(Boolean).join(' · ');
  if (!r.running && r.done === 0 && r.minutes === 0 && !r.doneElsewhere) return 'Geen trainingen deze week. Volgende week volgt het plan.';
  const count = [r.running ? `${r.done} gedaan` : `${r.done} van ${r.planned} gedaan`, notes.doneElsewhere, notes.fromElsewhere].filter(Boolean).join(', ');
  if (r.minutes <= 0 || (r.done === 0 && !loose)) return [count, loose].filter(Boolean).join(' · ');
  return [count, loose, time(r.minutes)].filter(Boolean).join(' · ');
}

const WHEN_TEXT: Record<ElsewhereWeek['when'], string> = { earlier: 'de week ervoor', later: 'de week erna', other: 'een andere week' };

/**
 * The two short parts for done in another week, with the same words in the review, the row "Je week" and the card on
 * Vandaag.
 */
export function elsewhereNotes(r: Pick<WeekReview, 'doneElsewhere' | 'fromElsewhere'>): { doneElsewhere?: string; fromElsewhere?: string } {
  return {
    doneElsewhere: r.doneElsewhere ? `${r.doneElsewhere.count} in ${WHEN_TEXT[r.doneElsewhere.when]}` : undefined,
    fromElsewhere: r.fromElsewhere ? `${r.fromElsewhere.count} uit ${WHEN_TEXT[r.fromElsewhere.when]}` : undefined,
  };
}

/**
 * "1 gedaan in de week erna" instead of "0 van 0 gedaan", when the week held nothing but what was done in another
 * week.
 */
export function onlyElsewhereText(r: Pick<WeekReview, 'planned' | 'doneElsewhere'>): string | undefined {
  return r.planned === 0 && r.doneElsewhere ? `${r.doneElsewhere.count} gedaan in ${WHEN_TEXT[r.doneElsewhere.when]}` : undefined;
}

/**
 * Whether the week has something to count: a planned training, or one that was done in another week. A week whose
 * only training was done elsewhere so does not disappear.
 */
export const hasWeekTally = (r: Pick<WeekReview, 'planned' | 'doneElsewhere'> | null | undefined): r is WeekReview => !!r && (r.planned > 0 || !!r.doneElsewhere);

/** The count on the card Weekterugblik, with the same parts as the review and the row "Je week". */
export function weekCardCount(r: WeekReview): string {
  const only = onlyElsewhereText(r);
  const notes = elsewhereNotes(r);
  return only ?? [r.running ? `${r.done} gedaan` : `${r.done} van ${r.planned} ${plural(r.planned, 'training', 'trainingen')}`, notes.doneElsewhere, notes.fromElsewhere].filter(Boolean).join(', ');
}

/** The count with the time behind it, and without time no "· 0 min". */
export function weekCardLine(r: WeekReview): string {
  const m = Math.max(0, Math.round(r.minutes));
  return m > 0 ? `${weekCardCount(r)} · ${formatHoursMinutesNL(m)}` : weekCardCount(r);
}

/** Per sport, for the view Je trainingen, such as "hardlopen 18,4 km · 320 m omhoog". */
export function sportLines(r: WeekReview): string[] {
  return r.perSport.map((p) => {
    const [name, rest] = p.split(': ');
    return capital(`${name.toLowerCase()} ${(rest ?? '').replace(', ', ' · ').replace(' m D+', ' m omhoog')}`.trim());
  });
}

// The row in Week, by its own name.
export const MISSED_REPLAN_HINT = 'De rest van je week zet Week opnieuw plannen terug naar het plan.';
// After a missed key training, Week opnieuw plannen also puts back an accepted catch-up of this week. The hint says so,
// or the promise of a catch-up would lapse in silence.
export const MISSED_KEY_REPLAN_HINT = 'Week opnieuw plannen zet de rest van je week terug naar het plan, ook een inhaal.';

/**
 * What else was in the week besides done and missed, so the sum fits. What was skipped counts in "van 5" unless it
 * lay in a pause or ASCEND took it away. When the missed training falls outside the two lines to pay attention to,
 * it stands here, without advice.
 */
export function weekRestLines(r: WeekReview, opts: { missedShown: boolean }): string[] {
  const out: string[] = [];
  // Without advice, but with the hint to the row in Week when that row is there.
  if (!opts.missedShown && r.missed.length > 0) out.push(`Gemist: ${joinNames(countedNames(r.missed))}${r.replan ? `. ${MISSED_REPLAN_HINT}` : ''}`);
  if (r.skipped?.length) out.push(`Overgeslagen: ${joinNames(countedNames(r.skipped))}`);
  if (r.skippedOff?.length) out.push(`Overgeslagen: ${joinNames(countedNames(r.skippedOff))}, telt niet mee`);
  if (r.lapsed?.length) out.push(`Vervallen: ${joinNames(countedNames(r.lapsed))}, telt niet mee`);
  return out;
}

/** The same name once, with how often: "Lange duurloop (2 keer)". In the order of the first time. */
export function countedNames(names: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count].map(([n, c]) => (c > 1 ? `${n} (${c} keer)` : n));
}

export interface AttentionLine { key: string; label: string; value: string; warn: boolean }

// A complaint from the weekly body check: the label is the place and the sentence is the full warning.
function checkLine(r: WeekReview): AttentionLine | null {
  const c = r.weeklyCheck;
  if (!c || c.trouble === 'geen') return null;
  const label = c.area ? capital(c.area.toLowerCase()) : 'Lijf';
  let value: string;
  if (c.trouble === 'niet_kunnen' || c.severity === 'ernstig') {
    value = 'Je kon niet trainen. Bouw volgende week niet verder op, meld het bij Lichaam en laat het bekijken als het niet binnen 2 tot 3 weken beter wordt.';
  } else if (c.trouble === 'minder') {
    value = 'Hield je af en toe af. Volgende week blijft de omvang op die plek gelijk, zonder extra opbouw.';
  } else if (c.severity === 'matig') {
    value = 'Matige pijn. Volgende week blijft de omvang op die plek gelijk, zonder extra opbouw.';
  } else {
    value = 'Lichte klacht. Zakt hij niet, meld hem volgende week weer.';
  }
  return { key: 'check', label, value, warn: true };
}

/**
 * At most two lines, the most worrying first: a complaint from the weekly body check, pain from your logs (without
 * the place that check already names), a missed training, and trainings that felt heavier or lighter. The list is
 * empty when there is nothing to pay attention to.
 */
export function attentionLines(r: WeekReview): AttentionLine[] {
  const out: AttentionLine[] = [];
  const check = checkLine(r);
  if (check) out.push(check);
  const checkArea = r.weeklyCheck?.area?.toLowerCase();
  const pain = r.pain.filter((p) => !checkArea || !p.startsWith(checkArea));
  if (pain.length > 0) {
    out.push({ key: 'pain', label: 'Pijn', value: `${capital(joinNames(pain))}. ${r.painKnown ? 'Het staat bij Lichaam, daar houdt je planning er rekening mee.' : 'Meld het bij Lichaam, dan houdt je planning er rekening mee.'}`, warn: true });
  }
  if (r.missed.length > 0) {
    const names = joinNames(r.missed);
    // The same direction as the row Week opnieuw plannen: you do not do double what you missed, and the rest of the
    // week can go back to the plan.
    out.push({
      key: 'missed', label: 'Gemist', warn: false,
      value: (r.keyMissedName
        ? `${names}. De ${lower(r.keyMissedName)} is de belangrijkste; die komt na Akkoord op een vrije dag, als dat past.`
        : `${names}. Laat het los; dubbel doen helpt niet.`) + (r.replan ? ` ${r.keyMissedName ? MISSED_KEY_REPLAN_HINT : MISSED_REPLAN_HINT}` : ''),
    });
  }
  if (r.heavier >= 2) out.push({ key: 'heavier', label: 'Zwaarder', warn: false, value: 'Twee of meer trainingen voelden zwaarder. Voelt het weer zo, kies de korte versie.' });
  else if (r.lighter >= 2) out.push({ key: 'lighter', label: 'Lichter', warn: false, value: 'Een paar trainingen voelden lichter. Dat kan betekenen dat je sterker wordt.' });
  return out.slice(0, 2);
}

/**
 * Next week in one line, such as "Rustweek · 4:20 uur" or "Opbouw, week 4 van 18 · 4:20 uur", with the most
 * important training below it. Outside the program only the time.
 */
export function nextWeekLine(next: NonNullable<WeekReview['next']>): { value: string; sub?: string } {
  const value = [next.label, time(next.minutes)].filter(Boolean).join(' · ');
  const sub = next.key ? `Belangrijkste: ${lower(next.key).replace(': ', ', ')}` : undefined;
  return { value, sub };
}

/**
 * The count of the row "Je week", moved to the day of doing as in the review: what was done in another week goes out
 * and what came from another week goes in.
 */
export function shiftedProgress(p: { done: number; total: number }, r: Pick<WeekReview, 'doneElsewhere' | 'fromElsewhere'>): { done: number; total: number } {
  const delta = (r.fromElsewhere?.count ?? 0) - (r.doneElsewhere?.count ?? 0);
  return { done: p.done + delta, total: p.total + delta };
}
