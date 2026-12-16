// ASCEND: wat staat er anders dan het advies? Puur: de instellingen gaan erin, een lijst
// met wat je zelf anders koos komt eruit, met de waarde van nu en die van het advies, en
// de wijziging die het weer terugzet. Elke instelling wordt met zijn eigen resolve-functie
// gelezen en met de standaard vergeleken, zodat "advies" nooit een tweede waarheid is
// naast de code (docs/beslissingen/2026-10-26-instellingen-opruimen.md).
//
// Er wordt niets opgeslagen: terugzetten haalt de sleutel weg (of zet de standaard terug),
// en dan geldt het advies weer. Wat de planning raakt is gemarkeerd (`plan`): dat gaat in de
// app via een voorstel met Akkoord, nooit stil.
//
// Niet in de lijst: wat geen vaste standaard heeft (rustdag, trainingstijd, sporten en hun
// frequentie, hartslagwaarden, de sportschool, de plaats van het weer) en wat buiten
// AppSettings staat (de schakelaars van het horloge, tweemaal Garmin en MacroFactor).

import { resolveLevelMode } from './strengthLevel';
import { resolveLegLearning } from './legIndexLearning';
import { resolveMapGround } from './routeMap';
import { isDefaultOrder, resolveCardOrder } from './cardOrder';
import type { AppSettings } from '../storage/database';
import { CHOICES, choiceShort, type ChoiceId } from '../data/settingsChoices';
import { DEFS } from './settingsDefs/index';
import type { SettingsPageId } from '../data/settingsLayout';
import { bootGoalKm } from './bootBreakIn';
import { locationEnabled } from './locationSetting';
import { AUTO_BACKUP_ADVICE, AUTO_BACKUP_KEEP_ADVICE, resolveAutoBackup, resolveAutoBackupKeep } from './autoBackup';
import { resolveFigureSetting } from './figureSettings';
import { resolveIntensityCounting } from './intensitySettings';
import { EASY_JUDGE_ADVICE, resolveEasyJudge } from './easyRunVerdict';
import { resolveHrGapSec } from './hrTime';
import { resolveMotion } from './motionSettings';
import { resolveQuoteLanguage } from './quoteSettings';
import { resolveNavigation, resumeLabel } from './navigationSettings';
import { resolveOverviews, type OverviewSettings } from './overviewSettings';
import { DEFAULT_RUN_DETAIL_SCREEN, resolveRunInsight, type InsightTopicSwitch, type RunFormSwitch } from './runInsightSettings';
import { resolveSky } from './skySettings';
import { resolveStrengthSettings, type StrengthSettings } from './strengthSettings';
import { budgetText, resolveWeekBudget, settingBudget } from './weekBudget';
import { ADVICE_WAVE_LENGTH, resolveWaveSettings } from './waves';
import { resolveCalmRun, resolveWatchHrMode } from './watchHeartRate';
import { DEFAULT_STREAMS_BACKUP, resolveStreamsBackup } from './streamsBackup';
import { DEFAULT_PROPOSAL_TIDY_MONTHS, resolveProposalTidyMonths } from './proposalTidy';
import { DEFAULT_OLD_RUNS_MONTHS, resolveOldRunsMonths } from './oldRunsImport';
import { strengthTrainingOn } from './strengthTraining';
import { BEGINNER_BUILD_ADVICE, resolveBeginnerBuild, startBuildPatch } from './beginnerStart';

export interface AdviceSpec {
  // Een id uit de verklaringen (engine/settingsDefs/<groep>.ts): zo vindt de kaart de plek van de instelling.
  id: string;
  // De titel en de groep komen uit de verklaring (`adviceTitle ?? title` en `page`), zie ADVICE_SPECS.
  title: string;
  page: SettingsPageId;
  // Raakt de planning: terugzetten gaat via een voorstel met Akkoord.
  plan?: boolean;
  differs: (s: AppSettings) => boolean;
  value: (s: AppSettings) => string;
  // Mag niet afhangen van `s`: de back-up (storage/backupMerge.ts#resetWhenMissingKeys) roept reset met {} aan om te zien welke sleutels hij raakt.
  reset: (s: AppSettings) => Partial<AppSettings>;
}

// Een regel van de lijst hieronder: alles behalve de titel en de groep, die in de verklaring staan.
type AdviceRule = Omit<AdviceSpec, 'title' | 'page'>;

export interface AdviceDifference {
  id: string;
  title: string;
  page: SettingsPageId;
  value: string;
  advice: string;
  plan: boolean;
}

// ---- hulpjes ---------------------------------------------------------------------------

const onOff = (on: boolean) => (on ? 'Aan' : 'Uit');

