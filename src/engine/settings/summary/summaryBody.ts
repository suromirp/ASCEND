// What the rows of Body say.

import { legFactorsOf, pct, resolveLegLearning } from '../../body/legIndexLearning';
import { kgLabel } from '../../../utils/kg';
import { choiceShort } from '../../../data/settingsChoices';
import { coachText } from '../../../text/coach';
import { resolveSleepNeed, sleepPatternOn, sleepProposalsOn } from '../../body/sleepPattern';
import { resolveIntensityCounting } from '../intensitySettings';
import { resolveEasyJudge } from '../../running/easyRunVerdict';
import { resolveHrGapSec } from '../../history/hrTime';
import { heartIsAuto } from '../../body/heartMode';
import { resolveFigure } from '../figureSettings';
import { resolveReentry } from '../../body/reentry';
import { formatDayMonthNL } from '../../../utils/dates';
import type { RowSummary, SettingsFacts } from './summaryTypes';

function weightWords(w: NonNullable<SettingsFacts['weight']>): string {
  const from = w.source === 'macrofactor' ? 'MacroFactor' : w.source === 'health-connect' ? 'Uit Health Connect' : 'Zelf ingevuld';
  return `${from}, ${formatDayMonthNL(w.date)}`;
}

export function bodyRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;

  switch (rowId) {
    case 'bundel-signalen':
      return { sub: 'Vragen, slaap en rustig beginnen' };
    case 'bundel-wat': {
      const n = (s.influences ?? []).filter((e) => e.reasons.length > 0 || e.excludeHeartRate === true).length;
      return n === 0 ? { value: 'Nog niets', dim: true } : { value: `${n} keer` };
    }
    case 'lichaamsgewicht':
      return f.weight
        ? f.weight.trendKg !== undefined
          ? { value: `Trend ${kgLabel(f.weight.trendKg, 1)}`, auto: f.weight.source === 'macrofactor' || f.weight.source === 'health-connect', sub: `Laatste weging ${kgLabel(f.weight.kg, 1)}, ${formatDayMonthNL(f.weight.date)}` }
          : { value: kgLabel(f.weight.kg, 1), auto: f.weight.source === 'macrofactor' || f.weight.source === 'health-connect', sub: weightWords(f.weight) }
        : { value: 'Niet ingevuld', dim: true };
    case 'vetpercentage':
      return { checked: s.showBodyFat !== false };
    case 'gewicht-kaart':
      return { checked: s.weightCard !== false };
    case 'gewicht-eigen':
      return { value: choiceShort('gewichtEigen', s.weightForLoad ?? 'trend') };
    case 'gewicht-periode':
      return { value: choiceShort('gewichtPeriode', s.weightRange ?? '4w') };
    case 'gewichtstrend':
      return { checked: s.weightTrend !== false };
    case 'hartslag': {
      const hr = s.heartRate ?? {};
      if (hr.lthr) return { value: `Drempel ${hr.lthr}`, sub: 'Zones in bpm, zoals op je horloge' };
      if (hr.maxHr) return { value: `Max ${hr.maxHr}`, sub: 'Zones in bpm, zoals op je horloge' };
      return { value: 'Niet ingevuld', dim: true, sub: 'Zonder hartslag alleen zonenummers' };
    }
    case 'blessures':
      return f.activeInjuries > 0 ? { value: `${f.activeInjuries} actief` } : { value: 'Geen', dim: true };
    case 'figuur': {
      const r = resolveFigure(s, f.linkedSex);
      if (r.setting !== 'auto') return { value: choiceShort('figuur', r.setting) };
      return r.source === 'linked'
        ? { value: choiceShort('figuur', r.figure), auto: true, sub: 'Uit je koppeling' }
        : { value: choiceShort('figuur', r.figure), auto: true, sub: `Nog niet gekozen, dus je ziet de ${choiceShort('figuur', r.figure).toLowerCase()}` };
    }
    case 'wat-teken':
      return { checked: s.influenceSign !== false, sub: 'Teken bij een afwijkende hartslag' };
    case 'wat-oorzaak': {
      const cause = s.influenceCause ?? 'patroon';
      return { value: choiceShort('oorzaak', cause), sub: cause === 'uit' ? 'Feiten staan niet in het blad' : cause === 'weet' ? 'Uit weer, horloge en logboek' : 'Uit weer, horloge, logboek en je patroon' };
    }
    case 'wat-overzicht':
      return { checked: s.influenceOverview !== false, sub: 'Wat een reden met je doet' };
    case 'wat-test':
      return { checked: s.influenceTestMove !== false, sub: 'Na een avond die je noteerde' };
    case 'wat-namen':
      return { checked: s.influenceNames !== false, sub: s.influenceNames === false ? 'De uitleg blijft neutraal' : 'Alcohol en wiet staan in de uitleg' };
    case 'wat-vastgelegd': {
      const n = (s.influences ?? []).filter((e) => e.reasons.length > 0 || e.excludeHeartRate === true).length;
      return n === 0 ? { value: 'Nog niets', dim: true } : { value: `${n} keer`, sub: 'Bekijken, wijzigen of wissen' };
    }
    case 'rustiger-instap':
      return { value: choiceShort('rustigerInstap', resolveReentry(s.reentry)) };
    case 'slaap-patroon':
      return { checked: sleepPatternOn(s) };
    case 'slaap-voorstel':
      return { checked: sleepProposalsOn(s), ...(sleepPatternOn(s) ? {} : { dim: true, sub: coachText.settings.sleep.needsPattern }) };
    case 'slaap-genoeg':
      return { value: choiceShort('slaapGenoeg', resolveSleepNeed(s.sleepNeedMinutes)) };
    case 'tempo-stukken':
      return { checked: s.tempoStablePieces !== false };
    case 'eten-onderweg':
      return { checked: s.fuelOnTheGo !== false };
    case 'hartslag-gat':
      return { value: choiceShort('hartslagGat', resolveHrGapSec(s)) };
    case 'intensiteit':
      return { value: choiceShort('intensiteit', resolveIntensityCounting(s)) };
    case 'oordeel-marge':
      return { value: choiceShort('oordeelMarge', resolveEasyJudge(s).marginBpm) };
    case 'zones-na-test':
      return { value: choiceShort('eigenMaximum', heartIsAuto(s, 'lthr') ? 'auto' : 'off') };
    case 'hartslag-eigen-max':
      return { value: choiceShort('eigenMaximum', heartIsAuto(s, 'maxHr') ? 'auto' : 'off') };
    case 'hartslag-bronnen':
      return { value: choiceShort('rustAutomatisch', heartIsAuto(s, 'restingHr') ? 'auto' : 'off') };
    case 'oordeel-zwaarte':
      return { checked: resolveEasyJudge(s).weighFeel, ...(resolveEasyJudge(s).marginBpm === 0 ? { dim: true } : {}) };
    case 'oordeel-drift':
      return { checked: resolveEasyJudge(s).weighDrift, ...(resolveEasyJudge(s).marginBpm === 0 ? { dim: true } : {}) };
    case 'health-connect-gewicht':
      // On, but without the permission for weight yet: the line below says so.
      return s.weightFromHealthConnect !== false && f.healthConnect?.enabled && !f.healthConnect.weightGranted
        ? { checked: true, sub: 'Nog geen toestemming voor gewicht' }
        : { checked: s.weightFromHealthConnect !== false };
    case 'vroeg-ziek':
      return { checked: s.illnessSigns !== false };
    case 'vroeg-ziek-een':
      return { checked: s.illnessSignsOneMorning !== false, ...(s.illnessSigns === false ? { off: true, sub: 'Doet niets zolang Vroeg ziek zien uit staat' } : {}) };
    case 'hitte-tempo':
      return { checked: s.heatPace !== false };
    case 'weekdag-patroon':
      return { checked: s.weekdayPattern !== false };
    case 'luchtkwaliteit':
      return { checked: s.airQuality !== false };
    case 'klimtempo':
      return { checked: s.climbPace !== false };
    case 'beenindex-leert': {
      const shown = legFactorsOf(s).shown;
      return { checked: resolveLegLearning(s.legIndexLearning) === 'aan', ...(shown !== 1 ? { sub: `Eigen factor ${pct(shown)}.` } : {}) };
    }
    case 'beenindex-standaard':
      return {};
    case 'etappetijd-eigen':
      return { checked: s.stageOwnPace !== false };
    case 'tempocurve':
      return { checked: s.paceCurve !== false };
    case 'wennen-warmte':
      return { checked: s.heatAcclimation !== false };
    case 'bergweer':
      return { checked: s.mountainWeather !== false };
    case 'ochtend-voorstel':
      return { checked: s.morningProposal !== false };
    case 'ochtendregel':
      return { checked: s.morningRule !== false };
    default:
      return undefined;
  }
}
