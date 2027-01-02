// What the rows of Planning say.

import { trainingDaysText } from '../../../text/trainingDays';
import { isOutOfSight } from '../fixedSettings';
import { holidayCountryLabel, resolveHolidayCountry, resolveHolidayOffers } from '../../week/publicHolidays';
import { resolveSportRestKeep } from '../../history/sportRestOffer';
import { defaultOrder, resolveCardOrder } from '../../today/cardOrder';
import { isDefaultStandingLayout } from '../../goals/standingPage';
import { resolveTestStops } from '../../running/bestEffort';
import { resolveTestRest } from '../../running/testRest';
import { choiceShort } from '../../../data/settingsChoices';
import { resolveLthrFactor, resolveNoStrapTest } from '../../body/thresholdEstimate';
import { strengthTrainingOn } from '../../forge/program/strengthTraining';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { resolveLongRunGrowth } from '../../running/runGrowth';
import { parseSessionCap } from '../../planning/sessionCap';
import { resolveSportCounting } from '../../history/sportRole';
import { sportsRowSummary } from '../../history/sportsScreen';
import { kindAmountSummary, parseKindAmounts } from '../../history/kindAmount';
import { resolveMissedSettings } from '../../week/missedTraining';
import { resolveRaceLeadInMode } from '../../running/raceLeadIn';
import { resolveLeaveBackfill } from '../../week/leave';
import { resolveDropOnTraining } from '../../week/dropOnTraining';
import { resolveWeekAfterChoice } from '../../week/weekKept';
import { resolveWeekFloor } from '../../week/weekFloor';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { WEEKDAYS_SHORT, lower, plural, restDayIndex, trainingDays, weekShapeDays, weekWithoutStrength } from './summaryFormat';

const WEEKDAYS = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];