function omit<T extends object>(obj: T | undefined, ...keys: string[]): T | undefined {
  if (!obj) return undefined;
  const next = { ...obj } as Record<string, unknown>;
  for (const k of keys) delete next[k];
  return Object.keys(next).length > 0 ? (next as T) : undefined;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Een antwoord uit de start (AppSettings.startChoices, engine/firstPlan.ts) is jouw keuze en geen afwijking van
// het advies: zolang de instelling daarop staat telt hij niet bij Aangepaste instellingen en zet Alles terug
// naar het advies hem niet terug. Kies je later iets anders dan het advies en dan je antwoord, dan telt hij wel
// (backlog Q, 15 november).
export function fromStart(s: AppSettings, key: keyof AppSettings): boolean {
  const chosen = s.startChoices as Record<string, unknown> | undefined;
  return !!chosen && key in chosen && chosen[key] !== undefined && same(s[key], chosen[key]);
}

// Een gewone sleutel van AppSettings met een standaard.
function plain<K extends keyof AppSettings>(
  id: string,
  key: K,
  fallback: NonNullable<AppSettings[K]>,
  text: (v: NonNullable<AppSettings[K]>) => string,
  opts: { plan?: boolean; resetTo?: AppSettings[K] } = {},
): AdviceRule {
  const read = (s: AppSettings) => (s[key] ?? fallback) as NonNullable<AppSettings[K]>;
  return {
    id, plan: opts.plan,
    differs: (s) => !same(read(s), fallback) && !fromStart(s, key),
    value: (s) => text(read(s)),
    reset: () => ({ [key]: 'resetTo' in opts ? opts.resetTo : undefined }) as Partial<AppSettings>,
  };
}

const flag = <K extends keyof AppSettings>(id: string, key: K, opts: { fallback?: boolean; resetTo?: boolean } = {}) =>
  plain(id, key, (opts.fallback ?? true) as NonNullable<AppSettings[K]>, (v) => onOff(v === true), { resetTo: opts.resetTo as AppSettings[K] });

// Een keuze: het advies is dat van de keuze (CHOICES, uit de verklaring in engine/settingsDefs/<groep>.ts).
const choice = <K extends keyof AppSettings>(id: string, key: K, choiceId: ChoiceId, plan?: boolean) =>
  plain(id, key, CHOICES[choiceId].advice as NonNullable<AppSettings[K]>, (v) => choiceShort(choiceId, v as string | number), { plan });

// Een sleutel van "Kracht meerekenen" (strengthModel), gelezen via de resolve-functie.
const DEFAULT_STRENGTH = resolveStrengthSettings(undefined) as unknown as Record<string, unknown>;
function strengthSpec(id: string, key: string, text: (v: never) => string, extraKeys: string[] = []): AdviceRule {
  const read = (s: AppSettings) => (resolveStrengthSettings(s.strengthModel) as unknown as Record<string, unknown>)[key];
  return {
    id,
    differs: (s) => !same(read(s), DEFAULT_STRENGTH[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ strengthModel: omit<StrengthSettings>(s.strengthModel, key, ...extraKeys) ?? {} }),
  };
}
const strengthFlag = (id: string, key: string) => strengthSpec(id, key, (v: boolean) => onOff(v));
const strengthChoice = (id: string, key: string, choiceId: ChoiceId, extraKeys?: string[]) =>
  strengthSpec(id, key, (v: string | number) => choiceShort(choiceId, v), extraKeys);

// Een sleutel van "Overzichten en vragen" (overviews).
const DEFAULT_OVERVIEWS = resolveOverviews(undefined) as Record<string, unknown>;
function overviewSpec(id: string, key: keyof OverviewSettings, text: (v: never) => string): AdviceRule {
  const read = (s: AppSettings) => (resolveOverviews(s.overviews) as Record<string, unknown>)[key];
  return {
    id,
    differs: (s) => !same(read(s), DEFAULT_OVERVIEWS[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ overviews: omit<OverviewSettings>(s.overviews, key) }),
  };
}
const overviewFlag = (id: string, key: keyof OverviewSettings) => overviewSpec(id, key, (v: boolean) => onOff(v));

// Loopinzicht (runInsight).
const insightFlag = (id: string, key: 'enabled' | 'weather' | 'chestStrap'): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight)[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight)[key]),
  reset: (s) => ({ runInsight: omit(s.runInsight, key) }),
});
const detailFlag = (id: string, key: 'show' | 'patterns' | 'advice'): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).detail[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: omit(s.runInsight?.detail, key) } }),
});
const formFlag = (id: string, key: RunFormSwitch): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).detail.form[key] !== DEFAULT_RUN_DETAIL_SCREEN.form[key],
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail.form[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: { ...s.runInsight?.detail, form: omit(s.runInsight?.detail?.form, key) } } }),
});
const insightTopic = (id: string, topic: InsightTopicSwitch): AdviceRule => ({
  id,
  differs: (s) => resolveRunInsight(s.runInsight).topics[topic] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).topics[topic]),
  reset: (s) => ({ runInsight: { ...s.runInsight, topics: omit(s.runInsight?.topics, topic) } }),
});

