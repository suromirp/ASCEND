// The departure letter for people at home. It holds only what the user filled in and what the plan says. It is an
// agreement, not an alarm system: the app alerts nobody, and the letter says so.

import type { TrekShelter } from '../../models/goals';
import { SLEEP_LABEL, type SoloPlan } from '../../models/routePlan';
import { inDutch } from '../../text/language';
import { trekDaysText } from '../../text/trekDays';
import { weekdayInTextNL, formatDateNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import type { OwnTrek } from '../route/trekStages';
import { itineraryTotals, type ItineraryDay } from '../route/routePlan';

export const EMERGENCY_NUMBER = '112';
export const SMS_FALLBACK_NUMBER = '114';

const weekday = (iso: string) => weekdayInTextNL(iso);
// "2 augustus" without the year, for the list of days; start and arrival carry the year.
const short = (iso: string) => formatDateNL(iso).replace(/ \d{4}$/, '');

function dayLine(day: ItineraryDay): string {
  const when = day.date ? `${weekday(day.date)} ${short(day.date)}` : `Dag ${day.dayNumber}`;
  if (day.kind === 'rest') {
    return `${when}: rustdag in ${day.to}${day.sleep ? `, slaapplek: ${SLEEP_LABEL[day.sleep].toLowerCase()}` : ''}`;
  }
  const route = day.stages.length === 2 ? `${day.from} naar ${day.to} (via ${day.stages[0].to})` : `${day.from} naar ${day.to}`;
  const size = `${formatNumberNL(day.km, 1)} km, ${formatNumberNL(day.up, 0)} m omhoog`;
  const bed = day.sleep ? `slaapplek: ${SLEEP_LABEL[day.sleep].toLowerCase()}` : 'slaapplek nog niet gekozen';
  return `${when}: ${route} (${size}), ${bed}`;
}

function soloGaps(solo: SoloPlan): string[] {
  const gaps: string[] = [];
  if (!solo.who.trim()) gaps.push('voor wie de brief is');
  if (!solo.checkInTime) gaps.push('hoe laat je elke dag een bericht stuurt');
  if (!solo.ifMissing.trim()) gaps.push('wat thuis doet als je bericht uitblijft');
  if (!solo.satellite) gaps.push('of je een satellietcommunicator meeneemt');
  if (!solo.gear.trim()) gaps.push('hoe men jou en je tent herkent');
  return gaps;
}

export function letterGaps(solo: SoloPlan, days: ItineraryDay[]): string[] {
  const gaps = soloGaps(solo);
  const walking = days.filter((d) => d.kind === 'walk');
  if (!walking[0]?.date) gaps.push('de startdatum van je tocht');
  if (walking.some((d) => !d.sleep)) gaps.push('een slaapplek bij elke dag');
  return gaps;
}

function satelliteLine(solo: SoloPlan): string {
  const note = solo.satelliteNote.trim();
  if (solo.satellite === 'ja') return `Ik heb een satellietcommunicator bij me${note ? `: ${note}` : ''}. Daarmee kan ik ook zonder mobiel bereik een bericht sturen of om hulp vragen.`;
  if (solo.satellite === 'nee') return `Ik heb geen satellietcommunicator bij me${note ? ` (${note})` : ''}. In dalen zonder bereik hoor je soms een dag niets van me. Daarom hebben we de afspraak hierboven.`;
  if (solo.satellite === 'nog-niet') return `Of ik een satellietcommunicator meeneem, is nog niet beslist${note ? ` (${note})` : ''}. Ik laat het je weten voor ik vertrek.`;
  return 'Of ik een satellietcommunicator meeneem, vul ik nog in.';
}

// The part that reads the same on every route.
function sharedPart(solo: SoloPlan): string[] {
  const out: string[] = [];
  out.push('UITRUSTING EN HERKENNING');
  out.push(solo.gear.trim() || 'Nog in te vullen.');
  out.push('');

  out.push('ONZE AFSPRAAK');
  out.push(solo.checkInTime ? `Elke dag rond ${solo.checkInTime} stuur ik je een bericht dat het goed gaat en waar ik slaap.` : 'Het tijdstip van mijn dagelijkse bericht volgt nog.');
  out.push(solo.ifMissing.trim() ? `Komt mijn bericht niet: ${solo.ifMissing.trim()}` : 'Wat je doet als mijn bericht uitblijft, spreken we nog af.');
  out.push('');

  out.push('SATELLIET');
  out.push(satelliteLine(solo));
  out.push('');
  return out;
}

/** Always in Dutch, dates and numbers too: whoever is at home reads it. */
export const buildDepartureLetter = (days: ItineraryDay[], solo: SoloPlan): string => inDutch(() => gr5Letter(days, solo));

function gr5Letter(days: ItineraryDay[], solo: SoloPlan): string {
  const walking = days.filter((d) => d.kind === 'walk');
  const totals = itineraryTotals(days);
  const first = walking[0];
  const last = walking[walking.length - 1];
  const out: string[] = [];

  out.push(solo.who.trim() ? `Hoi ${solo.who.trim()},` : 'Hoi,');
  out.push('');
  out.push('Dit is mijn vertrekbrief voor de GR5, de Grande Traversée des Alpes, van het Meer van Genève naar Nice. Ik loop alleen en grotendeels met tent.');
  out.push('');

  out.push('ROUTE');
  if (first?.date && last?.date) {
    out.push(`Ik start op ${weekday(first.date)} ${formatDateNL(first.date)} in ${first.from} en kom aan in ${last.to} op ${weekday(last.date)} ${formatDateNL(last.date)}.`);
  } else {
    out.push(`Ik start in ${first?.from ?? 'Saint-Gingolph'} en kom aan in ${last?.to ?? 'Nice'}. De datums volgen nog.`);
  }
  out.push(`In totaal ${totals.walkDays} loopdagen en ${totals.restDays} ${totals.restDays === 1 ? 'rustdag' : 'rustdagen'}, ongeveer ${formatNumberNL(totals.km, 0)} km${totals.incomplete ? ' (een paar gegevens ontbreken bij de officiële site)' : ''}.`);
  out.push('');

  out.push('PLANNING EN SLAAPPLEKKEN');
  out.push('Dit is het plan. Onderweg kan het verschuiven door weer, conditie of volle plekken.');
  for (const day of days) out.push(`- ${dayLine(day)}`);
  out.push('');

  out.push(...sharedPart(solo));
  out.push('ALARM');
  out.push(`In Frankrijk bel je ${EMERGENCY_NUMBER} voor bergredding. Lukt bellen niet door slecht bereik, dan kan een sms naar ${SMS_FALLBACK_NUMBER} soms nog doorkomen.`);
  out.push(trekDaysText.letter.fromHome);
  out.push('Geef bij een melding het etappeplan hierboven door: de laatste plek waar ik werd verwacht en de route.');
  out.push('Deze brief is een afspraak tussen ons. De app waarmee ik hem maakte alarmeert niemand.');

  return out.join('\n');
}

/** A trek the app has no stages of: what the goal holds, and the days and places you wrote down yourself. */
export interface LetterTrek extends Pick<OwnTrek, 'days' | 'start' | 'end' | 'total'> {
  name: string;
  shelter: TrekShelter;
  /** What you wrote about where you walk and sleep, for this trek only. */
  where: string;
}

export function ownLetterGaps(solo: SoloPlan, trek: LetterTrek): string[] {
  const { gaps } = trekDaysText;
  return [...soloGaps(solo), ...(trek.start ? [] : [gaps.date]), ...(trek.days ? [] : [gaps.days]), ...(trek.where.trim() ? [] : [gaps.where])];
}

/** Always in Dutch, as the part it shares with the letter of the GR5. */
export function buildOwnDepartureLetter(trek: LetterTrek, solo: SoloPlan): string {
  return inDutch(() => {
    const t = trekDaysText.letter;
    const { days, start, end, total: { km, up, down } } = trek;
    const on = (iso: string) => `${weekday(iso)} ${formatDateNL(iso)}`;
    const size = [
      ...(days ? [trekDaysText.days(days)] : []),
      ...(km ? [t.km(formatNumberNL(km, 0))] : []),
      ...(up ? [t.up(formatNumberNL(up, 0))] : []),
      ...(down ? [t.down(formatNumberNL(down, 0))] : []),
    ];
    return [
      t.hello(solo.who.trim()), '',
      t.about(trek.name, t.sleep[trek.shelter]), '',
      t.route,
      start ? t.dates(on(start), end && end !== start ? on(end) : '') : t.noDates,
      ...(size.length > 0 ? [t.total(size.join(', '))] : []), '',
      t.where,
      trek.where.trim() || t.empty,
      t.mayShift, '',
      ...sharedPart(solo),
      t.alarm, t.call, t.fromHome, t.report, t.noAlarm,
    ].join('\n');
  });
}

/** The letter for home and what it still misses: from the stage plan on the GR5, or from your own trek. */
export function letterFor(trek: LetterTrek | undefined, days: ItineraryDay[], solo: SoloPlan): { letter: string; gaps: string[] } {
  return trek
    ? { letter: buildOwnDepartureLetter(trek, solo), gaps: ownLetterGaps(solo, trek) }
    : { letter: buildDepartureLetter(days, solo), gaps: letterGaps(solo, days) };
}
