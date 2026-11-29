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

import { resolveLegLearning } from './legIndexLearning';
import { resolveMapGround } from './routeMap';
import { isDefaultOrder, resolveCardOrder } from './cardOrder';
import type { AppSettings } from '../storage/database';
import { choiceShort, type ChoiceId } from '../data/settingsChoices';
import type { SettingsPageId } from '../data/settingsLayout';
import { bootGoalKm } from './bootBreakIn';
import { locationEnabled } from './locationSetting';
import { AUTO_BACKUP_ADVICE, AUTO_BACKUP_KEEP_ADVICE, resolveAutoBackup, resolveAutoBackupKeep } from './autoBackup';
import { resolveFigureSetting } from './figureSettings';
import { resolveIntensityCounting } from './intensitySettings';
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
import { strengthTrainingOn } from './strengthTraining';
import { BEGINNER_BUILD_ADVICE, resolveBeginnerBuild, startBuildPatch } from './beginnerStart';

export interface AdviceSpec {
  // Een id uit de index (settingsIndex.ts): zo vindt de kaart de plek van de instelling.
  id: string;
  title: string;
  page: SettingsPageId;
  // Raakt de planning: terugzetten gaat via een voorstel met Akkoord.
  plan?: boolean;
  differs: (s: AppSettings) => boolean;
  value: (s: AppSettings) => string;
  reset: (s: AppSettings) => Partial<AppSettings>;
}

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
  title: string,
  page: SettingsPageId,
  key: K,
  fallback: NonNullable<AppSettings[K]>,
  text: (v: NonNullable<AppSettings[K]>) => string,
  opts: { plan?: boolean; resetTo?: AppSettings[K] } = {},
): AdviceSpec {
  const read = (s: AppSettings) => (s[key] ?? fallback) as NonNullable<AppSettings[K]>;
  return {
    id, title, page, plan: opts.plan,
    differs: (s) => !same(read(s), fallback) && !fromStart(s, key),
    value: (s) => text(read(s)),
    reset: () => ({ [key]: 'resetTo' in opts ? opts.resetTo : undefined }) as Partial<AppSettings>,
  };
}

const flag = <K extends keyof AppSettings>(id: string, title: string, page: SettingsPageId, key: K, opts: { fallback?: boolean; resetTo?: boolean } = {}) =>
  plain(id, title, page, key, (opts.fallback ?? true) as NonNullable<AppSettings[K]>, (v) => onOff(v === true), { resetTo: opts.resetTo as AppSettings[K] });

const choice = <K extends keyof AppSettings>(id: string, title: string, page: SettingsPageId, key: K, fallback: NonNullable<AppSettings[K]>, choiceId: ChoiceId, plan?: boolean) =>
  plain(id, title, page, key, fallback, (v) => choiceShort(choiceId, v as string | number), { plan });

// Een sleutel van "Kracht meerekenen" (strengthModel), gelezen via de resolve-functie.
const DEFAULT_STRENGTH = resolveStrengthSettings(undefined) as unknown as Record<string, unknown>;
function strengthSpec(id: string, title: string, key: string, text: (v: never) => string, extraKeys: string[] = []): AdviceSpec {
  const read = (s: AppSettings) => (resolveStrengthSettings(s.strengthModel) as unknown as Record<string, unknown>)[key];
  return {
    id, title, page: 'forge',
    differs: (s) => !same(read(s), DEFAULT_STRENGTH[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ strengthModel: omit<StrengthSettings>(s.strengthModel, key, ...extraKeys) ?? {} }),
  };
}
const strengthFlag = (id: string, title: string, key: string) => strengthSpec(id, title, key, (v: boolean) => onOff(v));
const strengthChoice = (id: string, title: string, key: string, choiceId: ChoiceId, extraKeys?: string[]) =>
  strengthSpec(id, title, key, (v: string | number) => choiceShort(choiceId, v), extraKeys);

// Een sleutel van "Overzichten en vragen" (overviews).
const DEFAULT_OVERVIEWS = resolveOverviews(undefined) as Record<string, unknown>;
function overviewSpec(id: string, title: string, key: keyof OverviewSettings, text: (v: never) => string): AdviceSpec {
  const read = (s: AppSettings) => (resolveOverviews(s.overviews) as Record<string, unknown>)[key];
  return {
    id, title, page: 'vandaag',
    differs: (s) => !same(read(s), DEFAULT_OVERVIEWS[key]),
    value: (s) => (text as (v: unknown) => string)(read(s)),
    reset: (s) => ({ overviews: omit<OverviewSettings>(s.overviews, key) }),
  };
}
const overviewFlag = (id: string, title: string, key: keyof OverviewSettings) => overviewSpec(id, title, key, (v: boolean) => onOff(v));