export function planningRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;

  switch (rowId) {
    // Rows with a sheet: the summary of what is in it.
    case 'bundel-dagen': {
      // The same number as on the overview: the days of your own week go before the days with minutes.
      const n = weekShapeDays(f)?.length ?? trainingDays(f);
      if (n > 0) return { value: plural(n, 'dag', 'dagen'), dim: false, sub: `Rust op ${lower(WEEKDAYS[restDayIndex(f)])}` };
      // No times per day, but a rest day: say what there is.
      return { value: `Rust ${lower(WEEKDAYS_SHORT[restDayIndex(f)])}`, dim: false };
    }
    case 'trainingsdagen': {
      const days = f.trainingDays ?? [];
      const off = WEEKDAYS_SHORT.filter((_, i) => !days.includes(i + 1));
      const text = trainingDaysText.summary;
      return { value: off.length === 0 ? text.every : off.length === 1 ? text.butOne(off[0]) : days.map((d) => WEEKDAYS_SHORT[d - 1]).join(', ') };
    }
    case 'trainingstijd': {
      const n = trainingDays(f);
      return n > 0 ? { value: plural(n, 'dag', 'dagen') } : { value: 'Niet ingesteld', dim: true };
    }
    case 'trainingstijd-telt':
      return { checked: f.timeBudgetOn !== false, sub: f.timeBudgetOn === false ? 'De minuten tellen niet' : 'De minuten per dag tellen mee' };
    case 'tijd-per-training':
      return { value: choiceShort('tijdPerTraining', parseSessionCap(s.sessionCap) ?? 0) };
    case 'rustdag': {
      // A week you chose at the first questions: say so, with its days.
      const days = weekShapeDays(f) ?? [];
      return { value: WEEKDAYS[restDayIndex(f)], ...(days.length > 0 ? { sub: `Eigen week: ${days.map((d) => WEEKDAYS_SHORT[d - 1]).join(', ')}` } : {}) };
    }
    case 'rustdag-doen':
      return { value: s.restDayMode === 'active' ? 'Hersteldag' : 'Rust' };
    case 'meerdere':
      return { value: choiceShort('meerdere', f.pairing) };
    case 'sporten':
      return sportsRowSummary(s);
    case 'hoeveel-per-soort': {
      const r = kindAmountSummary(parseKindAmounts(s.kindAmount).value);
      return r.sub ? { value: r.value, sub: r.sub } : { value: r.value, auto: true };
    }
    case 'wijzigingen':
      return { value: choiceShort('wijzigingen', s.changeApplyMode ?? 'auto_small') };
    case 'ambitie': {
      const label = choiceShort('ambitie', f.ambition.effective);
      return { value: f.ambition.chosen !== f.ambition.effective ? `${label}, tijdelijk` : label };
    }
    case 'lange-loop':
      return { value: choiceShort('langeLoopGroei', resolveLongRunGrowth(s.longRunGrowth)) };
    case 'aanloop-wedstrijd':
      return { value: choiceShort('aanloopWedstrijd', resolveRaceLeadInMode(s.raceLeadInMode)) };
    case 'zware-dingen':
      return { checked: !!s.hardSameDay, sub: 'Op één dag, eerst de loop' };
    case 'weekendblok':
      return { checked: s.weekendBlock !== false, sub: s.weekendBlock === false ? '48 uur ertussen' : 'Heuvels en lange duurloop achter elkaar' };
    case 'lange-loop-benen':
      return { checked: !!s.longRunThenLegs, sub: s.longRunThenLegs ? 'Een dag ertussen is genoeg' : '48 uur ertussen' };
    case 'vakantie-schuiven':
      return { value: choiceShort('vakantieSchuiven', s.leaveAround ?? 'wide') };
    case 'vakantie-opzij':
      return { value: choiceShort('vakantieOpzij', s.leaveCrowding ?? 'drop') };
    case 'vakantie-achteraf':
      return { value: choiceShort('vakantieAchteraf', resolveLeaveBackfill(s.leaveBackfill)) };
    case 'feestdagen':
      return { checked: resolveHolidayOffers(s.publicHolidayOffers) };
    case 'feestdagen-land':
      return { value: holidayCountryLabel(resolveHolidayCountry(s.publicHolidayCountry)) };
    case 'bundel-vakantie':
      return {
        ...(isOutOfSight('vakantie-schuiven', s) ? {} : { value: choiceShort('vakantieSchuiven', s.leaveAround ?? 'wide') }),
        ...(isOutOfSight('vakantie-achteraf', s) ? {} : { sub: resolveLeaveBackfill(s.leaveBackfill) === 'off' ? 'Niet achteraf' : `Achteraf tot ${choiceShort('vakantieAchteraf', resolveLeaveBackfill(s.leaveBackfill))} terug` }),
      };
    case 'zonder-sportschool':
      return { value: choiceShort('zonderSportschool', s.noGymStrength ?? 'bodyweight') };
    case 'krachttraining':
      // Off is a choice with a warning: say what your week then has.
      if (!strengthTrainingOn(s)) return { checked: false, sub: 'Alleen lopen en rust' };
      // Someone who chose no strength training at the start has a week without a strength day: turning it on brings
      // nothing back, and the row says so.
      if (weekWithoutStrength(s)) return { checked: true, sub: 'Je week heeft geen krachtdag' };
      return { checked: true };
    // The row only names the rest; the other choices about a test are in the sheet.
    case 'bundel-testloop':
      return { value: `${choiceShort('testRust', resolveTestRest(s.testRest))} rust` };
    case 'test-rust':
      return { value: choiceShort('testRust', resolveTestRest(s.testRest)) };
    case 'test-stilstaan':
      return { value: choiceShort('testStilstaan', resolveTestStops(s.testStops)) };
    case 'drempel-uit-test':
      return { value: choiceShort('drempelUitTest', resolveLthrFactor(s.lthrFactor)) };
    case 'test-zonder-band':
      return { value: choiceShort('testZonderBand', resolveNoStrapTest(s.noStrapTest)) };
    case 'twijfeltest':
      return { checked: s.askDoubtTest !== false, sub: 'Bij een test die ver afwijkt' };
    case 'nieuwe-test':
      return { checked: s.newTestOnStops !== false };
    case 'test-oud':
      return { checked: s.testWhenOld !== false };
    case 'bundel-niet-doorgegaan': {
      const m = resolveMissedSettings(s);
      if (m.choice === 'off') return { value: 'Niets doen', dim: true };
      return { value: `${choiceShort('nietDoorgegaan', m.choice)} na ${choiceShort('nietDoorgegaanDagen', m.days)}` };
    }
    case 'niet-doorgegaan':
      return { value: choiceShort('nietDoorgegaan', resolveMissedSettings(s).choice) };
    case 'niet-doorgegaan-dagen':
      return { value: choiceShort('nietDoorgegaanDagen', resolveMissedSettings(s).days) };
    case 'log-koppelen':
      return { checked: resolveMissedSettings(s).link };
    case 'samenvoegen':
      return { checked: resolveStrengthSettings(s.strengthModel).mergeMissed };
    case 'bijvullen':
      return { checked: resolveStrengthSettings(s.strengthModel).topUpMissed };
    case 'bijvullen-extra':
      return { value: choiceShort('bijvullenExtra', resolveStrengthSettings(s.strengthModel).topUpExtra) };
    case 'bijvullen-boven':
      return { value: choiceShort('bijvullenBoven', resolveStrengthSettings(s.strengthModel).topUpAbove) };
    case 'oefening-terug':
      return { value: choiceShort('oefeningTerug', resolveStrengthSettings(s.strengthModel).leftOutMode) };
    case 'bundel-sporten-tellen':
      return {
        value: choiceShort('sportRust', resolveSportCounting(s.sportCounting).rest),
        ...(resolveSportRestKeep(s.sportRestKeep) === 'vanzelf' ? { sub: 'Voorstel vervalt vanzelf' } : {}),
      };
    case 'sport-vragen':
      return { checked: resolveSportCounting(s.sportCounting).askNew };
    case 'sport-zwaarte':
      return { checked: resolveSportCounting(s.sportCounting).askFelt };
    case 'sport-rust':
      return { value: choiceShort('sportRust', resolveSportCounting(s.sportCounting).rest) };
    case 'sport-voorstel':
      return { value: choiceShort('sportVoorstel', resolveSportRestKeep(s.sportRestKeep)) };
    case 'rustdag-terug':
      return { checked: s.restDayBack !== false };
    case 'rustdag-schuift':
      return { checked: s.restDayFollows !== false };
    case 'rustdag-ritme':
      return { checked: s.restDayRhythm !== false };
    case 'week-vol':
      return { checked: s.fullWeekAsk !== false };
    case 'belangrijkste-kracht':
      return { value: choiceShort('belangrijksteKracht', resolveWeekFloor(s).strength) };
    case 'belangrijkste-lang':
      return { checked: resolveWeekFloor(s).long };
    case 'bundel-weekmelding':
      // Only what has a row in the sheet (fixedSettings.ts).
      return { value: isOutOfSight('week-na-keuze', s) ? choiceShort('belangrijksteKracht', resolveWeekFloor(s).strength) : choiceShort('weekNaKeuze', resolveWeekAfterChoice(s)) };
    case 'week-na-keuze':
      return { value: choiceShort('weekNaKeuze', resolveWeekAfterChoice(s)) };
    case 'sport-duur':
      return { value: choiceShort('sportDuur', s.sportDurationChange ?? 'propose') };
    case 'weekvoorstel':
      return { checked: s.weekFixProposal !== false };
    case 'volgorde-stand':
      return { value: isDefaultStandingLayout(resolveCardOrder('stand', s.cardOrder), defaultOrder('stand')) ? 'Standaard' : 'Eigen volgorde' };
    case 'bundel-slepen':
      return s.dragWeek === false ? { value: 'Uit', dim: true } : { value: `Aan, ${choiceShort('loslaten', resolveDropOnTraining(s)).toLowerCase()}` };
    case 'slepen-week':
      return { checked: s.dragWeek !== false };
    case 'loslaten-training':
      return { value: choiceShort('loslaten', resolveDropOnTraining(s)) };
    case 'instap-rustdag':
      return { checked: s.reentryCatchUp !== false };
    case 'test-klaar-melden':
      return { checked: s.testReadyLine !== false, sub: 'Als er iets mist voor je test' };
    case 'korte-test':
      return { checked: s.shortTest !== false };
    default:
      return undefined;
  }
}
