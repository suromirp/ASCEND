// What the Briefing shows for a training on foot outdoors. The screen only draws this result. It
// calculates nothing again: the watch state, route, weather, clothing, food and drink come from the
// functions that own those rules. It searches no loop; the screen does that, and only when
// `map.search` says so.

import { routeStartText } from '../../../text/routeStart';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import { isStaleHrTime, readHrTime, zoneResult, type ZoneResult } from '../../history/hrTime';
import { testTotals } from '../../running/bestEffort';
import { aroundPace, easyAim } from '../../running/easyAim';
import { idHasRole } from '../../planning/templateRoles';
import { paceRangeText, trainingPace } from '../missionFacts';
import { zoneGuide } from '../../body/zoneGuide';
import { mayAutoTick } from '../../core/autoTick';
import { healthDays, sourceForSport, sourceSilence } from '../../integrations/sourceWatch';
import { askedRunClimb, isTrekDay, routeTarget, searchesOnOpen } from '../../route/routeTarget';
import { showSpotsFor } from '../../route/trainingSpots';
import { loggedPlace, placeChoices, placeHasRoute, placeIsOutdoor, resolvePlace } from '../../route/trainingPlace';
import { deriveSessionStatus } from '../../history/sessionStatus';
import { formatNumberNL } from '../../../utils/number';
import { buildSessionBrief, durationLabel, placePlan, type BriefFact, type SessionBrief } from '../sessionBrief';
import { resolveEffectiveFullDuration } from '../../planning/substitutions';
import { buildWorkoutPlan } from '../../forge/session/workoutPlan';
import { templateSport } from '../../history/sports';
import { RACE_TEMPLATE_ID } from '../../running/raceBlock';
import { resolveRouteSearch } from '../../settings/routeSearchSetting';
import { getModality, isFlatWay, modalitySport } from '../../../data/modalities';
import { placeBrief } from '../../../data/placeBrief';
import type { Intensity } from '../../../data/workoutStructure';
import { climbLimit } from '../../running/flatVersion';
import { watchText } from '../../../text/watch';
import { addDays, formatDateNL, toISODate, weekdayShortNL } from '../../../utils/dates';
import type {
  BriefingFooter,
  BriefingInput,
  BriefingView,
  BriefingRow,
  BriefingHead,
  BriefingHeart,
  BriefingState,
  BriefingMap,
} from './briefingModel';
import { BRIEFING_TEXT, oneSentence, kmText } from './briefingText';
import { watchRow, weatherRow, fuelRow, stretchRow } from './briefingRows';
import { briefingOutside } from './briefingOutside';

// The route once the loop is there, else the fallback. "Gedaan" only when the screen has a way to the form.
export function footerNow(footer: BriefingFooter, routeReady: boolean, canFill: boolean): 'route' | 'manual' | 'none' {
  const kind = footer.kind === 'route' ? (routeReady ? 'route' : footer.fallback.kind) : footer.kind;
  return kind === 'manual' && !canFill ? 'none' : kind;
}

// The map appears or disappears when the place changes. Only the full motion setting gets a transition;
// prefers-reduced-motion reads as 'off'.
export const placeTransition = (motion: 'full' | 'calm' | 'off'): string | undefined =>
  motion === 'full' ? 'ascend-fade-in 200ms ease-out both' : undefined;

// Running or hiking; no strength and no rest.
export function hasBriefing(template: SessionTemplate | undefined): boolean {
  if (!template || template.type === 'strength' || template.type === 'recovery') return false;
  const sport = templateSport(template);
  return sport === 'running' || sport === 'hiking';
}

// Every training on foot, also one that starts on the treadmill.
export function briefingEntry(template: SessionTemplate | undefined): boolean {
  return hasBriefing(template);
}

// A choice in the sheet of a training that leads to the training screen becomes the Briefing for a training on foot.
export function entryAction<A extends string>(action: A, template: SessionTemplate | undefined): A | 'briefing' {
  return briefingEntry(template) && (action === 'start' || action === 'preview') ? 'briefing' : action;
}

// A training on foot goes straight to the form, because the explanation stands in the Briefing. Everything else opens
// its own screen.
export function doTodayOpens(template: SessionTemplate | undefined): 'log' | 'start' {
  return briefingEntry(template) ? 'log' : 'start';
}

type MissionButton = 'briefing' | 'done';

