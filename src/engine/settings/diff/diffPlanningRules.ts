// Planning, goals and trips.

import { choiceShort } from '../../../data/settingsChoices';
import { bootGoalKm } from '../../body/bootBreakIn';
import { budgetText, resolveWeekBudget, settingBudget } from '../../week/weekBudget';
import { ADVICE_WAVE_LENGTH, resolveWaveSettings, wavesPatch } from '../../planning/waves';
import { resolveSportCounting } from '../../history/sportRole';
import { strengthTrainingOn } from '../../forge/program/strengthTraining';
import { BEGINNER_BUILD_ADVICE, resolveBeginnerBuild, startBuildPatch } from '../../planning/beginnerStart';
import type { AdviceRule } from './diffTypes';
import { onOff, plain, flag, choice, omit } from './diffBuilders';

export const PLANNING_RULES: AdviceRule[] = [
  choice('wijzigingen', 'changeApplyMode', 'wijzigingen'),
  choice('ambitie', 'ambition', 'ambitie', true),
  choice('lange-loop', 'longRunGrowth', 'langeLoopGroei', true),
  choice('aanloop-wedstrijd', 'raceLeadInMode', 'aanloopWedstrijd', true),
  choice('rustdag-doen', 'restDayMode', 'rustdagDoen', true),
  flag('rustdag-schuift', 'restDayFollows'),
  flag('rustdag-ritme', 'restDayRhythm'),
  plain('zware-dingen', 'hardSameDay', false as boolean, (v) => onOff(v === true), { plan: true }),
  // Strength may go off, with a warning. Back to on is a proposal that returns your strength trainings
  // (components/settings/useAdviceReset.tsx).
  {
    id: 'krachttraining', plan: true,
    differs: (s) => !strengthTrainingOn(s),
    value: (s) => onOff(strengthTrainingOn(s)),
    reset: () => ({ strengthTraining: undefined }),
  },
  plain('lange-loop-benen', 'longRunThenLegs', false as boolean, (v) => onOff(v === true), { plan: true }),
  plain('weekendblok', 'weekendBlock', true as boolean, (v) => onOff(v !== false), { plan: true }),
  // Does not change your planning, so it goes back at once.
  choice('sport-voorstel', 'sportRestKeep', 'sportVoorstel'),

  {
    id: 'weekbudget',
    differs: (s) => { const c = resolveWeekBudget(s.weekBudget); return c.minutes !== undefined || c.strength !== undefined || !c.doubleHard; },
    value: (s) => budgetText(settingBudget(s).budget, strengthTrainingOn(s)),
    reset: () => ({ weekBudget: undefined }),
  },
  {
    id: 'golven', plan: true,
    differs: (s) => { const w = resolveWaveSettings(s.waves); return w.length !== ADVICE_WAVE_LENGTH || !w.lightWeek; },
    value: (s) => { const w = resolveWaveSettings(s.waves); return `${w.length} weken${w.lightWeek ? '' : ', zonder lichte week'}`; },
    // The review after a wave has a rule of its own and stays.
    reset: (s) => ({ waves: wavesPatch({ ...resolveWaveSettings(undefined), review: resolveWaveSettings(s.waves).review }) }),
  },
  {
    id: 'golf-terugblik',
    differs: (s) => !resolveWaveSettings(s.waves).review,
    value: (s) => onOff(resolveWaveSettings(s.waves).review),
    reset: (s) => ({ waves: wavesPatch({ ...resolveWaveSettings(s.waves), review: true }) }),
  },
  {
    id: 'sport-vragen',
    differs: (s) => !resolveSportCounting(s.sportCounting).askNew,
    value: (s) => onOff(resolveSportCounting(s.sportCounting).askNew),
    reset: (s) => ({ sportCounting: omit(s.sportCounting, 'askNew') }),
  },
  {
    id: 'sport-zwaarte',
    differs: (s) => !resolveSportCounting(s.sportCounting).askFelt,
    value: (s) => onOff(resolveSportCounting(s.sportCounting).askFelt),
    reset: (s) => ({ sportCounting: omit(s.sportCounting, 'askFelt') }),
  },
  choice('beginnersstart', 'beginnerStart', 'beginnersstart', true),
  // Only a chosen 'gewoon' differs. Without a choice a new phone is on the advice, and a start that already ran stays
  // as it is until an Akkoord (engine/planning/beginnerStart.ts#resolveBeginnerBuild).
  {
    id: 'opbouw-start', plan: true,
    differs: (s) => s.beginnerBuild !== undefined && resolveBeginnerBuild(s.beginnerBuild) !== BEGINNER_BUILD_ADVICE,
    value: (s) => choiceShort('opbouwStart', resolveBeginnerBuild(s.beginnerBuild)),
    reset: () => startBuildPatch(BEGINNER_BUILD_ADVICE),
  },
  choice('lange-zondag', 'longSundaySession', 'langeZondag', true),
  choice('na-hoofddoel', 'afterMainGoal', 'naHoofddoel', true),
  choice('doel-zonder-datum', 'goalWithoutDate', 'doelZonderDatum', true),
  flag('seizoensstrook', 'showSeasonStrip'),
  flag('vaardigheidsdoelen', 'showSkillGoals'),
  flag('volgende-tocht', 'showNextTrek'),
  flag('water-per-etappe', 'showStageWater'),
  choice('rust-na-tocht', 'trekLegRest', 'rustNaTocht', true),
  choice('afdaalklok', 'descentClock', 'afdaalklok'),
  choice('ijktocht', 'calibrationHike', 'ijktocht'),
  choice('vakantie-opzij', 'leaveCrowding', 'vakantieOpzij', true),
  choice('sport-duur', 'sportDurationChange', 'sportDuur', true),
  choice('vakantie-schuiven', 'leaveAround', 'vakantieSchuiven', true),
  choice('zonder-sportschool', 'noGymStrength', 'zonderSportschool'),
  choice('vakantie-achteraf', 'leaveBackfill', 'vakantieAchteraf'),
  flag('feestdagen', 'publicHolidayOffers'),
  choice('feestdagen-land', 'publicHolidayCountry', 'feestdagenLand'),
  {
    id: 'bergschoenen',
    differs: (s) => bootGoalKm(s.bootBreakInKm) !== bootGoalKm(undefined),
    value: (s) => `${bootGoalKm(s.bootBreakInKm)} km`,
    reset: () => ({ bootBreakInKm: undefined }),
  },
  flag('bergschoenen-herinnering', 'bootBreakInReminder'),
];
