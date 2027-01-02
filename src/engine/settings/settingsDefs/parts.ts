// The conditions that settings share. What belongs to another setting does not exist while that one is off: hidden,
// not greyed out. A definition names its conditions in `showWhen`, in order; the first one that fails says why the row
// is not there and which setting solves it.

import { legFactorsOf } from '../../body/legIndexLearning';
import type { AppSettings } from '../../../storage/core/database';
import { resolveOverviews } from '../overviewSettings';
import { resolveRunInsight } from '../../running/runInsightSettings';
import { resolveSky } from '../skySettings';
import { resolveLegEase } from '../legEaseSettings';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { hasMacroFactorWeight } from '../../body/bodyWeight';
import { strengthStartText } from '../../../text/strengthStart';
import { ladderText } from '../../../text/ladder';
import { startText } from '../../../text/start';
import { readSaidRaceTime } from '../../running/saidRaceTime';
import { leftOutText } from '../../../text/leftOut';
import { resolveWatchHrMode } from '../../integrations/watchHeartRate';
import type { Blocker, ChoiceDef } from './types';
import { watchText } from '../../../text/watch';
import { creatineText } from '../../../text/creatine';
import { heartStrapText } from '../../../text/heartStrap';
import { offlineText } from '../../../text/offline';
import { phoneText } from '../../../text/phone';
import { goalsText } from '../../../text/goals';

const strength = (s: AppSettings) => resolveStrengthSettings(s.strengthModel);

// False hides the settings of the strength block about emphasis and reps; the definitions and values stay.
export const PHASE3_SETTINGS_SHOWN = true;

// False hides the row with your strength level; the definition and its value stay.
export const PHASE4_SETTINGS_SHOWN = true;

