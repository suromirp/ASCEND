// What the rows of the connections say.

import type { HealthConnectErrorKind } from '../../../models/healthConnect';
import { choiceShort } from '../../../data/settingsChoices';
import { resolveStravaTextParts } from '../../integrations/activityText';
import { resolveWatchModel, watchFieldsShown } from '../../integrations/watchFields';
import { resolveWatchBrand } from '../../integrations/watchBrand';
import { zoneBpm } from '../../body/heartRateZones';
import { HR_FALLBACK_TEXT, ownThreshold, resolveCalmRun, resolveWatchHr, resolveWatchHrMode } from '../../integrations/watchHeartRate';
import { watchText } from '../../../text/watch';
import { DEFS } from '../settingsDefs/index';
import { resolveOldRunsMonths } from '../../integrations/oldRunsImport';
import { formatDayMonthNL } from '../../../utils/dates';
import { fetchedWhen } from '../../integrations/healthConnectRound';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { clock, countOn, lastMacroFactorWeight } from './summaryFormat';

// The line below the heart rate on your watch. With the zones of ASCEND: why it stays with the name of the zone, else the
// limit of zone 2; a difference in threshold stands on the row "Drempel gelijk houden" below it. With the zones of
// intervals.icu that row is not there, so the difference of more than 3 beats stands here.
const THRESHOLD_GAP = 3;

function watchHrSub(f: SettingsFacts): string | undefined {
  const s = f.settings;
  const basis = f.watch?.hrBasis;
  const mine = s.heartRate?.lthr;
  const gap = typeof mine === 'number' && typeof basis?.lthr === 'number' && Math.abs(basis.lthr - mine) > THRESHOLD_GAP;
  if (resolveWatchHrMode({ mode: s.watchHeartRate }) === 'intervals' && f.watch?.threshold?.before) return watchText.threshold.left;
  if (resolveWatchHrMode({ mode: s.watchHeartRate }) === 'intervals') return gap ? gapText(basis!.lthr!, mine!) : undefined;
  const plan = resolveWatchHr({ mode: 'ascend' }, s.heartRate, basis);
  if (plan.kind === 'zones' && plan.reason) return HR_FALLBACK_TEXT[plan.reason];
  const z = zoneBpm(2, s.heartRate);
  return z ? `Zone 2: ${z[0]} tot ${z[1]} bpm` : undefined;
}

function gapText(icu: number, mine: number): string {
  return `Drempel: intervals.icu ${icu}, ASCEND ${mine}`;
}

// In the browser dimmed with an explanation and without a switch. In the app a switch, with what the last round said
// below it.
const HEALTH_ERROR_LINE: Record<HealthConnectErrorKind, string> = {
  web: 'Alleen in de Android-app',
  'not-installed': 'Health Connect staat niet op je telefoon',
  'needs-update': 'Health Connect moet worden bijgewerkt',
  denied: 'Geen toestemming meer',
  timeout: 'Geen antwoord, straks opnieuw',
  failed: 'Ophalen lukte niet, straks opnieuw',
};

function healthConnectRow(f: SettingsFacts): RowSummary {
  const h = f.healthConnect;
  if (!h) return { value: 'Even kijken', dim: true };
  if (!h.inApp) return { value: 'Alleen in de app', dim: true, sub: 'Werkt in de Android-app van ASCEND' };
  if (!h.enabled) return { checked: false, sub: 'Trainingen, slaap, rusthartslag, HRV en gewicht' };
  if (h.errorKind) return { checked: true, sub: HEALTH_ERROR_LINE[h.errorKind] };
  if (!h.fetchedAt) return { checked: true, sub: 'Nog niets opgehaald' };
  // Day and time, so a round of last evening does not pass for one of today.
  const when = fetchedWhen(h.fetchedAt, f.today);
  return { checked: true, sub: when ? `Opgehaald ${when}` : 'Opgehaald' };
}

function thresholdSub(f: SettingsFacts): string | undefined {
  const T = watchText.threshold;
  const mine = ownThreshold(f.settings.heartRate);
  const there = f.watch?.hrBasis?.lthr;
  const kept = f.watch?.threshold;
  if (!kept?.keep && kept?.before) return T.left;
  if (mine === undefined) return T.noOwn;
  if (!kept?.keep) return there !== undefined && there !== mine ? T.gap(there, mine) : undefined;
  if (kept.problem) return T.problem[kept.problem];
  if (there !== mine) return T.waiting;
  if (f.watch?.beats === 'off') return T.off;
  return f.watch?.beats === 'ok' ? T.keptChecked(mine) : T.kept(mine);
}

const rowTitleOf = (id: string): string | undefined => DEFS[id] && (DEFS[id].rowTitle ?? DEFS[id].title);