// ---- de lijst ----------------------------------------------------------------------------

const RULES: AdviceRule[] = [
  // Planning
  choice('wijzigingen', 'changeApplyMode', 'wijzigingen'),
  choice('ambitie', 'ambition', 'ambitie', true),
  choice('lange-loop', 'longRunGrowth', 'langeLoopGroei', true),
  choice('aanloop-wedstrijd', 'raceLeadInMode', 'aanloopWedstrijd', true),
  choice('rustdag-doen', 'restDayMode', 'rustdagDoen', true),
  flag('rustdag-schuift', 'restDayFollows'),
  flag('rustdag-ritme', 'restDayRhythm'),
  plain('zware-dingen', 'hardSameDay', false as boolean, (v) => onOff(v === true), { plan: true }),
  // Kracht uit mag, met een waarschuwing (engine/strengthTraining.ts); terug naar aan is een voorstel dat je
  // krachttrainingen terugzet (components/settings/useAdviceReset.tsx).
  {
    id: 'krachttraining', plan: true,
    differs: (s) => !strengthTrainingOn(s),
    value: (s) => onOff(strengthTrainingOn(s)),
    reset: () => ({ strengthTraining: undefined }),
  },
  plain('lange-loop-benen', 'longRunThenLegs', false as boolean, (v) => onOff(v === true), { plan: true }),
  plain('weekendblok', 'weekendBlock', true as boolean, (v) => onOff(v !== false), { plan: true }),
  // Of een voorstel na een zware sport blijft tot je kiest: verandert je planning niet, dus meteen terug.
  choice('sport-voorstel', 'sportRestKeep', 'sportVoorstel'),

  // Doel en tochten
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
    reset: () => ({ waves: undefined }),
  },
  choice('beginnersstart', 'beginnerStart', 'beginnersstart', true),
  // Alleen een gekozen Gewoon wijkt af. Zonder keuze is er nog niets gekozen: een verse telefoon staat op het advies,
  // en een start die al liep blijft gewoon tot een Akkoord (engine/beginnerStart.ts#resolveBeginnerBuild).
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

  // Forge
  strengthFlag('forge', 'enabled'),
  strengthChoice('forge-volgorde', 'progression', 'volgorde'),
  strengthChoice('forge-sets', 'workSets', 'werksets'),
  strengthChoice('forge-opwarmen', 'warmup', 'opwarmen'),
  strengthChoice('forge-opwarmbereik', 'warmupScope', 'opwarmbereik'),
  strengthFlag('forge-opwarmset-later', 'warmupMuted'),
  strengthChoice('forge-vermoeidheid', 'fatigue', 'vermoeidheid'),
  strengthFlag('forge-pauze', 'lighterAfterBreak'),
  // Je niveau per onderdeel (fase 4b): alleen de stand terugzetten; de regels in de lijst blijven (historie, nooit terug).
  {
    id: 'forge-niveau-stand',
    differs: (s) => resolveLevelMode(s.strengthModel?.levelMode) !== 'een',
    value: (s) => choiceShort('niveauStand', resolveLevelMode(s.strengthModel?.levelMode)),
    reset: (s) => ({ strengthModel: omit<StrengthSettings>(s.strengthModel, 'levelMode') ?? {} }),
  },
  strengthChoice('forge-plekken', 'focusPlaces', 'plekkenNadruk'),
  strengthChoice('forge-sets-per-training', 'setsPerSession', 'setsPerTraining'),
  strengthFlag('forge-benen-sparen', 'spareLegs'),
  strengthFlag('forge-lichte-week', 'lightWeek'),
  strengthChoice('forge-lichte-week-max', 'lightWeekMax', 'lichteWeekMax'),
  strengthChoice('forge-lichte-week-sets', 'lightWeekSets', 'lichteWeekSets'),
  strengthFlag('forge-rustig-terug', 'restartAfterBreak'),
  strengthChoice('forge-rustig-terug-dagen', 'restartDays', 'rustigTerugDagen'),
  strengthFlag('forge-opbouw', 'rampOn'),
  strengthChoice('forge-opbouw-stap', 'rampStep', 'opbouwStap'),
  strengthFlag('forge-minder-nadruk', 'fewerPlacesWhenRunning'),
  strengthFlag('forge-herhalingen-doel', 'repsFollowAim'),
  strengthFlag('forge-rekent-mee', 'reckon'),
  strengthFlag('standen-onthouden', 'learnStands'),
  strengthFlag('forge-afvinken-doel', 'assumedCounts'),
  strengthFlag('forge-gelaten-doel', 'leftCounts'),
  strengthFlag('forge-tussen-oefeningen', 'crossFatigue'),
  strengthFlag('forge-bereik', 'widenRange'),
  strengthChoice('forge-schatting', 'estimateUpTo', 'schatting'),
  strengthChoice('forge-marge', 'gymMarginPct', 'sportschoolMarge'),
  strengthChoice('forge-leren', 'stackWeights', 'forgeLeren', ['learnStacks']),
  strengthChoice('forge-dumbbells', 'dumbbellLog', 'dumbbellLog'),
  strengthChoice('opwarm-timer', 'warmupTimer', 'opwarmTimer'),
  strengthFlag('forge-rust', 'restAuto'),
  strengthChoice('forge-rusttijd', 'restLength', 'rusttijd'),
  strengthChoice('forge-rust-wissel', 'restSwitch', 'rustWissel'),
  strengthChoice('forge-signaal', 'restAlert', 'restsignaal'),
  strengthChoice('forge-geluid', 'restSound', 'rustgeluid'),
  strengthChoice('forge-volume', 'restVolume', 'rustvolume'),
  strengthFlag('forge-vooraf', 'restPreTick'),
  strengthFlag('forge-oefening-klank', 'restNextExercise'),
  strengthFlag('forge-scherm', 'keepScreenOn'),
  strengthFlag('forge-bijsturen', 'adjustLive'),
  strengthChoice('forge-zwaarder', 'heavierMode', 'zwaarder', ['adjustHeavier']),
  strengthFlag('forge-spotter', 'noSpotter'),
  strengthFlag('forge-bergspieren-aan', 'mountainMuscles'),
  strengthFlag('forge-enkel', 'mountainBalance'),
  strengthChoice('forge-rir-vooraf', 'rirPrefill', 'rirVooraf'),
  strengthChoice('forge-doorvoeren', 'carryMode', 'doorvoeren', ['carryWeights']),
  strengthFlag('forge-schijven', 'showPlates'),
  strengthChoice('forge-rir-snel', 'quickRirMode', 'rirSnel', ['quickRir']),
  strengthFlag('forge-stappen', 'ladderRow'),
  strengthFlag('forge-netjes', 'askClean'),
  strengthFlag('forge-band', 'askBand'),
  strengthFlag('forge-stapvoorstel', 'stepProposal'),
  strengthChoice('forge-samenvoegen-grens', 'mergeCap', 'samenvoegenGrens'),
  strengthChoice('forge-ijkset', 'calibrationMode', 'ijkset', ['calibration']),
  strengthFlag('forge-kent-je', 'knowsYou'),
  strengthFlag('forge-1rm', 'showOneRm'),
  strengthChoice('forge-weergave', 'oneRmView', 'forgeWeergave'),
  strengthChoice('forge-vergelijken', 'compareWeeks', 'forgeVergelijken'),
  strengthFlag('forge-extras', 'showExtras'),
  strengthFlag('forge-lijntjes', 'showTrendLines'),
  strengthChoice('forge-volgorde-lijst', 'listSort', 'forgeVolgorde'),
  strengthChoice('forge-woorden', 'words', 'forgeWoorden'),

  // Lichaam
  flag('vetpercentage', 'showBodyFat'),
  flag('gewicht-kaart', 'weightCard'),
  choice('gewicht-eigen', 'weightForLoad', 'gewichtEigen'),
  choice('gewicht-periode', 'weightRange', 'gewichtPeriode'),
  flag('gewichtstrend', 'weightTrend'),
  {
    id: 'figuur',
    differs: (s) => resolveFigureSetting(s) !== 'auto',
    value: (s) => choiceShort('figuur', resolveFigureSetting(s)),
    reset: () => ({ figure: undefined }),
  },
  flag('wat-teken', 'influenceSign'),
  choice('wat-oorzaak', 'influenceCause', 'oorzaak'),
  flag('wat-overzicht', 'influenceOverview'),
  flag('wat-test', 'influenceTestMove'),
  flag('wat-namen', 'influenceNames'),
  {
    id: 'hartslag-gat',
    differs: (s) => resolveHrGapSec(s) !== 10,
    value: (s) => choiceShort('hartslagGat', resolveHrGapSec(s)),
    reset: () => ({ hrTimeMaxGapSec: undefined }),
  },
  {
    id: 'intensiteit',
    differs: (s) => resolveIntensityCounting(s) !== 'heartrate',
    value: (s) => choiceShort('intensiteit', resolveIntensityCounting(s)),
    reset: () => ({ intensityCounting: undefined }),
  },
  {
    id: 'oordeel-marge',
    differs: (s) => resolveEasyJudge(s).marginBpm !== EASY_JUDGE_ADVICE.marginBpm,
    value: (s) => choiceShort('oordeelMarge', resolveEasyJudge(s).marginBpm),
    reset: () => ({ easyJudgeMargin: undefined }),
  },
  flag('hartslag-herkomst', 'anchorLines'),
  choice('hartslag-bronnen', 'sourceAnchors', 'horlogeGetallen'),
  choice('hartslag-eigen-max', 'ownMaxHr', 'eigenMaximum'),
  flag('oordeel-zwaarte', 'easyJudgeFeel'),
  flag('oordeel-drift', 'easyJudgeDrift'),

  // Vandaag en meldingen
  overviewFlag('ochtendcheck', 'morningCheckIn'),
  overviewFlag('ochtendkaart', 'morningCard'),
  overviewFlag('benen-na-test', 'legsAfterEffort'),
  overviewSpec('ochtend-vanaf', 'morningCardFrom', (v: string) => choiceShort('ochtendVanaf', v)),
  choice('boven-missie', 'cardsAboveMission', 'bovenMissie'),
  flag('zweet-vragen', 'askSweat'),
  flag('advies-blad', 'firstAdviceSheet'),
  flag('twijfeltest', 'askDoubtTest'),
  flag('nieuwe-test', 'newTestOnStops'),
  choice('rustiger-instap', 'reentry', 'rustigerInstap'),
  flag('rustdag-terug', 'restDayBack'),
  flag('week-vol', 'fullWeekAsk'),
  choice('niet-doorgegaan', 'missedTraining', 'nietDoorgegaan'),
  choice('niet-doorgegaan-dagen', 'missedTrainingDays', 'nietDoorgegaanDagen'),
  flag('log-koppelen', 'missedLink'),
  strengthFlag('samenvoegen', 'mergeMissed'),
  strengthFlag('bijvullen', 'topUpMissed'),
  strengthChoice('bijvullen-extra', 'topUpExtra', 'bijvullenExtra'),
  strengthChoice('bijvullen-boven', 'topUpAbove', 'bijvullenBoven'),
  flag('instap-rustdag', 'reentryCatchUp'),
  flag('trillen', 'haptics'),
  flag('rust-melding', 'restNotice'),
  flag('weekmelding', 'weekNotice'),
  choice('weekmelding-tijd', 'weekNoticeTime', 'weekmeldingTijd'),
  flag('avond-ervoor', 'eveningBefore'),
  choice('avond-ervoor-tijd', 'eveningBeforeTime', 'avondVanaf'),
  flag('avond-melding', 'eveningNotice', { fallback: false }),
  flag('auto-bijwerken', 'autoUpdate'),
  flag('weekvoorstel', 'weekFixProposal'),
  choice('week-na-keuze', 'weekAfterChoice', 'weekNaKeuze'),
  {
    id: 'volgorde-stand',
    differs: (s) => !isDefaultOrder('stand', resolveCardOrder('stand', s.cardOrder)),
    value: () => 'Eigen volgorde',
    reset: () => ({ cardOrder: undefined }),
  },
  choice('forge-oefeningen', 'forgeLayout', 'forgeOefeningen'),
  choice('forge-verloop', 'forgeLogView', 'forgeVerloop'),
  choice('forge-onderbreking', 'forgeLongBreak', 'forgeOnderbreking'),
  choice('forge-concept', 'forgeLeftAfter', 'forgeConcept'),
  choice('forge-grens-kracht', 'forgeCapStrength', 'grensKracht'),
  choice('forge-grens-been', 'forgeCapLegs', 'grensBeen'),
  flag('forge-vegen', 'forgeSwipeDelete'),
  flag('slepen-week', 'dragWeek'),
  choice('loslaten-training', 'dropOnTraining', 'loslaten'),
  choice('klaar-weging', 'readinessWeighting', 'klaarWeging'),
  choice('klaar-groei', 'goalGrowth', 'klaarGroei'),
  choice('klaar-marge', 'limitMargin', 'klaarMarge'),
  flag('doeltijd-voorstel', 'proposeTargetTime'),
  choice('gat-noemen', 'gapMoments', 'gatNoemen'),
  flag('racedag', 'raceDay'),
  choice('test-rust', 'testRest', 'testRust', true),
  choice('test-stilstaan', 'testStops', 'testStilstaan'),
  choice('drempel-uit-test', 'lthrFactor', 'drempelUitTest'),
  choice('test-zonder-band', 'noStrapTest', 'testZonderBand'),
  flag('test-klaar-melden', 'testReadyLine'),
  flag('korte-test', 'shortTest'),
  flag('korte-nacht', 'askShortNight'),
  flag('slaap-patroon', 'sleepPattern'),
  choice('slaap-genoeg', 'sleepNeedMinutes', 'slaapGenoeg'),
  overviewFlag('weekterugblik', 'weekReview'),
  overviewSpec('weekterugblik-dag', 'weekReviewDay', (v: string) => choiceShort('terugblikDag', v)),
  choice('forge-plaatjes', 'exerciseArt', 'plaatjes'),
  flag('forge-uitleg-open', 'guideOpen', { fallback: false }),
  choice('lijfvraag', 'bodyCheck', 'lijfvraag'),
  choice('korter-vandaag', 'shorterToday', 'korterVandaag'),
  choice('vragen-na-loop', 'afterRunQuestions', 'vragenNaLoop'),
  choice('reistaak-vandaag', 'journeyOnToday', 'reistaakVandaag'),
  flag('zones-na-test', 'zonesAfterTest'),
  choice('lichterbenen', 'legEase', 'lichterbenen'),
  choice('lichterbenen-hoe', 'legEaseHow', 'lichterbenenHoe'),
  overviewFlag('weekvraag', 'weeklyQuestion'),
  overviewFlag('dagweer', 'dayWeather'),
  overviewFlag('weerregel', 'weatherLine'),
  overviewFlag('beste-moment', 'bestMoment'),
  overviewFlag('weer-plek', 'placeWeather'),
  overviewFlag('weerruil', 'weatherSwap'),
  flag('weeralarm', 'weatherWarnings'),
  flag('lawinegevaar', 'avalancheBulletin'),
  overviewFlag('regen-uur', 'rainSoon'),
  overviewFlag('heuvels-buurt', 'hillsNearby'),
  flag('route-voorstel', 'routeProposal'),
  choice('route-soort', 'routeStyle', 'routeSoort'),
  choice('route-start', 'routeStart', 'routeStart'),
  choice('route-zoeken', 'routeSearch', 'routeZoeken'),
  choice('wandel-afstand', 'walkPlanKm', 'wandelAfstand'),
  choice('route-voorrang', 'routeLoopPriority', 'routeVoorrang'),
  choice('rijtijd-heuvels', 'routeDriveMinutes', 'rijtijdHeuvels'),
  choice('rijden-advies', 'routeDriveFactor', 'rijAdvies'),
  choice('langer-voor-rit', 'routeLongerForDrive', 'langerVoorRit'),
  choice('langer-voor-hoogte', 'routeAscentLength', 'langerVoorHoogte'),
  choice('lus-langer', 'routeRunOver', 'lusLanger'),
  choice('rondje-lengte', 'routeLoopBand', 'rondjeLengte'),
  choice('rondje-dubbel', 'routeLoopRepeat', 'rondjeDubbel'),
  choice('hoogte-twijfel', 'routeAscentLean', 'hoogteTwijfel'),
  choice('hoogte-ijken', 'routeHeightCheck', 'hoogteIjken'),
  flag('route-grote-wegen', 'routeAvoidBigRoads'),
  flag('route-wind', 'routeWind'),
  flag('route-donker', 'routeBackBeforeDark'),
  flag('hoogte-voorstel', 'routeAscentAsk'),
  flag('plek-onthouden', 'rememberStartPlace'),
  flag('route-bij-plek', 'routeAtPlace'),
  flag('hoogte-bij-plekken', 'adventureRelief'),
  flag('kaart-bewaren', 'terrainKeepLong'),
  flag('kaart-vooraf', 'terrainPrefetch'),
  {
    // Eén instelling in twee velden (engine/routeMap.ts#resolveMapGround).
    id: 'route-kaart',
    differs: (s) => resolveMapGround(s) !== 'dark',
    value: (s) => choiceShort('routeKaart', resolveMapGround(s)),
    reset: () => ({ routeMapBase: undefined, routeMapPhoto: undefined }),
  },
  overviewFlag('maanstand', 'moonLine'),
  overviewFlag('uv-hoogte', 'uvAltitude'),
  overviewFlag('kledingadvies', 'clothingAdvice'),
  overviewFlag('citaten', 'completionMoment'),
  flag('geluid', 'introSoundEnabled', { resetTo: true }),
  {
    id: 'dagcitaat',
    differs: (s) => resolveQuoteLanguage(s) !== 'en',
    value: (s) => choiceShort('dagcitaat', resolveQuoteLanguage(s)),
    reset: () => ({ quoteLanguage: undefined }),
  },
  {
    id: 'beweging',
    differs: (s) => resolveMotion(s) !== 'full',
    value: (s) => choiceShort('beweging', resolveMotion(s)),
    reset: () => ({ motion: undefined }),
  },
  {
    id: 'lucht',
    differs: (s) => resolveSky(s).sky !== 'auto',
    value: (s) => choiceShort('lucht', resolveSky(s).sky),
    reset: () => ({ sky: undefined }),
  },
  {
    id: 'lucht-vanaf',
    differs: (s) => resolveSky(s).nightFrom !== 'zon',
    value: (s) => choiceShort('luchtVanaf', resolveSky(s).nightFrom),
    reset: () => ({ skyNightFrom: undefined }),
  },
  insightFlag('loopinzicht', 'enabled'),
  insightTopic('loop-efficientie', 'efficiency'),
  insightTopic('loop-langedagen', 'longDays'),
  insightTopic('loop-berg', 'climbing'),
  insightTopic('loop-vorm', 'form'),
  detailFlag('run-detail', 'show'),
  detailFlag('run-detail-patronen', 'patterns'),
  detailFlag('run-detail-advies', 'advice'),
  formFlag('loopvorm-cadans', 'cadence'),
  formFlag('loopvorm-grondcontact', 'stanceTimeMs'),
  formFlag('loopvorm-staplengte', 'stepLengthM'),
  formFlag('loopvorm-oscillatie', 'oscillationMm'),
  formFlag('loopvorm-balans', 'stanceBalanceLeftPct'),
  insightFlag('loopweer', 'weather'),
  insightFlag('borstband', 'chestStrap'),
  {
    id: 'terugknop',
    differs: (s) => resolveNavigation(s).tabBack !== 'today',
    value: (s) => choiceShort('terugknop', resolveNavigation(s).tabBack),
    reset: () => ({ tabBack: undefined }),
  },
  {
    id: 'hervatten',
    differs: (s) => resolveNavigation(s).resumeMinutes !== resolveNavigation(undefined).resumeMinutes,
    value: (s) => resumeLabel(resolveNavigation(s).resumeMinutes),
    reset: () => ({ resumeMinutes: undefined }),
  },

  // Koppelingen
  flag('horloge-gedaan-weghalen', 'watchRemoveDone'),
  flag('horloge-eigen-workout', 'watchPlaceWorkout'),
  flag('horloge-wandel-hartslag', 'watchWalkBpm'),
  flag('korte-test-horloge', 'shortTestWatch'),
  {
    id: 'horloge-status',
    differs: (s) => s.showWatchStatus === false || s.showWatchStatusOnWeek === false,
    value: (s) => onOff(s.showWatchStatus !== false && s.showWatchStatusOnWeek !== false),
    reset: () => ({ showWatchStatus: undefined, showWatchStatusOnWeek: undefined }),
  },
  choice('horloge-voorvoegsel', 'watchNamePrefix', 'voorvoegsel'),
  {
    id: 'horloge-hartslag',
    differs: (s) => resolveWatchHrMode({ mode: s.watchHeartRate }) !== 'ascend',
    value: (s) => choiceShort('hartslagHorloge', resolveWatchHrMode({ mode: s.watchHeartRate })),
    reset: () => ({ watchHeartRate: undefined }),
  },
  {
    id: 'horloge-rustige-loop',
    differs: (s) => resolveCalmRun({ calmRun: s.watchCalmRun }),
    value: (s) => onOff(resolveCalmRun({ calmRun: s.watchCalmRun })),
    reset: () => ({ watchCalmRun: undefined }),
  },
  flag('macrofactor-gewicht', 'weightFromMacroFactor'),
  flag('health-connect-gewicht', 'weightFromHealthConnect'),
  flag('datavelden', 'watchFieldsShown'),
  flag('strava-tekst', 'stravaText'),
  choice('strava-tekst-inhoud', 'stravaTextParts', 'stravaInhoud'),
  flag('tempo-stukken', 'tempoStablePieces'),
  flag('eten-onderweg', 'fuelOnTheGo'),
  flag('reeksen-bewaren', 'keepStreams'),
  {
    id: 'locatie',
    differs: (s) => locationEnabled(s),
    value: (s) => onOff(locationEnabled(s)),
    reset: () => ({ locationOn: false }),
  },
  flag('vroeg-ziek', 'illnessSigns'),
  flag('vroeg-ziek-een', 'illnessSignsOneMorning'),
  flag('hitte-tempo', 'heatPace'),
  flag('weekdag-patroon', 'weekdayPattern'),
  flag('luchtkwaliteit', 'airQuality'),
  flag('ochtendregel', 'morningRule'),
  flag('ochtend-voorstel', 'morningProposal'),
  flag('bergweer', 'mountainWeather'),
  flag('wennen-warmte', 'heatAcclimation'),
  flag('tempocurve', 'paceCurve'),
  flag('etappetijd-eigen', 'stageOwnPace'),
  flag('klimtempo', 'climbPace'),
  {
    // Uit zet een rij met de standaard; terug naar aan kan een oude factor laten gelden (een back-up zonder
    // uit-rij), daarom plan: true en via het voorstel (engine/legIndexLearning.ts).
    id: 'beenindex-leert', plan: true,
    differs: (s) => resolveLegLearning(s.legIndexLearning) !== 'aan',
    value: (s) => onOff(resolveLegLearning(s.legIndexLearning) === 'aan'),
    reset: () => ({ legIndexLearning: undefined }),
  },
  flag('horloge-stil', 'watchSilence'),
  flag('horloge-soort', 'watchKindCheck'),
  flag('ochtend-backup', 'morningInBackup'),
  {
    id: 'reeksen-backup',
    differs: (s) => resolveStreamsBackup(s) !== DEFAULT_STREAMS_BACKUP,
    value: (s) => choiceShort('reeksenBackup', resolveStreamsBackup(s)),
    reset: () => ({ streamsBackup: undefined, streamsInBackup: undefined }),
  },
  {
    id: 'auto-backup',
    differs: (s) => resolveAutoBackup(s.autoBackup) !== AUTO_BACKUP_ADVICE,
    value: (s) => choiceShort('autoBackup', resolveAutoBackup(s.autoBackup)),
    reset: () => ({ autoBackup: undefined }),
  },
  {
    id: 'backup-bewaren',
    differs: (s) => resolveAutoBackupKeep(s.autoBackupKeep) !== AUTO_BACKUP_KEEP_ADVICE,
    value: (s) => choiceShort('autoBackupKeep', resolveAutoBackupKeep(s.autoBackupKeep)),
    reset: () => ({ autoBackupKeep: undefined }),
  },
  {
    id: 'voorstellen-opruimen',
    differs: (s) => resolveProposalTidyMonths(s.proposalTidyMonths) !== DEFAULT_PROPOSAL_TIDY_MONTHS,
    value: (s) => choiceShort('voorstellenOpruimen', resolveProposalTidyMonths(s.proposalTidyMonths)),
    reset: () => ({ proposalTidyMonths: undefined }),
  },
  {
    id: 'oude-lopen-periode',
    differs: (s) => resolveOldRunsMonths(s.oldRunsMonths) !== DEFAULT_OLD_RUNS_MONTHS,
    value: (s) => choiceShort('oudeLopenPeriode', resolveOldRunsMonths(s.oldRunsMonths)),
    reset: () => ({ oldRunsMonths: undefined }),
  },
];