// "Briefing" when the watch ticks this training off, else "Gedaan". While the connection is being read, or in doubt,
// "Gedaan" is the safe side. A test run or race is always filled in by the user.
export function missionButton(input: Pick<BriefingInput, 'template' | 'session' | 'logs' | 'watchLink' | 'watchSource'>): MissionButton {
  if (!briefingEntry(input.template)) return 'done';
  if (input.session && deriveSessionStatus(input.session, input.logs).status === 'completed') return 'done';
  return stateOf(input).kind === 'watch' ? 'briefing' : 'done';
}

export function briefing(input: BriefingInput): BriefingView | undefined {
  const { template } = input;
  if (!hasBriefing(template)) return undefined;
  const today = toISODate(input.now);
  const places = placeChoices(template.id);
  const done = !!input.session && deriveSessionStatus(input.session, input.logs).status === 'completed';
  const ownLogs = done ? input.logs.filter((l) => l.plannedSessionId === input.session?.id) : [];
  const where = ownLogs.find((l) => (l.outdoorData ?? l.cardioData)?.environment || (l.outdoorData ?? l.cardioData)?.modality) ?? ownLogs[0];
  const place = done ? loggedPlace(template, where, input.storedPlace) : resolvePlace(template, input.storedPlace);
  const modality = place ? getModality(template.id, place) : undefined;
  const outdoor = placeIsOutdoor(template.id, place);
  const minutes = input.session?.plannedMinutes ?? resolveEffectiveFullDuration(template, input.date, input.program);

  const state = done ? ({ kind: 'done', line: BRIEFING_TEXT.done } as const) : stateOf(input);
  const map = done ? ({ kind: 'none' } as const) : mapOf(input, place, modality, outdoor, today);
  const lowered = loweredOf(input, place);
  const brief = buildSessionBrief(template, input.date, input.program, { modalityKey: place, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });

  const rows: BriefingRow[] = [];
  const watch = watchRow(input, state, place);
  if (watch) rows.push(watch);
  if (outdoor) {
    const weather = weatherRow(input, minutes);
    if (weather) rows.push(weather);
  }
  const fuel = fuelRow(input, minutes, outdoor);
  if (fuel) rows.push(fuel);
  const stretch = stretchRow(template);
  if (stretch) rows.push(stretch);
  // Only outdoors: the places are hills, stairs and paths.
  if (showSpotsFor(template, buildWorkoutPlan(template, input.date, input.program)?.keyTag, place)) {
    rows.push({ id: 'spots', label: BRIEFING_TEXT.spots, line: BRIEFING_TEXT.spotsLine, opens: true });
  }

  const outside = outdoor ? briefingOutside(input, minutes) : undefined;
  // A training can only be ticked off on its own day or later.
  const due = input.date <= today;
  // With a loop the route to the watch is the main button, also when the user fills the training in.
  const rest: { kind: 'manual'; label: string } | { kind: 'none' } =
    state.kind === 'manual' && due ? { kind: 'manual', label: BRIEFING_TEXT.doneButton } : { kind: 'none' };
  const footer: BriefingFooter = map.kind === 'route' ? { kind: 'route', label: watchText.route.label, fallback: rest } : rest;

  return {
    head: headOf(input, brief),
    heart: heartOf(input, brief, place, done),
    state,
    places,
    place,
    placeLine: done ? undefined : placeLineOf(template, place, brief.sportSwitch),
    map,
    rows,
    ...(outside ? { outside } : {}),
    hills: outdoor && !done && !isFlatWay(place),
    stopSignals: modality?.environment === 'rest' ? [] : brief.stopSignals,
    stopBehindButton: brief.stopBehindButton,
    footer,
  };
}

// `place` is the way shown: of a done training the way in the log, not the stored plan.
function loweredOf(input: BriefingInput, place: string | undefined): number | undefined {
  return climbLimit({ asks: input.ascentAsks, templateId: input.template.id, place, sessionId: input.session?.id, date: input.date, today: toISODate(input.now) });
}