// Loopinzicht (runInsight).
const insightFlag = (id: string, title: string, key: 'enabled' | 'weather' | 'chestStrap'): AdviceSpec => ({
  id, title, page: 'vandaag',
  differs: (s) => resolveRunInsight(s.runInsight)[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight)[key]),
  reset: (s) => ({ runInsight: omit(s.runInsight, key) }),
});
const detailFlag = (id: string, title: string, key: 'show' | 'patterns' | 'advice'): AdviceSpec => ({
  id, title, page: 'vandaag',
  differs: (s) => resolveRunInsight(s.runInsight).detail[key] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: omit(s.runInsight?.detail, key) } }),
});
const formFlag = (id: string, title: string, key: RunFormSwitch): AdviceSpec => ({
  id, title, page: 'vandaag',
  differs: (s) => resolveRunInsight(s.runInsight).detail.form[key] !== DEFAULT_RUN_DETAIL_SCREEN.form[key],
  value: (s) => onOff(resolveRunInsight(s.runInsight).detail.form[key]),
  reset: (s) => ({ runInsight: { ...s.runInsight, detail: { ...s.runInsight?.detail, form: omit(s.runInsight?.detail?.form, key) } } }),
});
const insightTopic = (id: string, title: string, topic: InsightTopicSwitch): AdviceSpec => ({
  id, title, page: 'vandaag',
  differs: (s) => resolveRunInsight(s.runInsight).topics[topic] !== true,
  value: (s) => onOff(resolveRunInsight(s.runInsight).topics[topic]),
  reset: (s) => ({ runInsight: { ...s.runInsight, topics: omit(s.runInsight?.topics, topic) } }),
});

// ---- de lijst ----------------------------------------------------------------------------

