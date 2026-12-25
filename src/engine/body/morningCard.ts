// The morning card on Vandaag: when it shows and what is filled in beforehand, with the source. Everything filled in
// is a suggestion; the user gives the answer.

import type { EnergyFeeling, LegFeeling, MorningCheckIn, SleepFeeling } from '../../models/checkIn';
import { previewLegCard, previewMorningAdvice, type AdviceInputs } from '../today/adviceEngine';
import { adviceLead } from '../today/adviceText';
import { fatigueWord, type LegFatigueResult } from './legFatigue';
import { idHasRole, isTestOrRace } from '../planning/templateRoles';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { suggestSleepFeeling, watchSummaryLine, type WellnessLine, type WellnessReading } from './wellnessCheck';
import { PROPOSAL_LINE } from '../../data/proposalLine';

/** The card starts at an hour that can be set, because just after midnight it is not morning yet. */
export const MORNING_CARD_UNTIL_HOUR = 12;

/**
 * A check-in of today does not take the card away: it stays with the answer, so that Wijzigen and Ongedaan maken are
 * still there after a reload.
 */
export function showMorningCard(p: { enabled: boolean; minutes: number; fromMinutes: number; checkIn?: MorningCheckIn | undefined; trainedToday: boolean }): boolean {
  return p.enabled && p.minutes >= p.fromMinutes && p.minutes < MORNING_CARD_UNTIL_HOUR * 60 && !p.trainedToday;
}

type LegIndex = Pick<LegFatigueResult, 'index' | 'painRecent' | 'contributions'>;

// The legs from the leg index, in the words of the morning question. "Flinke spierpijn" is never suggested: only the
// user can say that. After leg pain in the last days "Fris" is never the suggestion.
export function suggestLegs(result: LegIndex | undefined): LegFeeling | undefined {
  if (!result || result.contributions.length === 0) return undefined;
  const { level } = fatigueWord(result.index);
  if (level === 0) return result.painRecent ? 'stijf' : 'fris';
  return level === 1 ? 'stijf' : 'spierpijn';
}

/**
 * The morning after a test or race the card asks openly how the legs feel. The RPE of a test is almost always 9 or 10
 * and says little about recovery, and the leg index counts a flat test lightly, so "Klopt: fris" would answer for the
 * user. Recognised by the role, never by a template id.
 */
export interface MaxEffortMorning {
  kind: 'test' | 'race';
  line: string;
}

const AFTER_EFFORT_LINE: Record<MaxEffortMorning['kind'], string> = {
  test: 'Gisteren liep je je test. Wat je benen vanochtend zeggen, telt meer dan de beenindex.',
  race: 'Gisteren liep je je wedstrijd. Wat je benen vanochtend zeggen, telt meer dan de beenindex.',
};

export function maxEffortYesterday(p: { logs: SessionLog[]; templates: SessionTemplate[]; today: string; enabled: boolean }): MaxEffortMorning | undefined {
  if (!p.enabled) return undefined;
  const yesterday = addDays(p.today, -1);
  const byId = new Map(p.templates.map((t) => [t.id, t]));
  let kind: MaxEffortMorning['kind'] | undefined;
  for (const l of p.logs) {
    if (l.completedDate !== yesterday) continue;
    if (idHasRole(l.templateId, 'race', byId)) kind = 'race';
    else if (!kind && idHasRole(l.templateId, 'test', byId)) kind = 'test';
  }
  return kind ? { kind, line: AFTER_EFFORT_LINE[kind] } : undefined;
}

export type SuggestionSource = 'beenindex' | 'horloge' | 'zelf';

interface Suggested<T> {
  value: T;
  from: SuggestionSource;
}

export interface MorningPrefill {
  legs?: Suggested<LegFeeling>;
  energy?: Suggested<EnergyFeeling>;
  sleep?: Suggested<SleepFeeling>;
}