function headOf(input: BriefingInput, brief: SessionBrief): BriefingHead {
  const weekday = weekdayShortNL(input.date);
  const day = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1).toLowerCase()} ${formatDateNL(input.date)}`;
  return { eyebrow: brief.headline, purpose: oneSentence(brief.purpose), dayLine: [day, brief.weekLabel].filter(Boolean).join(' · ') };
}

// The log that points at the planned training and has time per heart rate.
function resultOf(input: BriefingInput): { result: ZoneResult; log: SessionLog } | undefined {
  const id = input.session?.id;
  if (!id) return undefined;
  const log = input.logs.find((l) => l.plannedSessionId === id && l.hrTime);
  const h = log ? readHrTime(log.hrTime) : undefined;
  if (!log || !h) return undefined;
  // When the source corrected the totals, the field no longer belongs to this training.
  const { km, minutes } = testTotals(log);
  const result = isStaleHrTime(h, km, minutes) ? undefined : zoneResult(h, input.heartRate);
  return result ? { result, log } : undefined;
}

// With a result the key numbers show what was done, not the plan. testTotals reads a trimmed log the way it counts.
function doneFacts(log: SessionLog, running: boolean): BriefFact[] {
  const { km, minutes } = testTotals(log);
  const facts: BriefFact[] = [{ value: durationLabel(Math.max(1, Math.round(minutes))), label: running ? 'gelopen' : 'gedaan' }];
  if (km >= 0.1) facts.push({ value: formatNumberNL(km, km >= 10 ? 1 : 2), label: 'km' });
  const bpm = log.outdoorData?.avgHeartRate ?? log.cardioData?.avgHeartRate;
  if (bpm && bpm > 0) facts.push({ value: `${Math.round(bpm)}`, label: 'gem. hartslag' });
  return facts;
}

function heartOf(input: BriefingInput, brief: SessionBrief, place: string | undefined, done = false): BriefingHeart {
  const raw = buildWorkoutPlan(input.template, input.date, input.program);
  const plan = raw ? placePlan(raw, input.template.id, place) : undefined;
  const conditioning = plan?.timeline.filter((s) => s.kind !== 'strength') ?? [];
  const zone = conditioning.length === 1 && !conditioning[0].noTarget && !conditioning[0].byTalking ? (conditioning[0].intensity as Intensity) : undefined;
  let facts = zone ? brief.facts.filter((f) => !ZONE_FACT.test(f.value)) : brief.facts;
  // The timeline is what you run and what the watch counts, so the total comes from it and always matches its end.
  const timelineMinutes = plan ? Math.round(plan.timeline.reduce((sum, s) => sum + s.seconds, 0) / 60) : undefined;
  if (timelineMinutes && facts[0]?.label === 'totaal') facts = [{ value: durationLabel(timelineMinutes), label: 'totaal' }, ...facts.slice(1)];
  const sport = (place ? modalitySport(place) : undefined) ?? templateSport(input.template);
  const minutes = timelineMinutes ?? input.session?.plannedMinutes ?? resolveEffectiveFullDuration(input.template, input.date, input.program);
  // The measured pace belongs to zone 2: a recovery run asks for less, and a done training shows what it was.
  const ownPace = zone === 2 && !done ? input.measured : undefined;
  const pace = sport === 'running' ? trainingPace(input.template.id, input.paces, minutes, input.recentPace?.range, input.recentPace?.runs, askedRunClimb(input.template, input.date, input.program, loweredOf(input, place)), ownPace) : {};
  // Only what runs at the easy pace; intervals and tempo keep the pace of the test.
  const easy = sport === 'running' && !done && idHasRole(input.template.id, 'easy_pace') && (!pace.range || pace.range === input.paces?.easy);
  const measured = easy ? ownPace : undefined;
  const paceText = measured ? aroundPace(measured) : pace.range && paceRangeText(pace.range);
  if (paceText) {
    const fact = { value: paceText, label: 'per km' };
    const last = facts.length - 1;
    // A fact of the chosen place ("Geen afdaling") stays, and the pace is added.
    const own = !!placeBrief(input.template.id, place)?.third;
    facts = last >= 1 && !own && !/^[±\d]/.test(facts[last].value) ? [...facts.slice(0, last), fact] : [...facts, fact];
  }
  const aim = easy && zone === 2 ? easyAim(pace.range, measured, input.heartRate) : undefined;
  const outcome = done ? resultOf(input) : undefined;
  const result = outcome?.result;
  return {
    label: sport === 'running' ? BRIEFING_TEXT.run : BRIEFING_TEXT.doing,
    facts: outcome ? doneFacts(outcome.log, sport === 'running') : facts,
    zone,
    ...(zone || result ? { zones: zoneGuide(zone, input.heartRate, input.paces, sport === 'running', done ? undefined : input.measured) } : {}),
    ...(result ? { result } : {}),
    steps: conditioning.length > 1,
    ...(brief.tomorrow ? { tomorrow: brief.tomorrow } : {}),
    ...(pace.note && !outcome ? { paceNote: pace.note } : {}),
    ...(aim ? { aim } : {}),
    ...(plan ? { plan } : {}),
  };
}

// A key number that names the zone or the talk test ("Zone 2", "Praten kan").
export const ZONE_FACT = /^(zone \d|praten kan)/i;

// "Ook goed. Rustig tempo, route met zoveel mogelijk hoogteverschil." When it counts as another sport, that sentence
// is added.
function placeLineOf(template: SessionTemplate, place: string | undefined, sportSwitch: string | undefined): string | undefined {
  // The offer for the flat version already told how, and so do its steps.
  if (!place || isFlatWay(place) || place === resolvePlace(template, undefined)) return undefined;
  const modality = getModality(template.id, place);
  const choice = placeChoices(template.id).find((p) => p.key === place);
  if (!modality || !choice) return undefined;
  // Indoors: how to set the machine, in the app's own words and at most two sentences.
  const belt = modality.environment === 'treadmill' || modality.environment === 'indoor' ? routeStartText.belt[place] : undefined;
  if (belt) return sportSwitch ? `${belt.split(/(?<=\.) /)[0]} ${sportSwitch}` : belt;
  return [`${choice.roleLabel}.`, howWithoutSport(modality.how, sportSwitch), sportSwitch].filter(Boolean).join(' ');
}

// Drops the sentence about the sport when the line already says it ("Dit telt als wandelen, niet als hardlopen.").
export function howWithoutSport(how: string, sportSwitch: string | undefined): string {
  return sportSwitch ? how.replace(/\s*Telt als [^.]*\./g, '').trim() : how;
}

function stateOf(input: Pick<BriefingInput, 'template' | 'session' | 'watchLink' | 'watchSource'>): BriefingState {
  const { template } = input;
  if (!mayAutoTick(template.id) || (input.session && !mayAutoTick(input.session.templateId))) {
    return { kind: 'manual', reason: 'testOrRace', line: template.id === RACE_TEMPLATE_ID ? BRIEFING_TEXT.race : BRIEFING_TEXT.testRun };
  }
  const link = input.watchLink;
  if (!link) return { kind: 'manual', reason: 'unknown' };
  const sport = templateSport(template);
  const byHealth = healthDays(link.health, sport).length > 0;
  if (!link.linked && !byHealth) return { kind: 'manual', reason: 'unlinked' };
  if (!link.autoTick) return { kind: 'manual', reason: 'autoTickOff' };
  if (!link.activities) return { kind: 'manual', reason: 'noActivities' };
  const silence = input.watchSource ? sourceSilence(sourceForSport(input.watchSource, link.health, sport)) : undefined;
  // Only a silence of trainings counts: without morning numbers the watch still ticks off.
  if (silence && silence.kind !== 'mornings') {
    // The sentence speaks of every training, and Health Connect is watched per sport.
    return { kind: 'manual', reason: 'silent', ...(byHealth ? {} : { line: silence.text }) };
  }
  return { kind: 'watch', line: BRIEFING_TEXT.watchTicks, manualLabel: BRIEFING_TEXT.manual };
}

function mapOf(
  input: BriefingInput,
  place: string | undefined,
  modality: ReturnType<typeof getModality>,
  outdoor: boolean,
  today: string,
): BriefingMap {
  if (!outdoor && modality) return { kind: 'place' };
  if (!input.routeOn || isTrekDay(input.leavePeriods, input.date)) return { kind: 'none' };
  if (placeHasRoute(input.template, place)) {
    const lowered = loweredOf(input, place);
    const target = routeTarget({ template: input.template, date: input.date, program: input.program, logs: input.logs, testPace: input.easyPace, bodyKg: input.bodyKg, runOver: input.runOver, raceKm: input.raceKm, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });
    const soon = input.date === today || input.date === addDays(today, 1);
    // A recovery walk has no Briefing (hasBriefing), so that branch of searchesOnOpen is unreachable from here.
    const onOpen = soon && resolveRouteSearch(input.routeSearch) === 'open' && searchesOnOpen(input.template, target, input.walkRoute);
    // Only the kilometres: the climb already stands in the heart card.
    return { kind: 'route', target, line: kmText(target), search: onOpen ? 'open' : 'tap' };
  }
  // On foot outdoors without a loop (stairs down): places nearby. Cycling: nothing.
  const sport = (place ? modalitySport(place) : undefined) ?? templateSport(input.template);
  return sport === 'hiking' ? { kind: 'nearby' } : { kind: 'none' };
}
