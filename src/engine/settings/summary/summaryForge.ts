// What the rows of Forge say.

import { kgLabel } from '../../../utils/kg';
import { choiceShort } from '../../../data/settingsChoices';
import { countDifferences } from '../settingsDiff';
import { levelModeLabel } from '../../forge/program/levelParts';
import { levelEntry, levelLabel, resolveLevelMode } from '../../forge/program/strengthLevel';
import { cleanLevelHistory } from '../../forge/program/strengthSettings/levelHistory';
import { LIGHT_PLAN_OFF } from '../../forge/program/strengthSettings/forgePlan';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { allProfiles, exerciseAddOnCount, formatAddOns, machineListCount } from '../../forge/exercises/machineWeights';
import { MIN_LOGS_TO_LEARN } from '../../history/durationLearning';
import { rackSpan } from '../../forge/exercises/gymProfileEdit';
import { resolveExerciseArt, resolveGuideOpen } from '../exerciseArtSettings';
import { swipeDeleteOn } from '../../forge/session/forgeRows';
import { resolveForgeLayout } from '../../forge/session/forgeLayout';
import { resolveForgeLogView } from '../../forge/session/forgeLog/forgeLogLines';
import { resolveBreakAsk, resolveLeftAfter } from '../../forge/session/forgeSession';
import { resolveTimeCap } from '../../forge/session/forgeTimeCap';
import { calisthenicsTrainings } from '../../planning/trainingStyle';
import { strengthStartText } from '../../../text/strengthStart';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { listNL, num, plural } from './summaryFormat';
import { phoneText } from '../../../text/phone';

function durationsValue(f: SettingsFacts): { value: string; auto: boolean } | undefined {
  const minutes = f.strengthDurations.map((d) => d.minutes);
  if (minutes.length === 0) return undefined;
  const lo = Math.min(...minutes);
  const hi = Math.max(...minutes);
  return { value: lo === hi ? `${lo} min` : `${lo} tot ${hi} min`, auto: f.strengthDurations.some((d) => d.source === 'learned') };
}

function listWeights(list: number[]): string {
  return list.length <= 3 ? `${listNL(list.map((n) => num(n)))} kg` : `${list.length} stangen`;
}

// The settings of a bundle that count for its summary. Each id is in that sheet (settingsSummary.test.ts), but not
// every setting of the sheet counts.
export const BUNDLE_MODEL = ['forge-rekent-mee', 'forge-sets', 'forge-vermoeidheid', 'forge-gelaten-doel', 'forge-tussen-oefeningen', 'forge-pauze', 'forge-bereik', 'forge-schatting', 'forge-leren', 'forge-plekken', 'forge-sets-per-training', 'forge-benen-sparen', 'forge-minder-nadruk', 'forge-herhalingen-doel', 'forge-lichte-week-max', 'forge-lichte-week-sets', 'forge-rustig-terug-dagen', 'forge-opbouw-stap', 'forge-niveau', 'forge-rustig-begin', 'forge-niveau-stand', 'forge-inkorten'];
export const BUNDLE_FILL = ['forge-onderbreking', 'forge-concept', 'forge-rir-vooraf', 'forge-doorvoeren', 'forge-opwarmset-later'];

const adviceOrCount = (ids: string[], s: SettingsFacts['settings']): RowSummary => {
  const n = countDifferences(ids, s);
  return n === 0 ? { value: 'Advies' } : { value: `${n} aangepast` };
};

// Where the duration of a training comes from.
export function durationNote(source: 'learned' | 'estimate' | 'default', basedOn: number, usable: number): string {
  if (source === 'learned') return `Uit ${plural(basedOn, 'training', 'trainingen')}`;
  if (source === 'estimate') return 'Jouw schatting';
  const missing = Math.max(1, MIN_LOGS_TO_LEARN - usable);
  return `Standaard, nog ${plural(missing, 'training', 'trainingen')}`;
}

// A stored "Alleen trillen" on a phone without vibration: the rest ends in silence, so the row says it.
function silentRest(f: SettingsFacts, alert: string): { sub?: string } {
  return f.phone?.vibrates === false && alert === 'vibrate' ? { sub: phoneText.silentRest } : {};
}