/** `afterEffort`: the morning after a test or race the legs get no suggestion; sleep and energy from the watch stay. */
export function morningPrefill(p: { legIndex: LegIndex | undefined; reading: WellnessReading | undefined; afterEffort?: boolean }): MorningPrefill {
  const out: MorningPrefill = {};
  const legs = p.afterEffort ? undefined : suggestLegs(p.legIndex);
  if (legs) out.legs = { value: legs, from: 'beenindex' };
  if (p.reading?.suggestedSleep) out.sleep = { value: p.reading.suggestedSleep, from: p.reading.suggestedSleepFrom ?? 'horloge' };
  if (p.reading?.suggestedEnergy) out.energy = { value: p.reading.suggestedEnergy, from: 'horloge' };
  return out;
}

export const SOURCE_TEXT: Record<SuggestionSource, string> = {
  beenindex: 'volgens je beenindex',
  horloge: 'uit je horloge',
  zelf: 'zelf ingevuld',
};

export const LEGS: [LegFeeling, string][] = [['fris', 'Fris'], ['stijf', 'Wat stijf'], ['spierpijn', 'Spierpijn'], ['flink', 'Flinke spierpijn']];
export function legsAnswerText(c: Pick<MorningCheckIn, 'legs' | 'soreWhere'>): string | undefined {
  const base = LEGS.find(([k]) => k === c.legs)?.[1];
  if (base && c.soreWhere === 'upper' && (c.legs === 'spierpijn' || c.legs === 'flink')) return `${base} in je bovenlichaam`;
  return base;
}

/**
 * Tired and the legs are two questions: after "Ja" on "Ben je moe?" the legs get a short question of their own,
 * instead of one large button that confirms both.
 */
export function legsConfirmQuestion(value: LegFeeling): string {
  if (value === 'fris') return 'Voelen je benen fris?';
  if (value === 'stijf') return 'Voelen je benen wat stijf?';
  return 'Heb je spierpijn in je benen?';
}

/** The other choices only show after Nee on the question about the legs, otherwise two questions are open at once. */
export function legsChoicesShown(a: { hasSuggestion: boolean; tired: EnergyFeeling | undefined; legsDenied: boolean }): boolean {
  return !(a.hasSuggestion && a.tired === 'moe' && !a.legsDenied);
}

export const ENERGY: [EnergyFeeling, string][] = [['fit', 'Fit'], ['gewoon', 'Gewoon'], ['moe', 'Moe'], ['op', 'Op']];
export const SLEEP: [SleepFeeling, string][] = [['goed', 'Goed'], ['gewoon', 'Gewoon'], ['matig', 'Matig'], ['slecht', 'Slecht of kort']];

interface CardStat {
  // Which watch number it is, for the word of morningRule.ts#ruleWord.
  key: WellnessLine['key'];
  label: string;
  value: string;
  unit?: string;
  from: 'horloge' | 'zelf';
}

function statOf(l: WellnessLine): CardStat | undefined {
  if (l.key === 'restingHeartRate') {
    const n = /^(\d+)/.exec(l.value)?.[1];
    return n ? { key: l.key, label: 'Rusthart', value: n, unit: 'bpm', from: 'horloge' } : undefined;
  }
  if (l.key === 'hrv') {
    const n = /^(\d+)/.exec(l.value)?.[1];
    return n ? { key: l.key, label: 'HRV', value: n, unit: 'ms', from: 'horloge' } : undefined;
  }
  if (l.sleepMinutes !== undefined) {
    const total = Math.round(l.sleepMinutes);
    if (total < 60) return { key: 'sleep', label: 'Slaap', value: String(total), unit: 'min', from: 'horloge' };
    return { key: 'sleep', label: 'Slaap', value: `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`, unit: 'u', from: 'horloge' };
  }
  return { key: 'sleep', label: 'Slaap', value: l.value, from: 'horloge' };
}

export interface MorningCardView {
  stats: CardStat[];
  // 'van je horloge' only when all numbers are from the watch; nothing with only your own estimate.
  heading: 'van je horloge' | 'horloge en zelf' | undefined;
  // The compact line when there are no numbers to show.
  line: string;
}

/**
 * A night you called badly measured leaves the measured sleep out: your own estimate stands there instead, marked
 * "zelf", or nothing when you do not know it.
 */
