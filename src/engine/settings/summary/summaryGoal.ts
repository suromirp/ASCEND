// What the rows of Goals say.

import { kgLabel } from '../../../utils/kg';
import { choiceShort } from '../../../data/settingsChoices';
import { resolveGapMoments } from '../../planning/gapMoments';
import { fromStart } from '../diff/diffBuilders';
import { strengthTrainingOn } from '../../forge/program/strengthTraining';
import { shelterShort, SHELTER_ADVICE } from '../../route/trekShelter';
import { goalTitle } from '../settingsStatus';
import { resolveReadinessWeighting } from '../../goals/raceReadiness';
import { resolveGrowthChoice, resolveLimitMargin } from '../../../data/goalGrowth';
import { resolveDescentClock } from '../../route/descentClock';
import { resolveCalibrationHike } from '../../route/calibrationTrek';
import { resolveGoalWithoutDate } from '../../goals/wishGoal';
import { bootGoalKm } from '../../body/bootBreakIn';
import { budgetText, settingBudget } from '../../week/weekBudget';
import { parseBeginnerStart, resolveBeginnerBuild } from '../../planning/beginnerStart';
import { resolveWaveSettings } from '../../planning/waves';
import { ADVICE_DIRECTION, DIRECTIONS } from '../../../data/directions';
import { formatDayMonthNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { startText } from '../../../text/start';
import { raceTimeText } from '../../goals/raceTimeInput';
import { readSaidRaceTime } from '../../running/saidRaceTime';
import { capitalize } from '../../../utils/capitalize';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { lower, plural } from './summaryFormat';

// What still fits beside the title of a row on the narrowest phone (360 px).
const VALUE_FITS = 16;

export function goalRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;

  switch (rowId) {
    case 'bundel-tochten':
      if (f.treks > 0) return { value: plural(f.treks, 'tocht', 'tochten') };
      // A main goal that is a trek already is one: say that there are no others.
      if (f.goal && f.mainIsTrek) return { value: 'Geen andere', dim: true, sub: `${goalTitle(f.goal.name)} is je doel` };
      return { value: 'Geen tochten', dim: true };
    case 'doelen': {
      // A race has no milestones, so it is never the main goal. It is a goal all the same.
      const goal = f.goal ?? f.raceGoal;
      if (!goal && f.idleWish) return { value: 'Alleen een wens', dim: true, sub: 'Met een datum telt je planning terug' };
      if (!goal) return { value: 'Geen doel', dim: true, sub: 'Een doel geeft je planning een einddatum' };
      // The value shares its line with the title; a longer name goes on its own line below, whole.
      const name = goalTitle(goal.name);
      const date = formatDayMonthNL(goal.date);
      const together = `${name}, ${date}`;
      return together.length <= VALUE_FITS ? { value: together } : { value: date, sub: name };
    }
    case 'programma':
      return f.position
        ? { value: `Week ${f.position.weekInProgram} van ${f.position.totalWeeks}`, sub: `Nu ${capitalize(lower(f.position.phaseName))}, week ${f.position.phaseWeek} van ${f.position.phaseWeeks}` }
        : { value: 'Buiten het programma', dim: true };
    case 'rustige-instap':
      return { value: choiceShort('rustigeInstap', f.calmStartOpen ? 'aan' : 'uit') };
    case 'lange-zondag':
      return { value: choiceShort('langeZondag', s.longSundaySession ?? 'hike') };
    case 'na-hoofddoel':
      return { value: choiceShort('naHoofddoel', s.afterMainGoal ?? 'stop') };
    case 'doel-zonder-datum':
      return { value: choiceShort('doelZonderDatum', resolveGoalWithoutDate(s.goalWithoutDate)) };
    case 'seizoensstrook':
      return { checked: s.showSeasonStrip !== false };
    case 'vaardigheidsdoelen':
      return { checked: s.showSkillGoals !== false };
    case 'slapen-onderweg':
      return { value: shelterShort(f.shelter ?? SHELTER_ADVICE) };
    case 'volgende-tocht':
      return { checked: s.showNextTrek !== false };
    case 'water-per-etappe':
      return { checked: s.showStageWater !== false };
    case 'afdaalklok': {
      const mode = resolveDescentClock(s.descentClock);
      return mode === 'uit' ? { value: 'Uit', dim: true } : { value: choiceShort('afdaalklok', mode) };
    }
    case 'ijktocht': {
      const mode = resolveCalibrationHike(s.calibrationHike);
      return mode === 'uit' ? { value: 'Uit', dim: true } : { value: choiceShort('ijktocht', mode) };
    }
    case 'rust-na-tocht':
      return { value: choiceShort('rustNaTocht', s.trekLegRest ?? 'soft') };
    case 'vrije-dagen':
      return f.vacations > 0 ? { value: `${f.vacations} gepland` } : { value: 'Geen', dim: true };
    case 'reisplanner':
      return f.journeyOpen === undefined ? {} : f.journeyOpen > 0 ? { value: `${f.journeyOpen} open` } : { value: 'Alles af', dim: true };
    case 'bergschoenen': {
      const goal = bootGoalKm(s.bootBreakInKm);
      return { value: `${goal} km`, sub: f.bootKm === undefined ? undefined : `${Math.round(f.bootKm)} van ${goal} km ingelopen` };
    }
    case 'bergschoenen-herinnering':
      return { checked: s.bootBreakInReminder !== false };
    case 'paklijst':
      return f.packKg === undefined ? {} : { value: kgLabel(f.packKg, 2) };
    case 'bundel-zonder-doel': {
      const w = settingBudget(s);
      // With strength training off the budget counts no strength.
      const on = strengthTrainingOn(s);
      const sub = w.id === 'improve' ? (on ? `Eigen weken, ${w.budget.strength}\u00d7 kracht` : 'Eigen weken') : budgetText(w.budget, on);
      return { value: w.chosen ? DIRECTIONS[w.id].label : 'Nog geen richting', dim: !w.chosen, sub };
    }
    case 'golven': {
      const w = resolveWaveSettings(s.waves);
      return { value: `${w.length} weken`, sub: w.lightWeek ? 'Met een lichte week' : 'Zonder lichte week' };
    }
    case 'golf-terugblik':
      return { checked: resolveWaveSettings(s.waves).review };
    case 'beginnersstart':
      // Your answer at the start is your choice, no difference from the advice
      // (engine/settings/settingsDiff.ts#fromStart).
      return { value: choiceShort('beginnersstart', parseBeginnerStart(s.beginnerStart)), ...(fromStart(s, 'beginnerStart') ? { sub: 'Je antwoord bij de start' } : {}) };
    case 'opbouw-start':
      // Without a choice it is the plain build-up until your Akkoord
      // (engine/planning/beginnerStart.ts#resolveBeginnerBuild).
      return s.beginnerBuild === undefined
        ? { value: 'Nog niet gekozen', dim: true, sub: 'Nu: Gewoon, tot je Akkoord geeft' }
        : { value: choiceShort('opbouwStart', resolveBeginnerBuild(s.beginnerBuild)) };
    case 'richting': {
      const w = settingBudget(s);
      return w.chosen ? { value: DIRECTIONS[w.id].label } : { value: 'Nog niet gekozen', dim: true, sub: `Advies: ${DIRECTIONS[ADVICE_DIRECTION].label}` };
    }
    case 'weekbudget': {
      const w = settingBudget(s);
      // The value stays short, so it fits on 360 px with the InfoButton; the strength is on the line below.
      const strength = strengthTrainingOn(s) ? `${w.budget.strength}\u00d7 kracht` : 'Zonder kracht';
      return { value: w.id === 'improve' ? 'Eigen weken' : `${w.budget.minutes} min`, sub: `${strength}, ${w.chosen ? DIRECTIONS[w.id].label : 'advies Fit blijven'}` };
    }
    case 'tijd-bij-start': {
      const said = readSaidRaceTime(s.saidRaceTime);
      return said ? { value: startText.time.setting.value(formatNumberNL(said.km), raceTimeText(said.minutes)) } : {};
    }
    case 'klaar-weging':
      return { value: choiceShort('klaarWeging', resolveReadinessWeighting(s.readinessWeighting)) };
    case 'klaar-groei':
      return { value: choiceShort('klaarGroei', resolveGrowthChoice(s.goalGrowth)) };
    case 'klaar-marge':
      return { value: choiceShort('klaarMarge', resolveLimitMargin(s.limitMargin)) };
    case 'doeltijd-voorstel':
      return { checked: s.proposeTargetTime === true };
    case 'gat-noemen':
      return { value: choiceShort('gatNoemen', resolveGapMoments(s.gapMoments)) };
    case 'racedag':
      return { checked: s.raceDay !== false };
    default:
      return undefined;
  }
}