export const ADVICE_SPECS: AdviceSpec[] = [
  // Planning
  choice('wijzigingen', 'Wijzigingen', 'planning', 'changeApplyMode', 'auto_small', 'wijzigingen'),
  choice('ambitie', 'Ambitie', 'planning', 'ambition', 'standaard', 'ambitie', true),
  choice('lange-loop', 'Groei van de lange loop', 'planning', 'longRunGrowth', 'weekly', 'langeLoopGroei', true),
  choice('rustdag-doen', 'Op je rustdag', 'planning', 'restDayMode', 'rest', 'rustdagDoen', true),
  flag('rustdag-schuift', 'Rustdag schuift mee', 'planning', 'restDayFollows'),
  plain('zware-dingen', 'Benen en een zware loop', 'planning', 'hardSameDay', false as boolean, (v) => onOff(v === true), { plan: true }),
  // Kracht uit mag, met een waarschuwing (engine/strengthTraining.ts); terug naar aan is een voorstel dat je
  // krachttrainingen terugzet (components/settings/useAdviceReset.tsx).
  {
    id: 'krachttraining', title: 'Krachttraining', page: 'planning', plan: true,
    differs: (s) => !strengthTrainingOn(s),
    value: (s) => onOff(strengthTrainingOn(s)),
    reset: () => ({ strengthTraining: undefined }),
  },
  plain('lange-loop-benen', 'Beenkracht de dag na de lange duurloop', 'planning', 'longRunThenLegs', false as boolean, (v) => onOff(v === true), { plan: true }),
  // Of een voorstel na een zware sport blijft tot je kiest: verandert je planning niet, dus meteen terug.
  choice('sport-voorstel', 'Voorstel na een zware sport', 'planning', 'sportRestKeep', 'blijft', 'sportVoorstel'),

  // Doel en tochten
  {
    id: 'weekbudget', title: 'Weekbudget', page: 'doel',
    differs: (s) => { const c = resolveWeekBudget(s.weekBudget); return c.minutes !== undefined || c.strength !== undefined || !c.doubleHard; },
    value: (s) => budgetText(settingBudget(s).budget, strengthTrainingOn(s)),
    reset: () => ({ weekBudget: undefined }),
  },
  {
    id: 'golven', title: 'Golven', page: 'doel', plan: true,
    differs: (s) => { const w = resolveWaveSettings(s.waves); return w.length !== ADVICE_WAVE_LENGTH || !w.lightWeek; },
    value: (s) => { const w = resolveWaveSettings(s.waves); return `${w.length} weken${w.lightWeek ? '' : ', zonder lichte week'}`; },
    reset: () => ({ waves: undefined }),
  },
  choice('beginnersstart', 'Beginnersstart', 'doel', 'beginnerStart', 'auto', 'beginnersstart', true),
  // Alleen een gekozen Gewoon wijkt af. Zonder keuze is er nog niets gekozen: een verse telefoon staat op het advies,
  // en een start die al liep blijft gewoon tot een Akkoord (engine/beginnerStart.ts#resolveBeginnerBuild).
  {
    id: 'opbouw-start', title: 'Opbouw van de start', page: 'doel', plan: true,
    differs: (s) => s.beginnerBuild !== undefined && resolveBeginnerBuild(s.beginnerBuild) !== BEGINNER_BUILD_ADVICE,
    value: (s) => choiceShort('opbouwStart', resolveBeginnerBuild(s.beginnerBuild)),
    reset: () => startBuildPatch(BEGINNER_BUILD_ADVICE),
  },
  choice('lange-zondag', 'De lange zondag', 'doel', 'longSundaySession', 'hike', 'langeZondag', true),
  choice('na-hoofddoel', 'Na je hoofddoel', 'doel', 'afterMainGoal', 'stop', 'naHoofddoel', true),
  flag('seizoensstrook', 'Seizoensstrook tonen', 'doel', 'showSeasonStrip'),
  flag('vaardigheidsdoelen', 'Calisthenicsdoelen tonen', 'doel', 'showSkillGoals'),
  flag('volgende-tocht', 'Volgende tocht op Vandaag', 'doel', 'showNextTrek'),
  flag('water-per-etappe', 'Water per etappe tonen', 'doel', 'showStageWater'),
  choice('rust-na-tocht', 'Rust na een bergtocht', 'doel', 'trekLegRest', 'soft', 'rustNaTocht', true),
  choice('afdaalklok', 'Afdaalklok', 'doel', 'descentClock', 'advies', 'afdaalklok'),
  choice('ijktocht', 'IJktocht', 'doel', 'calibrationHike', 'zes', 'ijktocht'),
  choice('vakantie-opzij', 'Opzij voor een vakantie', 'planning', 'leaveCrowding', 'drop', 'vakantieOpzij', true),
  choice('sport-duur', 'Duur aanpassen na een sport', 'planning', 'sportDurationChange', 'propose', 'sportDuur', true),
  choice('vakantie-schuiven', 'Rond een vakantie schuiven', 'planning', 'leaveAround', 'wide', 'vakantieSchuiven', true),
  choice('zonder-sportschool', 'Kracht zonder sportschool', 'planning', 'noGymStrength', 'bodyweight', 'zonderSportschool'),
  choice('vakantie-achteraf', 'Periode achteraf vastleggen', 'planning', 'leaveBackfill', 'four_weeks', 'vakantieAchteraf'),
  flag('feestdagen', 'Feestdagen voorstellen', 'planning', 'publicHolidayOffers'),
  choice('feestdagen-land', 'Land van je feestdagen', 'planning', 'publicHolidayCountry', 'NL', 'feestdagenLand'),
  {
    id: 'bergschoenen', title: 'Bergschoenen inlopen', page: 'doel',
    differs: (s) => bootGoalKm(s.bootBreakInKm) !== bootGoalKm(undefined),
    value: (s) => `${bootGoalKm(s.bootBreakInKm)} km`,
    reset: () => ({ bootBreakInKm: undefined }),
  },
  flag('bergschoenen-herinnering', 'Herinnering bij lange tochten', 'doel', 'bootBreakInReminder'),

  // Forge
  strengthFlag('forge', 'Kracht meerekenen', 'enabled'),
  strengthChoice('forge-volgorde', 'Eerst ophogen', 'progression', 'volgorde'),
  strengthChoice('forge-sets', 'Werksets', 'workSets', 'werksets'),
  strengthChoice('forge-opwarmen', 'Opwarmen', 'warmup', 'opwarmen'),
  strengthChoice('forge-opwarmbereik', 'Opwarmen per', 'warmupScope', 'opwarmbereik'),
  strengthFlag('forge-opwarmset-later', 'Opwarmset later dempen', 'warmupMuted'),
  strengthChoice('forge-vermoeidheid', 'Vermoeidheid per set', 'fatigue', 'vermoeidheid'),
  strengthFlag('forge-pauze', 'Na een pauze lichter beginnen', 'lighterAfterBreak'),
  strengthFlag('forge-rekent-mee', 'Forge rekent mee', 'reckon'),
  strengthFlag('standen-onthouden', 'Standen onthouden', 'learnStands'),
  strengthFlag('forge-afvinken-doel', 'Afvinken telt als het doel', 'assumedCounts'),
  strengthFlag('forge-tussen-oefeningen', 'Vermoeidheid tussen oefeningen', 'crossFatigue'),
  strengthFlag('forge-bereik', 'Bereik verbreden', 'widenRange'),
  strengthChoice('forge-schatting', 'Sets die meetellen', 'estimateUpTo', 'schatting'),
  strengthChoice('forge-leren', 'Gewichten van toestellen', 'stackWeights', 'forgeLeren', ['learnStacks']),
  strengthChoice('forge-dumbbells', 'Dumbbells in je log', 'dumbbellLog', 'dumbbellLog'),
  strengthChoice('opwarm-timer', 'Timer bij de warming-up', 'warmupTimer', 'opwarmTimer'),
  strengthFlag('forge-rust', 'Rusttimer vanzelf', 'restAuto'),
  strengthChoice('forge-signaal', 'Signaal als de rust om is', 'restAlert', 'restsignaal'),
  strengthChoice('forge-geluid', 'Geluid na de rust', 'restSound', 'rustgeluid'),
  strengthChoice('forge-volume', 'Volume van de rustbel', 'restVolume', 'rustvolume'),
  strengthFlag('forge-vooraf', 'Vooraankondiging', 'restPreTick'),
  strengthFlag('forge-oefening-klank', 'Klank bij nieuwe oefening', 'restNextExercise'),
  strengthFlag('forge-scherm', 'Scherm aan tijdens je training', 'keepScreenOn'),
  strengthFlag('forge-bijsturen', 'Bijsturen in de training', 'adjustLive'),
  strengthFlag('forge-spotter', 'Zonder spotter', 'noSpotter'),
  strengthFlag('forge-bergspieren-aan', 'Spieren voor de berg', 'mountainMuscles'),
  strengthFlag('forge-enkel', 'Enkel en evenwicht', 'mountainBalance'),
  strengthChoice('forge-rir-vooraf', 'RIR vooraf invullen', 'rirPrefill', 'rirVooraf'),
  strengthChoice('forge-doorvoeren', 'Wijzigingen doorvoeren', 'carryMode', 'doorvoeren', ['carryWeights']),
  strengthFlag('forge-schijven', 'Schijven bij de set tonen', 'showPlates'),
  strengthChoice('forge-rir-snel', 'Hoeveel over na een set', 'quickRirMode', 'rirSnel', ['quickRir']),
  strengthFlag('forge-stappen', 'Stappen bij calisthenics', 'ladderRow'),
  strengthFlag('forge-netjes', 'Ging het netjes?', 'askClean'),
  strengthFlag('forge-band', 'Band bij optrekken en dip', 'askBand'),
  strengthFlag('forge-stapvoorstel', 'Stap voorstellen', 'stepProposal'),
  strengthChoice('forge-ijkset', 'IJkset', 'calibrationMode', 'ijkset', ['calibration']),
  strengthFlag('forge-kent-je', 'Hoe goed kent Forge je', 'knowsYou'),
  strengthFlag('forge-1rm', 'Geschatte 1RM tonen', 'showOneRm'),
  strengthChoice('forge-weergave', 'Forge toont', 'oneRmView', 'forgeWeergave'),
  strengthFlag('forge-1rm-macrofactor', 'MacroFactor-1RM erbij tonen', 'showMacroFactorOneRm'),
  strengthChoice('forge-vergelijken', 'Vergelijken met', 'compareWeeks', 'forgeVergelijken'),
  strengthFlag('forge-extras', 'Wat er verder veranderde', 'showExtras'),
  strengthFlag('forge-lijntjes', 'Lijntjes in de lijst', 'showTrendLines'),
  strengthChoice('forge-volgorde-lijst', 'Volgorde van de oefeningen', 'listSort', 'forgeVolgorde'),
  strengthChoice('forge-woorden', 'Woorden in Forge', 'words', 'forgeWoorden'),
  strengthFlag('forge-naast', 'Voorstel naast MacroFactor', 'showComparison'),

  // Lichaam
  flag('vetpercentage', 'Vetpercentage tonen', 'lichaam', 'showBodyFat'),
  flag('gewicht-kaart', 'Gewicht op Je stand', 'lichaam', 'weightCard'),
  choice('gewicht-eigen', 'Gewicht bij eigen gewicht', 'lichaam', 'weightForLoad', 'trend', 'gewichtEigen'),
  choice('gewicht-periode', 'Overzicht Gewicht opent op', 'lichaam', 'weightRange', '4w', 'gewichtPeriode'),
  flag('gewichtstrend', 'Gewichtstrend gebruiken', 'lichaam', 'weightTrend'),
  {
    id: 'figuur', title: 'Figuur', page: 'lichaam',
    differs: (s) => resolveFigureSetting(s) !== 'auto',
    value: (s) => choiceShort('figuur', resolveFigureSetting(s)),
    reset: () => ({ figure: undefined }),
  },
  flag('wat-teken', 'Training wijkt af', 'lichaam', 'influenceSign'),
  choice('wat-oorzaak', 'Mogelijke oorzaak', 'lichaam', 'influenceCause', 'patroon', 'oorzaak'),
  flag('wat-overzicht', 'Op Je stand', 'lichaam', 'influenceOverview'),
  flag('wat-test', 'Test verschuiven', 'lichaam', 'influenceTestMove'),
  flag('wat-namen', 'Voorbeelden bij naam noemen', 'lichaam', 'influenceNames'),
  {
    id: 'intensiteit', title: 'Intensiteit tellen', page: 'lichaam',
    differs: (s) => resolveIntensityCounting(s) !== 'heartrate',
    value: (s) => choiceShort('intensiteit', resolveIntensityCounting(s)),
    reset: () => ({ intensityCounting: undefined }),
  },

  // Vandaag en meldingen
  overviewFlag('ochtendcheck', 'Ochtendcheck', 'morningCheckIn'),
  overviewFlag('ochtendkaart', 'Ochtendkaart', 'morningCard'),
  overviewFlag('benen-na-test', 'Benen vragen na een test', 'legsAfterEffort'),
  overviewSpec('ochtend-vanaf', 'Ochtend begint om', 'morningCardFrom', (v: string) => choiceShort('ochtendVanaf', v)),
  choice('boven-missie', 'Kaarten boven de missie', 'vandaag', 'cardsAboveMission', 1, 'bovenMissie'),
  flag('zweet-vragen', 'Zweetverlies vragen', 'vandaag', 'askSweat'),
  flag('advies-blad', 'Belangrijk advies als blad', 'vandaag', 'firstAdviceSheet'),
  flag('twijfeltest', 'Twijfeltest eerst vragen', 'planning', 'askDoubtTest'),
  flag('nieuwe-test', 'Nieuwe test voorstellen bij stilstand', 'planning', 'newTestOnStops'),
  choice('rustiger-instap', 'Rustiger instap na een pauze', 'lichaam', 'reentry', 'three_quarters', 'rustigerInstap'),
  flag('rustdag-terug', 'Rustdag terugzetten voorstellen', 'planning', 'restDayBack'),
  flag('week-vol', 'Vragen als je week te vol wordt', 'planning', 'fullWeekAsk'),
  choice('niet-doorgegaan', 'Training die niet doorging', 'planning', 'missedTraining', 'ask', 'nietDoorgegaan'),
  choice('niet-doorgegaan-dagen', 'Na hoeveel dagen', 'planning', 'missedTrainingDays', 2, 'nietDoorgegaanDagen'),
  flag('log-koppelen', 'Log op een andere dag koppelen', 'planning', 'missedLink'),
  flag('instap-rustdag', 'Gemiste training op je rustdag', 'planning', 'reentryCatchUp'),
  flag('trillen', 'Trillen', 'vandaag', 'haptics'),
  flag('rust-melding', 'Einde van de rust', 'vandaag', 'restNotice'),
  flag('weekmelding', 'Weekmelding op zondag', 'vandaag', 'weekNotice'),
  choice('weekmelding-tijd', 'Tijd van de weekmelding', 'vandaag', 'weekNoticeTime', '19:00', 'weekmeldingTijd'),
  flag('avond-ervoor', 'De avond ervoor', 'vandaag', 'eveningBefore'),
  choice('avond-ervoor-tijd', 'Avond begint om', 'vandaag', 'eveningBeforeTime', '20:00', 'avondVanaf'),
  flag('avond-melding', 'Melding de avond ervoor', 'vandaag', 'eveningNotice', { fallback: false }),
  flag('auto-bijwerken', 'Automatisch bijwerken', 'gegevens', 'autoUpdate'),
  flag('weekvoorstel', 'Voorstel bij een probleem in de week', 'planning', 'weekFixProposal'),
  choice('week-na-keuze', 'Melding na jouw keuze', 'planning', 'weekAfterChoice', 'mine', 'weekNaKeuze'),
  {
    id: 'volgorde-stand', title: 'Volgorde van Je stand', page: 'planning',
    differs: (s) => !isDefaultOrder('stand', resolveCardOrder('stand', s.cardOrder)),
    value: () => 'Eigen volgorde',
    reset: () => ({ cardOrder: undefined }),
  },
  choice('forge-oefeningen', 'Oefeningen in een training', 'forge', 'forgeLayout', 'scherm', 'forgeOefeningen'),
  choice('forge-verloop', 'Verloop toont', 'forge', 'forgeLogView', 'wijzigingen', 'forgeVerloop'),
  choice('forge-onderbreking', 'Lange onderbreking vragen na', 'forge', 'forgeLongBreak', 45, 'forgeOnderbreking'),
  choice('forge-concept', 'Training bewaren als concept na', 'forge', 'forgeLeftAfter', 12, 'forgeConcept'),
  choice('forge-grens-kracht', 'Gewone krachttraining', 'forge', 'forgeCapStrength', 0, 'grensKracht'),
  choice('forge-grens-been', 'Beendag', 'forge', 'forgeCapLegs', 0, 'grensBeen'),
  flag('forge-vegen', 'Vegen om te verwijderen', 'forge', 'forgeSwipeDelete'),
  flag('slepen-week', 'Trainingen slepen in Week', 'planning', 'dragWeek'),
  choice('loslaten-training', 'Loslaten op een training', 'planning', 'dropOnTraining', 'swap', 'loslaten'),
  choice('klaar-weging', 'Weging bij een doeltijd', 'doel', 'readinessWeighting', 'speed', 'klaarWeging'),
  choice('klaar-groei', 'Groei bij het rekenen', 'doel', 'goalGrowth', 'average', 'klaarGroei'),
  choice('klaar-marge', 'Marge bij een tijdslimiet', 'doel', 'limitMargin', 'ten', 'klaarMarge'),
  flag('doeltijd-voorstel', 'Doeltijd aanpassen voorstellen', 'doel', 'proposeTargetTime'),
  flag('racedag', 'Racedag-blad', 'doel', 'raceDay'),
  choice('test-rust', 'Rust voor een test', 'planning', 'testRest', 72, 'testRust', true),
  choice('test-stilstaan', 'Stilstaan bij een testloop', 'planning', 'testStops', 'skip', 'testStilstaan'),
  choice('drempel-uit-test', 'Drempel uit je test', 'planning', 'lthrFactor', 'careful', 'drempelUitTest'),
  choice('test-zonder-band', 'Test zonder borstband', 'planning', 'noStrapTest', 'skip', 'testZonderBand'),
  flag('test-klaar-melden', 'Melden op een testdag', 'planning', 'testReadyLine'),
  flag('korte-test', 'Korte test', 'planning', 'shortTest'),
  flag('korte-nacht', 'Vragen bij een korte nacht', 'vandaag', 'askShortNight'),
  overviewFlag('weekterugblik', 'Weekterugblik', 'weekReview'),
  overviewSpec('weekterugblik-dag', 'Dag van de terugblik', 'weekReviewDay', (v: string) => choiceShort('terugblikDag', v)),
  choice('forge-plaatjes', 'Plaatjes bij oefeningen', 'forge', 'exerciseArt', 'beide', 'plaatjes'),
  flag('forge-uitleg-open', 'Uitleg standaard uitgeklapt', 'forge', 'guideOpen', { fallback: false }),
  choice('lijfvraag', 'Hoe voelt je lijf?', 'vandaag', 'bodyCheck', 'reden', 'lijfvraag'),
  choice('korter-vandaag', 'Minder tijd vandaag', 'vandaag', 'shorterToday', 'kern', 'korterVandaag'),
  choice('vragen-na-loop', 'Vragen na je loop', 'vandaag', 'afterRunQuestions', 'short', 'vragenNaLoop'),
  choice('reistaak-vandaag', 'Reistaak op Vandaag', 'vandaag', 'journeyOnToday', 'last-week', 'reistaakVandaag'),
  flag('zones-na-test', 'Zones bijwerken na een test', 'planning', 'zonesAfterTest'),
  choice('lichterbenen', 'Lichter bij vermoeide benen', 'vandaag', 'legEase', 'voorstel', 'lichterbenen'),
  choice('lichterbenen-hoe', 'Hoe licht', 'vandaag', 'legEaseHow', 'standaard', 'lichterbenenHoe'),
  overviewFlag('weekvraag', 'Vraag van de week', 'weeklyQuestion'),
  overviewFlag('weerregel', 'Weer bij je training', 'weatherLine'),
  overviewFlag('beste-moment', 'Beste moment tonen', 'bestMoment'),
  overviewFlag('weer-plek', 'Weer van de gekozen plek', 'placeWeather'),
  overviewFlag('weerruil', 'Ruilen bij slecht weer', 'weatherSwap'),
  flag('weeralarm', 'Weerwaarschuwingen', 'vandaag', 'weatherWarnings'),
  flag('lawinegevaar', 'Lawinegevaar', 'vandaag', 'avalancheBulletin'),
  overviewFlag('regen-uur', 'Regen in het komende uur', 'rainSoon'),
  overviewFlag('heuvels-buurt', 'Heuvels en trappen in de buurt', 'hillsNearby'),
  flag('route-voorstel', 'Route voorstellen', 'vandaag', 'routeProposal'),
  choice('route-soort', 'Welke lus eerst', 'vandaag', 'routeStyle', 'adventure', 'routeSoort'),
  choice('route-start', 'Startpunt van je lus', 'vandaag', 'routeStart', 'here', 'routeStart'),
  choice('route-zoeken', 'Lus zoeken', 'vandaag', 'routeSearch', 'open', 'routeZoeken'),
  choice('wandel-afstand', 'Afstand van een wandeling', 'vandaag', 'walkPlanKm', 5, 'wandelAfstand'),
  choice('route-voorrang', 'Wat gaat voor in een lus', 'vandaag', 'routeLoopPriority', 'auto', 'routeVoorrang'),
  choice('rijtijd-heuvels', 'Rijtijd naar heuvels', 'vandaag', 'routeDriveMinutes', 30, 'rijtijdHeuvels'),
  choice('rijden-advies', 'Wanneer adviseert de app de rit', 'vandaag', 'routeDriveFactor', 3, 'rijAdvies'),
  choice('langer-voor-rit', 'Langer maken voor de rit', 'vandaag', 'routeLongerForDrive', 'on', 'langerVoorRit'),
  choice('langer-voor-hoogte', 'Langer voor hoogtemeters', 'vandaag', 'routeAscentLength', 1.3, 'langerVoorHoogte'),
  flag('route-grote-wegen', 'Grote wegen mijden', 'vandaag', 'routeAvoidBigRoads'),
  flag('route-wind', 'Wind bepaalt de richting', 'vandaag', 'routeWind'),
  flag('route-donker', 'Terug voor het donker', 'vandaag', 'routeBackBeforeDark'),
  flag('plek-onthouden', 'Gekozen plek onthouden', 'vandaag', 'rememberStartPlace'),
  {
    // Eén instelling in twee velden (engine/routeMap.ts#resolveMapGround).
    id: 'route-kaart', title: 'Ondergrond van de kaart', page: 'vandaag',
    differs: (s) => resolveMapGround(s) !== 'dark',
    value: (s) => choiceShort('routeKaart', resolveMapGround(s)),
    reset: () => ({ routeMapBase: undefined, routeMapPhoto: undefined }),
  },
  overviewFlag('maanstand', 'Maanstand bij een avondtocht', 'moonLine'),
  overviewFlag('uv-hoogte', 'UV en hoogte bij buiten', 'uvAltitude'),
  overviewFlag('kledingadvies', 'Kledingadvies', 'clothingAdvice'),
  overviewFlag('citaten', 'Citaat', 'completionMoment'),
  flag('geluid', 'Geluid', 'vandaag', 'introSoundEnabled', { resetTo: true }),
  {
    id: 'dagcitaat', title: 'Citaat op Vandaag', page: 'vandaag',
    differs: (s) => resolveQuoteLanguage(s) !== 'en',
    value: (s) => choiceShort('dagcitaat', resolveQuoteLanguage(s)),
    reset: () => ({ quoteLanguage: undefined }),
  },
  {
    id: 'beweging', title: 'Beweging', page: 'vandaag',
    differs: (s) => resolveMotion(s) !== 'full',
    value: (s) => choiceShort('beweging', resolveMotion(s)),
    reset: () => ({ motion: undefined }),
  },
  {
    id: 'lucht', title: 'Lucht bovenaan', page: 'vandaag',
    differs: (s) => resolveSky(s).sky !== 'auto',
    value: (s) => choiceShort('lucht', resolveSky(s).sky),
    reset: () => ({ sky: undefined }),
  },
  {
    id: 'lucht-vanaf', title: 'Donker vanaf', page: 'vandaag',
    differs: (s) => resolveSky(s).nightFrom !== 'zon',
    value: (s) => choiceShort('luchtVanaf', resolveSky(s).nightFrom),
    reset: () => ({ skyNightFrom: undefined }),
  },
  insightFlag('loopinzicht', 'Inzicht na een training', 'enabled'),
  insightTopic('loop-efficientie', 'Efficiëntie', 'efficiency'),
  insightTopic('loop-langedagen', 'Lange dagen', 'longDays'),
  insightTopic('loop-berg', 'Bergop en bergaf', 'climbing'),
  insightTopic('loop-vorm', 'Pas en vorm', 'form'),
  detailFlag('run-detail', 'Run in detail', 'show'),
  detailFlag('run-detail-patronen', 'Run in detail: patronen', 'patterns'),
  detailFlag('run-detail-advies', 'Run in detail: advies', 'advice'),
  formFlag('loopvorm-cadans', 'Loopvorm: cadans', 'cadence'),
  formFlag('loopvorm-grondcontact', 'Loopvorm: grondcontact', 'stanceTimeMs'),
  formFlag('loopvorm-staplengte', 'Loopvorm: staplengte', 'stepLengthM'),
  formFlag('loopvorm-oscillatie', 'Loopvorm: op en neer', 'oscillationMm'),
  formFlag('loopvorm-balans', 'Loopvorm: balans', 'stanceBalanceLeftPct'),
  insightFlag('loopweer', 'Weer erbij zoeken', 'weather'),
  insightFlag('borstband', 'Hartslag van de borstband', 'chestStrap'),
  {
    id: 'terugknop', title: 'Terugknop op een tab', page: 'vandaag',
    differs: (s) => resolveNavigation(s).tabBack !== 'today',
    value: (s) => choiceShort('terugknop', resolveNavigation(s).tabBack),
    reset: () => ({ tabBack: undefined }),
  },
  {
    id: 'hervatten', title: 'Na een herstart', page: 'vandaag',
    differs: (s) => resolveNavigation(s).resumeMinutes !== resolveNavigation(undefined).resumeMinutes,
    value: (s) => resumeLabel(resolveNavigation(s).resumeMinutes),
    reset: () => ({ resumeMinutes: undefined }),
  },

  // Koppelingen
  flag('horloge-gedaan-weghalen', 'Gedane trainingen weghalen', 'koppelingen', 'watchRemoveDone'),
  flag('horloge-eigen-workout', 'Eigen workout bij een andere manier', 'koppelingen', 'watchPlaceWorkout'),
  flag('horloge-wandel-hartslag', 'Hartslag bij wandelen', 'koppelingen', 'watchWalkBpm'),
  flag('korte-test-horloge', 'Korte test als workout', 'koppelingen', 'shortTestWatch'),
  {
    id: 'horloge-status', title: 'Status van het versturen', page: 'koppelingen',
    differs: (s) => s.showWatchStatus === false || s.showWatchStatusOnWeek === false,
    value: (s) => onOff(s.showWatchStatus !== false && s.showWatchStatusOnWeek !== false),
    reset: () => ({ showWatchStatus: undefined, showWatchStatusOnWeek: undefined }),
  },
  choice('horloge-voorvoegsel', 'Voorvoegsel voor de naam', 'koppelingen', 'watchNamePrefix', 'short', 'voorvoegsel'),
  {
    id: 'horloge-hartslag', title: 'Hartslag op je horloge', page: 'koppelingen',
    differs: (s) => resolveWatchHrMode({ mode: s.watchHeartRate }) !== 'ascend',
    value: (s) => choiceShort('hartslagHorloge', resolveWatchHrMode({ mode: s.watchHeartRate })),
    reset: () => ({ watchHeartRate: undefined }),
  },
  {
    id: 'horloge-rustige-loop', title: 'Rustige loop: ruime grens', page: 'koppelingen',
    differs: (s) => !resolveCalmRun({ calmRun: s.watchCalmRun }),
    value: (s) => onOff(resolveCalmRun({ calmRun: s.watchCalmRun })),
    reset: () => ({ watchCalmRun: undefined }),
  },
  flag('macrofactor-gewicht', 'Gewicht gebruiken', 'koppelingen', 'weightFromMacroFactor'),
  flag('health-connect-gewicht', 'Gewicht uit Health Connect', 'lichaam', 'weightFromHealthConnect'),
  flag('datavelden', 'Datavelden voor je horloge', 'koppelingen', 'watchFieldsShown'),
  flag('strava-tekst', 'Tekst voor Strava', 'koppelingen', 'stravaText'),
  choice('strava-tekst-inhoud', 'Wat erin staat', 'koppelingen', 'stravaTextParts', 'title-line', 'stravaInhoud'),
  flag('tempo-stukken', 'Tempo uit stabiele stukken', 'lichaam', 'tempoStablePieces'),
  flag('eten-onderweg', 'Eten onderweg', 'lichaam', 'fuelOnTheGo'),
  flag('reeksen-bewaren', 'Volledige reeks bewaren', 'gegevens', 'keepStreams'),
  {
    id: 'locatie', title: 'Je locatie', page: 'gegevens',
    differs: (s) => locationEnabled(s),
    value: (s) => onOff(locationEnabled(s)),
    reset: () => ({ locationOn: false }),
  },
  flag('vroeg-ziek', 'Vroeg ziek zien', 'lichaam', 'illnessSigns'),
  flag('vroeg-ziek-een', 'Vroeg ziek zien: één duidelijke ochtend', 'lichaam', 'illnessSignsOneMorning'),
  flag('hitte-tempo', 'Hitte bij je tempo', 'lichaam', 'heatPace'),
  flag('weekdag-patroon', 'Patronen per weekdag', 'lichaam', 'weekdayPattern'),
  flag('luchtkwaliteit', 'Luchtkwaliteit', 'lichaam', 'airQuality'),
  flag('ochtendregel', 'Twee van drie', 'lichaam', 'morningRule'),
  flag('ochtend-voorstel', 'Voorstel bij een slechte ochtend', 'lichaam', 'morningProposal'),
  flag('bergweer', 'Bergweer op hoogte', 'lichaam', 'mountainWeather'),
  flag('wennen-warmte', 'Wennen aan warmte', 'lichaam', 'heatAcclimation'),
  flag('tempocurve', 'Tempocurve tussen testen', 'lichaam', 'paceCurve'),
  flag('etappetijd-eigen', 'Etappetijd op je eigen tempo', 'lichaam', 'stageOwnPace'),
  flag('klimtempo', 'Je klimtempo', 'lichaam', 'climbPace'),
  {
    // Uit zet een rij met de standaard; terug naar aan kan een oude factor laten gelden (een back-up zonder
    // uit-rij), daarom plan: true en via het voorstel (engine/legIndexLearning.ts).
    id: 'beenindex-leert', title: 'Beenindex leert van je ochtenden', page: 'lichaam', plan: true,
    differs: (s) => resolveLegLearning(s.legIndexLearning) !== 'aan',
    value: (s) => onOff(resolveLegLearning(s.legIndexLearning) === 'aan'),
    reset: () => ({ legIndexLearning: undefined }),
  },
  flag('horloge-stil', 'Melden als je horloge stilvalt', 'koppelingen', 'watchSilence'),
  flag('horloge-soort', 'Soort van een loop toetsen', 'koppelingen', 'watchKindCheck'),
  flag('ochtend-backup', 'Ochtendgetallen in back-up', 'gegevens', 'morningInBackup'),
  {
    id: 'reeksen-backup', title: 'Reeksen in back-up', page: 'gegevens',
    differs: (s) => resolveStreamsBackup(s) !== DEFAULT_STREAMS_BACKUP,
    value: (s) => choiceShort('reeksenBackup', resolveStreamsBackup(s)),
    reset: () => ({ streamsBackup: undefined, streamsInBackup: undefined }),
  },
  {
    id: 'auto-backup', title: 'Automatische back-up', page: 'gegevens',
    differs: (s) => resolveAutoBackup(s.autoBackup) !== AUTO_BACKUP_ADVICE,
    value: (s) => choiceShort('autoBackup', resolveAutoBackup(s.autoBackup)),
    reset: () => ({ autoBackup: undefined }),
  },
  {
    id: 'backup-bewaren', title: 'Back-ups bewaren', page: 'gegevens',
    differs: (s) => resolveAutoBackupKeep(s.autoBackupKeep) !== AUTO_BACKUP_KEEP_ADVICE,
    value: (s) => choiceShort('autoBackupKeep', resolveAutoBackupKeep(s.autoBackupKeep)),
    reset: () => ({ autoBackupKeep: undefined }),
  },
  {
    id: 'voorstellen-opruimen', title: 'Oude voorstellen opruimen', page: 'gegevens',
    differs: (s) => resolveProposalTidyMonths(s.proposalTidyMonths) !== DEFAULT_PROPOSAL_TIDY_MONTHS,
    value: (s) => choiceShort('voorstellenOpruimen', resolveProposalTidyMonths(s.proposalTidyMonths)),
    reset: () => ({ proposalTidyMonths: undefined }),
  },
];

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