export function morningCardView(reading: WellnessReading | undefined, options: { sleepExpected?: boolean; linked?: boolean } = {}): MorningCardView {
  const ignored = reading?.night?.state === 'ignored' ? reading.night : undefined;
  const stats = (reading?.lines ?? []).flatMap((l): CardStat[] => {
    if (l.key === 'sleep' && ignored) return ignored.hours ? [{ key: 'sleep', label: 'Slaap, zelf', value: `±${ignored.hours}`, unit: 'u', from: 'zelf' }] : [];
    const stat = statOf(l);
    return stat ? [stat] : [];
  });
  const fromWatch = stats.filter((s) => s.from === 'horloge').length;
  const heading = stats.length === 0 || fromWatch === 0 ? undefined : fromWatch === stats.length ? 'van je horloge' : 'horloge en zelf';
  const line = reading || options.linked ? watchSummaryLine(reading, { sleepExpected: options.sleepExpected }) : '';
  return { stats, heading, line };
}

/**
 * When the saved sleep answer only came from the suggestion, it follows a changed verdict on the night. What the user
 * chose stays. Without an own estimate there is no suggestion left.
 */
export function reviseCheckInSleep(checkIn: MorningCheckIn, judgment: { verdict: 'klopt' | 'niet_goed'; hours?: number } | null): MorningCheckIn {
  if (!checkIn.sleepSuggested || judgment?.verdict === 'klopt') return checkIn;
  const sleep = judgment?.hours ? suggestSleepFeeling({ sleepMinutes: judgment.hours * 60 }) : undefined;
  const { sleep: _old, ...rest } = checkIn;
  return sleep ? { ...rest, sleep } : rest;
}

export const NOTHING_PLANNED_TEXT = 'Vandaag staat er niets gepland. Alles blijft zoals het is.';
const NO_CHANGE_TEXT = PROPOSAL_LINE;
/** The id that the button "Bekijk voorstel" uses to find the leg card (data-advice-ids on the page). */
export const LEG_CARD_TARGET = 'kaart-benen';

export interface MorningConsequence {
  // Line 1: the answer, for example "Fris genoteerd."
  answer: string;
  // Line 2: what it does for today. Undefined when that could not be determined.
  line: string | undefined;
  // Below line 2, only with a proposal.
  detail: string | undefined;
  // The proposal (or 'kaart-benen') "Bekijk voorstel" goes to.
  adviceId: string | undefined;
  // The folded state in one sentence, for example "Benen fris. Testloop blijft staan."
  summary: string;
  kind: 'blijft' | 'rustdag' | 'voorstel' | 'kaart-benen';
}

export function legsShortText(c: Pick<MorningCheckIn, 'legs' | 'soreWhere' | 'allNormal'>): string {
  if (c.allNormal) return 'Gaat goed';
  const word = legsAnswerText(c);
  if (!word) return 'Ingevuld';
  if (c.soreWhere === 'upper' && (c.legs === 'spierpijn' || c.legs === 'flink')) return word;
  return `Benen ${word.charAt(0).toLowerCase()}${word.slice(1)}`;
}

// "Spierpijn: Benen A later" becomes "Benen A later".
function noEnd(title: string): string {
  const t = title.trim();
  const colon = t.indexOf(': ');
  return (colon > 0 ? t.slice(colon + 2) : t).replace(/[.?!:\s]+$/, '');
}

function stayPlanned(names: string[]): string {
  if (names.length === 1) return `${names[0]} blijft staan`;
  if (names.length === 2) return `${names[0]} en ${names[1]} blijven staan`;
  return `${names[0]}, ${names[1]} en nog ${names.length - 2} andere blijven staan`;
}

/**
 * What a morning answer does for today, by the same rules as the sheet and Vandaag. It is only text and plans
 * nothing: every change stays a proposal with Akkoord. `answeredAdviceIds` are proposals that were answered and do
 * not return.
 */