export function connectionsRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;
  const watchOn = f.watch?.linked === true;

  switch (rowId) {
    case 'bundel-horloge-gebruik': {
      const use = f.watch?.use;
      // With Health Connect on, not everything comes from the watch, so the row has another title. Without Garmin
      // there are no details of runs, so four choices.
      const title = f.healthConnect?.enabled ? { title: 'Gebruik van je gegevens' } : {};
      const flags = [use?.activities !== false, use?.sleep !== false, use?.restingHeartRate !== false, use?.hrv !== false];
      if (f.watch?.linked !== true) return { ...title, value: `${countOn(flags)} van 4 aan` };
      return { ...title, value: `${countOn([...flags, use?.details !== false && use?.activities !== false])} van 5 aan` };
    }
    case 'bundel-afvinken': {
      const flags = [f.watch?.autoTick !== false, f.watch?.leads !== false, f.watch?.corrections !== false, s.watchKindCheck !== false];
      return { value: `${countOn(flags)} van 4 aan` };
    }
    case 'bundel-horloge-sturen':
      return f.watch?.sendEnabled ? { value: 'Aan' } : { value: 'Uit', dim: true, ...(f.watch?.threshold?.before ? { sub: watchText.threshold.left } : {}) };
    case 'horloge-merk':
      return { value: choiceShort('horlogeMerk', resolveWatchBrand(s.watchBrand, f.phone?.appleMobile === true)) };
    case 'garmin':
      if (f.watchUnreadable) return { value: 'Niet te lezen', dim: true, sub: 'Probeer het zo opnieuw' };
      // Without intervals.icu this row leads an Android watch to its steps, so it does not carry that name.
      if (!watchOn && resolveWatchBrand(s.watchBrand, f.phone?.appleMobile === true) === 'android') {
        return { title: watchText.brand.androidRow, value: choiceShort('horlogeMerk', 'android'), sub: watchText.brand.androidNote };
      }
      return watchOn
        ? { value: 'Verbonden', dot: 'ok', sub: f.watch?.syncedAt ? `Laatst bijgewerkt om ${clock(f.watch.syncedAt)}` : 'Nog niet opgehaald' }
        : { value: 'Koppelen', sub: 'Trainingen, slaap en hartslag' };
    case 'garmin-trainingen':
      return { checked: f.watch?.use.activities !== false };
    case 'vanzelf-afvinken':
      return { checked: f.watch?.autoTick !== false };
    case 'horloge-leidend':
      return { checked: f.watch?.leads !== false };
    case 'correcties-overnemen':
      return { checked: f.watch?.corrections !== false };
    case 'horloge-details':
      return { checked: f.watch?.use.details !== false };
    case 'slaap':
      return { checked: f.watch?.use.sleep !== false };
    case 'rusthartslag':
      return { checked: f.watch?.use.restingHeartRate !== false };
    case 'hrv':
      return { checked: f.watch?.use.hrv !== false };
    case 'naar-horloge':
      return { checked: !!f.watch?.sendEnabled };
    case 'horloge-voorvoegsel':
      return { value: choiceShort('voorvoegsel', s.watchNamePrefix ?? 'short') };
    case 'horloge-hartslag':
      return { value: choiceShort('hartslagHorloge', resolveWatchHrMode({ mode: s.watchHeartRate })), sub: watchHrSub(f) };
    case 'horloge-drempel':
      return { checked: f.watch?.threshold?.keep === true, sub: thresholdSub(f) };
    case 'horloge-rustige-loop':
      return { checked: resolveCalmRun({ calmRun: s.watchCalmRun }) };
    case 'horloge-eigen-workout':
      return { checked: s.watchPlaceWorkout !== false };
    case 'horloge-wandel-hartslag':
      return { checked: s.watchWalkBpm !== false };
    case 'korte-test-horloge':
      return { checked: s.shortTestWatch !== false };
    case 'horloge-gedaan-weghalen':
      return { checked: s.watchRemoveDone !== false };
    case 'horloge-status':
      return s.showWatchStatus !== false && s.showWatchStatusOnWeek === false
        ? { checked: false, sub: 'Niet op Week' }
        : { checked: s.showWatchStatus !== false && s.showWatchStatusOnWeek !== false };
    case 'horloge-status-week':
      return { checked: s.showWatchStatus !== false && s.showWatchStatusOnWeek !== false };
    case 'macrofactor': {
      // Only the weight from the food app is read, no strength trainings.
      const last = lastMacroFactorWeight(s);
      return last
        ? { title: rowTitleOf('macrofactor'), value: formatDayMonthNL(last) }
        : { title: rowTitleOf('macrofactor'), value: 'Nog niet', dim: true, sub: 'Gewicht uit MacroFactor' };
    }
    case 'macrofactor-gewicht':
      return { checked: s.weightFromMacroFactor !== false };
    case 'datavelden':
      return { checked: watchFieldsShown(s) };
    case 'datavelden-model':
      return { value: resolveWatchModel(s.watchModel).name };
    case 'strava-tekst':
      return { checked: s.stravaText !== false };
    case 'strava-tekst-inhoud':
      return { value: choiceShort('stravaInhoud', resolveStravaTextParts(s.stravaTextParts)) };
    // The row shows how far back; the sheet does the fetching.
    case 'oude-lopen':
    case 'oude-lopen-periode':
      return { value: choiceShort('oudeLopenPeriode', resolveOldRunsMonths(s.oldRunsMonths)) };
    case 'health-connect':
      return healthConnectRow(f);
    case 'horloge-stil':
      return { checked: s.watchSilence !== false };
    case 'horloge-soort':
      return { checked: s.watchKindCheck !== false };
    default:
      return undefined;
  }
}