export function forgeRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;
  const forge = resolveStrengthSettings(s.strengthModel);

  switch (rowId) {
    case 'bundel-sportschool':
      return { value: forge.profile.name, sub: `${plural(forge.profile.barsKg.length, 'stang', 'stangen')}, ${plural(forge.profile.platesKg.length, 'schijf', 'schijven')}` };
    case 'bundel-weergave':
      return { value: choiceShort('forgeVergelijken', forge.compareWeeks) };
    case 'bundel-rusttimer':
      return forge.restAuto ? { value: choiceShort('restsignaal', forge.restAlert), ...silentRest(f, forge.restAlert) } : { value: 'Uit', dim: true };
    case 'bundel-rekenmodel':
      return adviceOrCount(BUNDLE_MODEL, s);
    case 'bundel-invullen':
      return adviceOrCount(BUNDLE_FILL, s);
    case 'forge':
      return { checked: forge.enabled };
    case 'forge-open':
      return {};
    case 'trainingsduur': {
      const d = durationsValue(f);
      return d ? { value: d.value, auto: d.auto } : { dim: true };
    }
    case 'forge-volgorde':
      return { value: choiceShort('volgorde', forge.progression) };
    case 'forge-sets':
      return { value: choiceShort('werksets', forge.workSets) };
    case 'forge-opwarmen':
      return { value: choiceShort('opwarmen', forge.warmup) };
    case 'forge-opwarmbereik':
      return { value: choiceShort('opwarmbereik', forge.warmupScope) };
    case 'forge-opwarmset-later':
      return { checked: forge.warmupMuted, sub: forge.warmupScope === 'exercise' ? 'Niets te dempen bij Per oefening' : 'Gedempt, met één zin waarom' };
    case 'forge-bereik':
      return { checked: forge.widenRange, sub: 'Bij toestellen met grote stappen' };
    case 'forge-marge':
      return { value: choiceShort('sportschoolMarge', forge.gymMarginPct as 0 | 5 | 10 | 15 | 20) };
    case 'forge-schatting':
      return { value: choiceShort('schatting', forge.estimateUpTo) };
    case 'forge-rust':
      return { checked: forge.restAuto };
    case 'forge-rusttijd':
      return { value: choiceShort('rusttijd', forge.restLength) };
    case 'forge-rust-wissel':
      return { value: choiceShort('rustWissel', forge.restSwitch) };
    case 'forge-signaal':
      return { value: choiceShort('restsignaal', forge.restAlert), ...silentRest(f, forge.restAlert) };
    case 'forge-geluid':
      // With only vibration the sound still decides the rhythm (engine/settings/restVibration.ts), so the row stays
      // with a fact below it.
      return { value: choiceShort('rustgeluid', forge.restSound), ...(forge.restAlert === 'vibrate' ? { sub: f.phone?.vibrates === false ? phoneText.noVibration : 'Je voelt alleen het ritme' } : {}) };
    case 'forge-volume':
      // Without sound the volume has no use: the row stays, dimmed, with the reason.
      return forge.restAlert === 'vibrate'
        ? { value: choiceShort('rustvolume', forge.restVolume), dim: true, sub: 'Je koos alleen trillen' }
        : { value: choiceShort('rustvolume', forge.restVolume) };
    case 'forge-vooraf':
      return { checked: forge.restPreTick, sub: forge.restAlert !== 'vibrate' ? 'Een tik, 10 seconden vooraf' : f.phone?.vibrates === false ? phoneText.noVibration : 'Een korte stoot, 10 seconden vooraf' };
    case 'forge-oefening-klank':
      return { checked: forge.restNextExercise, sub: forge.restAlert !== 'vibrate' ? 'Twee keer, de tweede lager' : f.phone?.vibrates === false ? phoneText.noVibration : 'Het ritme twee keer' };
    case 'forge-scherm':
      return { checked: forge.keepScreenOn, ...(f.phone?.staysAwake === false ? { sub: phoneText.cannotStayAwake } : {}) };
    case 'forge-bijsturen':
      return { checked: forge.adjustLive };
    case 'forge-zwaarder':
      return { value: choiceShort('zwaarder', forge.heavierMode), dim: forge.heavierMode === 'uit' };
    case 'forge-spotter':
      return { checked: forge.noSpotter };
    case 'forge-bergspieren-aan':
      return { checked: forge.mountainMuscles };
    case 'forge-enkel':
      return { checked: forge.mountainBalance };
    case 'spotterrek':
      return { checked: !!forge.profile.spotterRack };
    case 'opwarm-gereedschap':
      return { value: forge.profile.warmupGear?.includes('band') ? 'Met elastiek' : 'Zonder elastiek' };
    case 'opwarm-timer':
      return { value: choiceShort('opwarmTimer', forge.warmupTimer), dim: forge.warmupTimer === 'uit' };
    case 'forge-rir-vooraf':
      return { value: choiceShort('rirVooraf', forge.rirPrefill) };
    case 'forge-doorvoeren':
      return { value: choiceShort('doorvoeren', forge.carryMode) };
    case 'forge-1rm':
      return { checked: forge.showOneRm };
    case 'forge-weergave':
      return { value: choiceShort('forgeWeergave', forge.oneRmView) };
    case 'forge-vergelijken':
      return { value: choiceShort('forgeVergelijken', forge.compareWeeks) };
    case 'forge-volgorde-lijst':
      return { value: choiceShort('forgeVolgorde', forge.listSort) };
    case 'forge-woorden':
      return { value: choiceShort('forgeWoorden', forge.words) };
    case 'forge-extras':
      return { checked: forge.showExtras };
    case 'forge-lijntjes':
      return { checked: forge.showTrendLines };
    case 'forge-leren':
      return { value: choiceShort('forgeLeren', forge.stackWeights) };
    case 'forge-vermoeidheid':
      return { value: choiceShort('vermoeidheid', forge.fatigue) };
    case 'forge-pauze':
      return { checked: forge.lighterAfterBreak };
    case 'forge-plekken':
      return { value: choiceShort('plekkenNadruk', forge.focusPlaces) };
    case 'forge-sets-per-training':
      return { value: choiceShort('setsPerTraining', forge.setsPerSession) };
    case 'forge-benen-sparen':
      return { checked: forge.spareLegs };
    case 'forge-lichte-week':
      return { checked: forge.lightWeek };
    case 'forge-lichte-week-max':
      return { value: choiceShort('lichteWeekMax', forge.lightWeekMax) };
    case 'forge-lichte-week-sets':
      return { value: choiceShort('lichteWeekSets', forge.lightWeekSets) };
    case 'forge-lichte-week-plan':
      return { checked: !!forge.lightWithPlan && forge.lightWithPlan !== LIGHT_PLAN_OFF };
    case 'forge-rustig-terug':
      return { checked: forge.restartAfterBreak };
    case 'forge-rustig-terug-dagen':
      return { value: choiceShort('rustigTerugDagen', forge.restartDays) };
    case 'forge-afwisseling':
      return { checked: forge.blockVariety };
    case 'forge-opbouw':
      return { checked: forge.rampOn };
    case 'forge-opbouw-stap':
      return { value: choiceShort('opbouwStap', forge.rampStep) };
    case 'forge-minder-nadruk':
      return { checked: forge.fewerPlacesWhenRunning };
    case 'forge-herhalingen-doel':
      return { checked: forge.repsFollowAim };
    case 'forge-niveau-stand':
      return { value: levelModeLabel(resolveLevelMode(s.strengthModel?.levelMode)) };
    case 'forge-niveau': {
      // Without a line the app assumes it from your trainings (engine/forge/program/strengthLevel.ts#assumedLevel).
      const entry = levelEntry(cleanLevelHistory(s.strengthModel?.levelHistory));
      return { value: entry ? levelLabel(entry.level) : 'Uit je trainingen' };
    }
    case 'forge-rekent-mee':
      return { checked: forge.reckon };
    case 'forge-afvinken-doel':
      return { checked: forge.assumedCounts };
    case 'forge-gelaten-doel':
      return { checked: forge.leftCounts };
    case 'forge-tussen-oefeningen':
      return { checked: forge.crossFatigue };
    case 'standen-onthouden':
      return { checked: forge.learnStands };
    case 'forge-dumbbells':
      return { value: choiceShort('dumbbellLog', forge.dumbbellLog) };
    case 'forge-schijven':
      return { checked: forge.showPlates };
    case 'forge-rir-snel':
      return { value: choiceShort('rirSnel', forge.quickRirMode), dim: forge.quickRirMode === 'uit' };
    case 'forge-stappen':
      return { checked: forge.ladderRow };
    case 'forge-netjes':
      return { checked: forge.askClean };
    case 'forge-band':
      return { checked: forge.askBand };
    case 'forge-stapvoorstel':
      return { checked: forge.stepProposal };
    case 'forge-ijkset':
      return { value: choiceShort('ijkset', forge.calibrationMode), dim: forge.calibrationMode === 'uit' };
    case 'forge-slim':
      return { value: choiceShort('forgeModus', forge.forgeMode) };
    case 'forge-rustig-begin':
      return { value: f.strengthStart?.value ?? strengthStartText.setting.off, dim: f.strengthStart?.off !== false };
    case 'forge-doel':
      return { value: choiceShort('krachtDoel', forge.strengthAim) };
    case 'forge-niet-past':
      return { value: choiceShort('alsHetNietPast', forge.forgeWhenStuck) };
    case 'forge-inkorten':
      return { value: choiceShort('volgordeInkorten', forge.forgeTrimOrder) };
    case 'forge-samenvoegen-grens':
      return { value: choiceShort('samenvoegenGrens', forge.mergeCap) };
    case 'forge-kent-je':
      return { checked: forge.knowsYou };
    case 'forge-soort': {
      // Derived from the steps in your trainings (engine/planning/trainingStyle.ts); without a choice everything is
      // strength.
      const n = calisthenicsTrainings(s.strengthModel, f.templates, f.today);
      return n === 0 ? { value: 'Alles kracht', dim: true } : { value: `${plural(n, 'training', 'trainingen')} met calisthenics` };
    }
    case 'stangen':
      return { value: listWeights(forge.profile.barsKg) };
    case 'schijven':
      return { value: `${num(Math.min(...forge.profile.platesKg))} tot ${kgLabel(Math.max(...forge.profile.platesKg), 2)}` };
    case 'dumbbells':
      return { value: rackSpan(forge.profile.dumbbells) };
    case 'kabels':
      return { value: `Per ${kgLabel(forge.profile.stackStepKg, 2)}` };
    case 'gym-profiel':
      return { value: forge.profile.name };
    case 'toestelgewichten': {
      const n = machineListCount(forge.profile);
      const gyms = allProfiles(s.strengthModel).length;
      return { value: n > 0 ? plural(n, 'toestel', 'toestellen') : 'Geen', ...(n === 0 ? { dim: true } : {}), ...(gyms > 1 ? { sub: `Voor ${forge.profile.name}` } : {}) };
    }
    case 'tussengewichten': {
      const own = exerciseAddOnCount(forge.profile);
      const list = forge.profile.addOnKg;
      return { value: formatAddOns(list), ...(!list || list.length === 0 ? { dim: true } : {}), ...(own > 0 ? { sub: `${plural(own, 'toestel', 'toestellen')} anders` } : {}) };
    }
    case 'forge-verloop':
      return { value: choiceShort('forgeVerloop', resolveForgeLogView(s)) };
    case 'forge-oefeningen':
      return { value: choiceShort('forgeOefeningen', resolveForgeLayout(s)) };
    case 'forge-tijdsgrens': {
      // Both values in one row, or what is off.
      const cap = resolveTimeCap(s);
      // 0 is the advice: show it, do not shorten.
      if (cap.strength === 0 && cap.legs === 0) return { value: 'Niet inkorten' };
      if (cap.strength === 0) return { value: `${cap.legs} min`, sub: 'Alleen een beendag' };
      if (cap.legs === 0) return { value: `${cap.strength} min`, sub: 'Niet op een beendag' };
      return { value: `${cap.strength} en ${cap.legs} min`, sub: 'Kracht en beendag' };
    }
    case 'forge-grens-kracht':
      return { value: choiceShort('grensKracht', resolveTimeCap(s).strength) };
    case 'forge-grens-been':
      return { value: choiceShort('grensBeen', resolveTimeCap(s).legs) };
    case 'forge-onderbreking':
      return { value: choiceShort('forgeOnderbreking', resolveBreakAsk(s)), dim: resolveBreakAsk(s) === 0 };
    case 'forge-concept':
      return { value: choiceShort('forgeConcept', resolveLeftAfter(s)) };
    case 'forge-vegen':
      return { checked: swipeDeleteOn(s) };
    case 'forge-uitleg-open':
      return { checked: resolveGuideOpen(s) };
    case 'forge-plaatjes':
      return { value: choiceShort('plaatjes', resolveExerciseArt(s)) };
    default:
      return undefined;
  }
}