export function morningConsequence(entry: MorningCheckIn, ctx: { inputs: AdviceInputs; answeredAdviceIds: ReadonlySet<string> }): MorningConsequence {
  const short = legsShortText(entry);
  const answer = entry.allNormal ? 'Gaat goed genoteerd.' : entry.legs ? `${legsAnswerText(entry)} genoteerd.` : 'Genoteerd.';
  const make = (kind: MorningConsequence['kind'], line: string | undefined, extra: Partial<MorningConsequence> = {}): MorningConsequence => ({
    answer, line, detail: undefined, adviceId: undefined, kind, summary: line ? `${short}. ${line}` : `${short}.`, ...extra,
  });
  try {
    const { inputs } = ctx;
    const withEntry: AdviceInputs = { ...inputs, checkIns: [...(inputs.checkIns ?? []).filter((c) => c.date !== entry.date), entry] };
    const advice = previewMorningAdvice(withEntry).filter((a) => !ctx.answeredAdviceIds.has(a.id))[0];
    if (advice) {
      const detail = `${adviceLead(advice)} ${NO_CHANGE_TEXT}`;
      return make('voorstel', `Voorstel: ${noEnd(advice.title)}.`, { detail, adviceId: advice.id });
    }
    const legCard = previewLegCard(withEntry);
    if (legCard) return make('kaart-benen', `De kaart Benen staat klaar voor ${legCard}.`, { adviceId: LEG_CARD_TARGET });
    const logged = new Set(inputs.logs.map((l) => l.plannedSessionId));
    const today = inputs.plannedSessions
      .filter((s) => s.scheduledDate === entry.date && s.status !== 'skipped' && !logged.has(s.id))
      .sort((a, b) => a.order - b.order)
      .map((s) => inputs.templates.find((t) => t.id === s.templateId))
      .filter((t): t is NonNullable<typeof t> => !!t);
    // The most important training first: a test or race, then the order of the day.
    const trainings = [...today.filter((t) => t.type !== 'recovery')].sort((a, b) => Number(isTestOrRace(b)) - Number(isTestOrRace(a)));
    if (trainings.length === 0) return make('rustdag', today.length ? `${stayPlanned(today.map((t) => t.name))}.` : NOTHING_PLANNED_TEXT);
    const lighter = (entry.legs === 'stijf' || entry.legs === 'spierpijn' || entry.legs === 'flink') && entry.soreWhere !== 'upper';
    return make('blijft', `${stayPlanned(trainings.map((t) => t.name))}${lighter ? ', warm rustig in' : ''}.`);
  } catch {
    // When the consequence fails, only the answer shows. This never blocks saving.
    return make('blijft', undefined);
  }
}

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** In the time of the device. The latest of the times counts. */
export function lastLookedText(times: (string | undefined)[], now: Date): string | undefined {
  const latest = times
    .map((t) => (t ? new Date(t) : undefined))
    .filter((d): d is Date => !!d && !Number.isNaN(d.getTime()))
    .sort((a, b) => b.getTime() - a.getTime())[0];
  if (!latest) return undefined;
  const hm = `${String(latest.getHours()).padStart(2, '0')}:${String(latest.getMinutes()).padStart(2, '0')}`;
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(latest, now)) return `Laatst gekeken ${hm}`;
  if (sameDay(latest, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return `Laatst gekeken gisteren ${hm}`;
  return `Laatst gekeken ${latest.getDate()} ${MONTHS[latest.getMonth()]} ${hm}`;
}

/**
 * "Opnieuw ophalen" shows when last night's sleep is missing and there is a watch, also when nothing at all came in
 * that morning.
 */
export function sleepFetchView(p: { reading: WellnessReading | undefined; linked: boolean; sleepOn: boolean; lookedAt: (string | undefined)[]; now: Date }): { showButton: boolean; lastLooked: string | undefined } {
  const hasSleep = !!p.reading?.lines.some((l) => l.key === 'sleep');
  const showButton = p.sleepOn && !hasSleep && (!!p.reading || p.linked);
  return { showButton, lastLooked: showButton ? lastLookedText(p.lookedAt, p.now) : undefined };
}

/**
 * The compact question (one row with Klopt and Anders) only shows with a suggestion, and only when nothing has to be
 * seen without a tap: the question about a short night, or the notice that the sleep is missing.
 */
export function isCompactAsk(o: { hasSuggestion: boolean; shortNight: boolean; missingSleep: boolean; opened: boolean }): boolean {
  return o.hasSuggestion && !o.shortNight && !o.missingSleep && !o.opened;
}
