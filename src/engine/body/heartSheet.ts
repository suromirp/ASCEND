// The words of the sheet Hartslag: what your threshold is and how sure, and per number what it rests on. Pure.

import type { AnchorEntry } from '../../models/heartAnchor';
import { thresholdText } from '../../text/threshold';
import { formatDateNL } from '../../utils/dates';
import type { MorningRest } from '../integrations/sourceAnchors';
import { SOURCE_ANCHOR_RULES } from '../integrations/sourceAnchors';
import { currentAnchor, type AnchorSettings } from './heartAnchors';
import { heartIsAuto, type AutoField, type HeartModeSettings } from './heartMode';
import { flatOutMax, maxTooHigh, measuredMaxHr } from './ownMaxHr';
import { combinedLthr, monthsBefore, THRESHOLD_RULES, type EffortEstimate } from './thresholdEstimate';
import { thresholdEfforts, thresholdFinding, type ThresholdArgs } from './thresholdFromRuns';
import type { ThresholdMargin } from './thresholdMargin';
import { MIN_LTHR_CHANGE } from './zoneUpdate';

type Settings = AnchorSettings & HeartModeSettings;

const dayOf = (e: AnchorEntry) => formatDateNL(e.measuredOn ?? e.changedOn);

export interface HeartHead {
  title: string;
  lead: string;
}

/** The first thing you read. A number of beats only when a measurement lies under it. */
export function heartHead(settings: Settings, margin: ThresholdMargin | undefined, basis: readonly { race: boolean; date: string }[] = []): HeartHead {
  const text = thresholdText.heart;
  const hr = settings.heartRate ?? {};
  if (hr.lthr === undefined) return hr.maxHr === undefined ? { title: text.headNone, lead: text.leadNone } : { title: text.headMax(hr.maxHr), lead: text.leadMax };
  const e = currentAnchor(settings, 'lthr');
  const from = !e || e.baseline ? text.from.unknown
    : basis.length > 1 ? (basis.some((b) => b.race) ? text.from.efforts : text.from.tests)(basis.length, formatDateNL(basis[0].date))
    : e.source === 'testloop' ? text.from.test(dayOf(e))
    : e.source === 'wedstrijd' ? text.from.race(dayOf(e))
    : e.source === 'labtest' ? text.from.lab(dayOf(e))
    : e.source === 'eigen logs' ? text.from.runs
    : e.source === 'zelf' ? text.from.typed : text.from.unknown;
  // A number of your own that your last tests agree with.
  const fits = basis.length > 0 && (!e || e.source === 'zelf' || e.source === 'horloge' || e.source === 'intervals.icu');
  return { title: text.head(hr.lthr), lead: `${fits ? text.from.fits(formatDateNL(basis[0].date), basis[0].race) : from} ${heartIsAuto(settings, 'lthr') || margin?.lab ? (margin?.sound ? text.within(margin.margin) : text.rough) : ''}`.trim() };
}

/**
 * The tests and races under the threshold of now, newest first. Also the ones that left the number alone, or a number of
 * your own, because together they point at it.
 */
export function thresholdBasis(args: ThresholdArgs): (EffortEstimate & { race: boolean })[] {
  const { settings, today } = args;
  const value = settings.heartRate?.lthr;
  const e = currentAnchor(settings, 'lthr');
  if (value === undefined || e?.source === 'labtest') return [];
  const fromRun = e?.source === 'testloop' || e?.source === 'wedstrijd';
  const { full, races } = thresholdEfforts(args);
  const day = fromRun ? (e.measuredOn ?? e.changedOn) : '';
  const own = races.find((r) => r.estimate.date === day && !r.proven);
  const latest = full.at(-1);
  const now = latest && latest.date > day && latest.date >= monthsBefore(today, THRESHOLD_RULES.monthsBack) ? combinedLthr(full, latest.date) : undefined;
  const same = now && Math.abs(now.lthr - value) < MIN_LTHR_CHANGE ? now : undefined;
  const used = same?.used ?? (own ? [own.estimate] : fromRun ? (combinedLthr(full, day)?.used ?? []) : []);
  return [...used].reverse().map((u) => ({ ...u, race: races.some((r) => r.estimate === u) }));
}

/** Above that list. "The middle" only when the number really is it: a number of your own can lie a beat or two beside it. */
export function basisTitle(basis: readonly EffortEstimate[], value: number | undefined): string {
  const middle = basis.length > 1 ? combinedLthr([...basis], basis[0].date)?.lthr : undefined;
  return thresholdText.heart.restsOn(middle !== undefined && middle === value ? basis.length : 1);
}

/** The line under the name of a number: who adjusts it, and what it rests on now. */
export function heartRowLine(settings: Settings, field: AutoField, basis: readonly { race: boolean }[]): string {
  const text = thresholdText.heart;
  if (settings.heartRate?.[field] === undefined) return text.unknown;
  if (!heartIsAuto(settings, field)) return text.byHand;
  if (currentAnchor(settings, field)?.source === 'labtest') return text.rowLab;
  return text.rowAuto(rowOrigin(settings, field, basis));
}

function rowOrigin(settings: Settings, field: AutoField, basis: readonly { race: boolean }[]): string {
  const text = thresholdText.heart;
  const e = currentAnchor(settings, field);
  switch (e?.source) {
    case 'testloop':
    case 'wedstrijd':
      if (basis.length === 0) return e.source === 'testloop' ? text.rowTests(1) : text.rowRace;
      if (basis.every((b) => !b.race)) return text.rowTests(basis.length);
      return basis.length === 1 ? text.rowRace : text.rowEfforts(basis.length);
    case 'eigen logs':
      return field === 'lthr' ? text.rowHardRuns : text.rowRuns;
    case 'ochtenden':
      return text.rowMornings;
    case 'intervals.icu':
    case 'horloge':
      return text.rowSource(e.source === 'horloge' ? thresholdText.notice.watch : e.source);
    default:
      return text.rowTyped;
  }
}

/** With "Zelf ingesteld": your runs or mornings point somewhere else now. */
export function noLongerFits(args: Omit<ThresholdArgs, 'settings'> & { settings: Settings & ThresholdArgs['settings'] }, field: AutoField, rest: MorningRest): string | undefined {
  const { settings, logs, options, today } = args;
  const now = settings.heartRate?.[field];
  if (now === undefined || heartIsAuto(settings, field) || currentAnchor(settings, field)?.source === 'labtest') return undefined;
  if (field === 'lthr') {
    const found = thresholdFinding({ ...args, anew: true });
    return found && thresholdText.heart.noLonger(found.value);
  }
  if (field === 'restingHr') return rest.value !== undefined && Math.abs(rest.value - now) >= SOURCE_ANCHOR_RULES.restManualShift ? thresholdText.heart.mornings(rest.days, rest.value) : undefined;
  const measured = measuredMaxHr(logs, today)?.value;
  if (measured !== undefined && measured - now >= SOURCE_ANCHOR_RULES.maxMinRise) return thresholdText.heart.noLonger(measured);
  const top = flatOutMax(logs, options, today, { streams: args.streams, factor: settings.lthrFactor, strapWorn: settings.strapWorn });
  return maxTooHigh(now, top) ? thresholdText.heart.noLonger(top.value) : undefined;
}