// De lijst met de titel en de groep uit de verklaring. Een test (settingsDiff.test.ts) bewaakt dat elke regel er een
// heeft; zonder verklaring blijft de id de titel, zodat Aangepaste instellingen nooit leeg of stuk is.
export const ADVICE_SPECS: AdviceSpec[] = RULES.map((rule) => {
  const def = DEFS[rule.id];
  return { ...rule, title: def ? (def.adviceTitle ?? def.title) : rule.id, page: def?.page ?? 'planning' };
});

// ---- de functies -------------------------------------------------------------------------

function resetPatchOf(spec: AdviceSpec, s: AppSettings): Partial<AppSettings> {
  return spec.reset(s);
}

// De waarde van het advies, in dezelfde woorden als de waarde van nu.
function adviceText(spec: AdviceSpec, s: AppSettings): string {
  return spec.value({ ...s, ...resetPatchOf(spec, s) });
}

// Alles wat anders staat dan het advies, in de volgorde van de lijst.
export function adviceDifferences(s: AppSettings): AdviceDifference[] {
  return ADVICE_SPECS.filter((spec) => spec.differs(s)).map((spec) => ({
    id: spec.id,
    title: spec.title,
    page: spec.page,
    value: spec.value(s),
    advice: adviceText(spec, s),
    plan: spec.plan === true,
  }));
}