export const B = {
  phase3: { ok: () => PHASE3_SETTINGS_SHOWN, reason: 'Zichtbaar zodra het Krachtblok ze gebruikt', parent: 'forge' },
  phase4: { ok: () => PHASE4_SETTINGS_SHOWN, reason: 'Komt met een volgende versie van Forge', parent: 'forge' },
  forge: { ok: (s) => strength(s).enabled, reason: 'Zichtbaar zodra Kracht meerekenen aan staat', parent: 'forge' },
  oneRm: { ok: (s) => strength(s).showOneRm, reason: 'Zichtbaar zodra Geschatte 1RM tonen aan staat', parent: 'forge-1rm' },
  ladderRow: { ok: (s) => strength(s).ladderRow, reason: 'Zichtbaar zodra Stappen bij calisthenics aan staat', parent: 'forge-stappen' },
  mountain: { ok: (s) => strength(s).mountainMuscles, reason: 'Zichtbaar zodra Spieren voor de berg aan staat', parent: 'forge-bergspieren-aan' },
  restAuto: { ok: (s) => strength(s).restAuto, reason: 'Zichtbaar zodra de rusttimer aan staat', parent: 'forge-rust' },
  restAlert: { ok: (s) => strength(s).restAlert !== 'off', reason: 'Zichtbaar zodra de rusttimer een signaal geeft', parent: 'forge-signaal' },
  // MacroFactor only gives weight, so this switch depends on the weight itself.
  mfWeight: { ok: (s) => hasMacroFactorWeight(s.weightEntries), reason: 'Zichtbaar zodra je gewicht uit MacroFactor hebt ingelezen', parent: 'macrofactor' },
  garmin: { ok: (_s, c) => c.garmin, reason: 'Zichtbaar zodra je horloge is gekoppeld', parent: 'garmin' },
  garminWatch: { ok: (_s, c) => c.garminWatch, reason: watchText.brand.onlyGarmin, parent: 'horloge-merk' },
  androidPhone: { ok: (_s, c) => c.androidPhone, reason: watchText.brand.onlyAndroid, parent: 'garmin' },
  strap: { ok: (_s, c) => c.strap === true, reason: heartStrapText.visibleWhen, parent: 'toestemmingen' },
  offline: { ok: (_s, c) => c.offline === true, reason: offlineText.visibleWhen, parent: 'toestemmingen' },
  route: { ok: (s) => s.routeProposal !== false, reason: 'Zichtbaar zodra Route voorstellen aan staat', parent: 'route-voorstel' },
  rideAdvice: { ok: (s) => s.routeDriveFactor !== 'never', reason: 'Zichtbaar zodra de app de rit kan adviseren', parent: 'rijden-advies' },
  watchFields: { ok: (s) => s.watchFieldsShown !== false, reason: 'Zichtbaar zodra Datavelden voor je horloge aan staat', parent: 'datavelden' },
  strava: { ok: (s) => s.stravaText !== false, reason: 'Zichtbaar zodra Tekst voor Strava aan staat', parent: 'strava-tekst' },
  hc: { ok: (_s, c) => c.healthConnect, reason: 'Zichtbaar zodra Health Connect aan staat', parent: 'health-connect' },
  // Sleep, resting heart rate, HRV and trainings come from Garmin or Health Connect: the choices hold for both.
  watchData: { ok: (_s, c) => c.garmin || c.healthConnect, reason: 'Zichtbaar zodra je horloge is gekoppeld of Health Connect aan staat', parent: 'garmin' },
  activities: { ok: (_s, c) => c.activities, reason: 'Zichtbaar zodra Trainingen van je horloge aan staat', parent: 'garmin-trainingen' },
  send: { ok: (_s, c) => c.sendToWatch, reason: 'Zichtbaar zodra Trainingen naar je horloge aan staat', parent: 'naar-horloge' },
  ascendHr: { ok: (s) => resolveWatchHrMode({ mode: s.watchHeartRate }) !== 'intervals', reason: 'Zichtbaar zodra de hartslag van ASCEND naar je horloge gaat', parent: 'horloge-hartslag' },
  holidays: { ok: (s) => s.publicHolidayOffers !== false, reason: 'Zichtbaar zodra Feestdagen voorstellen aan staat', parent: 'feestdagen' },
  dragWeek: { ok: (s) => s.dragWeek !== false, reason: 'Zichtbaar zodra Trainingen slepen in Week aan staat', parent: 'slepen-week' },
  extraSetsOn: { ok: (s) => strength(s).topUpMissed || strength(s).leftOutMode !== 'off', reason: leftOutText.setting.extraReason, parent: 'bijvullen' },
  topUpOn: { ok: (s) => strength(s).topUpMissed, reason: 'Zichtbaar zodra Gemiste sets bijvullen aan staat', parent: 'bijvullen' },
  missedOn: { ok: (s) => s.missedTraining !== 'off', reason: 'Zichtbaar zodra Training die niet doorging niet op Uit staat', parent: 'niet-doorgegaan' },
  goal: { ok: (_s, c) => c.goal, reason: 'Zichtbaar zodra je een hoofddoel hebt', parent: 'doelen' },
  timedRace: { ok: (_s, c) => c.timedRace === true, reason: goalsText.needs.timedRace, parent: 'doelen' },
  weighedGoal: { ok: (_s, c) => c.timedRace === true || c.strengthGoal === true, reason: goalsText.needs.weighed, parent: 'doelen' },
  growthGoal: { ok: (_s, c) => c.timedRace === true || c.strengthGoal === true || c.limitGoal === true, reason: goalsText.needs.growth, parent: 'doelen' },
  limitGoal: { ok: (_s, c) => c.limitGoal === true, reason: goalsText.needs.limit, parent: 'doelen' },
  backButton: { ok: (_s, c) => c.backButton, reason: phoneText.noBackButton, parent: 'hervatten' },
  noGoal: { ok: (_s, c) => c.noGoal, reason: 'Zichtbaar zodra je geen doel hebt', parent: 'doelen' },
  goalOrProgram: { ok: (_s, c) => c.goal || c.program, reason: 'Zichtbaar zodra je een hoofddoel of programma hebt', parent: 'doelen' },
  goalOrTrek: { ok: (_s, c) => c.goal || c.trek, reason: 'Zichtbaar zodra je een hoofddoel of tocht hebt', parent: 'doelen' },
  // Visible as soon as a proposal can come, so also with a mountain goal that is no main goal.
  goalTrekOrMountain: { ok: (_s, c) => c.goal || c.trek || c.mountain, reason: 'Zichtbaar zodra je een hoofddoel, bergdoel of tocht hebt', parent: 'doelen' },
  trekGoal: { ok: (_s, c) => c.trekGoal, reason: 'Zichtbaar zodra je een meerdaagse tocht als doel hebt', parent: 'doelen' },
  strengthStart: { ok: (_s, c) => c.strengthStart === true, reason: strengthStartText.setting.visible, parent: 'forge' },
  calmStart: { ok: (_s, c) => c.calmStart === true, reason: ladderText.setting.visible, parent: 'doelen' },
  saidTime: { ok: (s) => readSaidRaceTime(s.saidRaceTime) !== undefined, reason: startText.time.setting.visible, parent: 'doelen' },
  longSunday: { ok: (_s, c) => c.longSundayVisible, reason: 'Zichtbaar zodra je hoofddoel een berg- of dagtocht is, geen meerdaagse tocht', parent: 'doelen' },
  pairing: { ok: (_s, c) => c.sameDayAllowed, reason: 'Zichtbaar zodra twee trainingen op een dag mag', parent: 'meerdere' },
  trainings: { ok: (_s, c) => c.strengthTrainings, reason: 'Zichtbaar zodra er krachttrainingen in je planning staan', parent: 'forge' },
  ownLegFactor: { ok: (s) => legFactorsOf(s).shown !== 1, reason: 'Zichtbaar zodra de beenindex met je eigen factor rekent', parent: 'beenindex-leert' },
  bodyFat: { ok: (_s, c) => c.bodyFat, reason: 'Zichtbaar zodra je weegmetingen met een vetpercentage hebt', parent: 'lichaamsgewicht' },
  morning: { ok: (s) => resolveOverviews(s.overviews).morningCheckIn, reason: 'Zichtbaar zodra de ochtendcheck aan staat', parent: 'ochtendcheck' },
  review: { ok: (s) => resolveOverviews(s.overviews).weekReview, reason: 'Zichtbaar zodra de weekterugblik aan staat', parent: 'weekterugblik' },
  notice: { ok: (_s, c) => c.noticeAvailable, reason: 'Zichtbaar zodra je telefoon de ochtendmelding kan sturen', parent: 'ochtendmelding' },
  timed: { ok: (_s, c) => c.timed, reason: 'Zichtbaar in de Android-app', parent: 'toestemmingen' },
  weekNotice: { ok: (s) => s.weekNotice !== false, reason: 'Zichtbaar zodra de weekmelding aan staat', parent: 'weekmelding' },
  creatine: { ok: (s) => s.creatineReminder === 'daily' || s.creatineReminder === 'training', reason: creatineText.visibleWhenOn, parent: 'creatine' },
  evening: { ok: (s) => s.eveningBefore !== false, reason: 'Zichtbaar zodra De avond ervoor aan staat', parent: 'avond-ervoor' },
  liveUpdate: { ok: (_s, c) => c.liveUpdate, reason: 'Zichtbaar in de Android-app', parent: 'toestemmingen' },
  clothing: { ok: (s) => resolveOverviews(s.overviews).clothingAdvice, reason: 'Zichtbaar zodra het kledingadvies aan staat', parent: 'kledingadvies' },
  runDetail: { ok: (s) => resolveRunInsight(s.runInsight).detail.show, reason: 'Zichtbaar zodra Run in detail tonen aan staat', parent: 'run-detail' },
  insight: { ok: (s) => resolveRunInsight(s.runInsight).enabled, reason: 'Zichtbaar zodra Inzicht na een training aan staat', parent: 'loopinzicht' },
  legEaseOffers: { ok: (s) => resolveLegEase(s) === 'voorstel', reason: 'Zichtbaar zodra Lichter bij vermoeide benen met een voorstel werkt', parent: 'lichterbenen' },
  skyAuto: { ok: (s) => resolveSky(s).sky === 'auto', reason: 'Zichtbaar zodra Lucht bovenaan op Automatisch staat', parent: 'lucht' },
  folder: { ok: (_s, c) => c.folderSupported, reason: 'Zichtbaar zodra je browser een vaste map kan onthouden of in de Android-app', parent: 'backup' },
} satisfies Record<string, Blocker>;

// Keeps the types of the option values, so that CHOICES.<key> stays narrowly typed.
export function def<T extends string | number>(d: ChoiceDef<T>): ChoiceDef<T> {
  return d;
}