// Hoeveel van deze instellingen staan anders (voor de samenvatting van een blad).
export const countDifferences = (ids: string[], s: AppSettings): number => ADVICE_SPECS.filter((spec) => ids.includes(spec.id) && spec.differs(s)).length;

// De wijziging die de gevraagde instellingen terugzet, gesplitst: wat meteen kan (`now`)
// en wat de planning raakt (`plan`, eerst een voorstel). Alleen wat nu echt afwijkt gaat mee.
export function resetPatch(s: AppSettings, ids: string[]): { now: Partial<AppSettings>; plan: Partial<AppSettings>; planTitles: string[] } {
  let nowState = s;
  let planState = s;
  const now: Partial<AppSettings> = {};
  const plan: Partial<AppSettings> = {};
  const planTitles: string[] = [];
  for (const spec of ADVICE_SPECS) {
    if (!ids.includes(spec.id) || !spec.differs(s)) continue;
    if (spec.plan) {
      const patch = resetPatchOf(spec, planState);
      Object.assign(plan, patch);
      planState = { ...planState, ...patch };
      planTitles.push(spec.title);
    } else {
      const patch = resetPatchOf(spec, nowState);
      Object.assign(now, patch);
      nowState = { ...nowState, ...patch };
    }
  }
  return { now, plan, planTitles };
}

// De uitkomst van terugzetten (components/settings/useAdviceReset.tsx). Wat de planning niet raakt staat meteen
// op het advies; wat haar wel raakt wacht op Akkoord. Liever niet laat dat laatste zoals het was.
export const RESET_NOW_NOTE = 'Terug naar het advies. Je planning verandert hier niet door.';
export function resetDeclinedNote(othersReset: boolean): string {
  return othersReset
    ? 'Wat je planning raakt, blijft zoals het was. De andere instellingen staan weer op het advies.'
    : 'Je instellingen en je planning blijven zoals ze waren.';
}

// Alle verschillen van één groep (voor "Alles in deze groep terug naar het advies").
export const differenceIdsOnPage = (s: AppSettings, page: SettingsPageId): string[] => adviceDifferences(s).filter((d) => d.page === page).map((d) => d.id);
