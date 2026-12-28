import type { ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { AppSettings } from '../../../storage/core/database';
import { clearAscentAsks } from '../../../storage/running/ascentAsk';
import { LIGHT_PLAN_OFF } from '../../../engine/forge/program/strengthSettings/forgePlan';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { resolveWaveSettings, wavesPatch } from '../../../engine/planning/waves';
import type { OverviewSettings } from '../../../engine/settings/overviewSettings';
import type { ShownId } from '../../../engine/settings/shownSettings';
import type { RunDetailScreenSettings, RunInsightSettings } from '../../../engine/running/runInsightSettings';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import { useLegLearningSwitch } from '../useLegLearningSwitch';
import { useStrengthSave } from '../useStrengthSave';

type FlagOf<T> = { [K in keyof T]-?: [NonNullable<T[K]>] extends [boolean] ? K : never }[keyof T];
type Switch = (on: boolean) => void;

// What each switch of "Laat zien en vraagt" writes. An id of engine/settings/shownSettings.ts without a line here does
// not compile. Only the leg index can change your planning, so that one goes through a proposal first.
export function useShownSwitches(): { switches: Record<ShownId, Switch>; legNote: string | null; impact: ReactNode } {
  const { settings, updateSettings } = useAppData();
  const save = useStrengthSave();
  const leg = useLegLearningSwitch();
  const set = (patch: Partial<AppSettings>) => void updateSettings(patch);
  const flag = (key: FlagOf<AppSettings>): Switch => (on) => set({ [key]: on });
  // Adds only the changed key; what you did not touch stays absent and so means the default.
  const card = (key: FlagOf<OverviewSettings>): Switch => (on) => set({ overviews: { ...settings.overviews, [key]: on } });
  const forge = (key: FlagOf<StrengthSettings>, failed?: string): Switch => (on) => save({ [key]: on }, failed);
  const setInsight = (patch: Partial<RunInsightSettings>) => set({ runInsight: { ...settings.runInsight, ...patch } });
  const setDetail = (patch: Partial<RunDetailScreenSettings>) => setInsight({ detail: { ...settings.runInsight?.detail, ...patch } });
  const setCounting = (patch: AppSettings['sportCounting']) => set({ sportCounting: { ...settings.sportCounting, ...patch } });

  const switches: Record<ShownId, Switch> = {
    // Today
    'advies-blad': flag('firstAdviceSheet'),
    'avond-ervoor': flag('eveningBefore'),
    ochtendcheck: card('morningCheckIn'),
    ochtendkaart: card('morningCard'),
    'korte-nacht': flag('askShortNight'),
    'benen-na-test': card('legsAfterEffort'),
    ochtendregel: flag('morningRule'),
    'ochtend-voorstel': flag('morningProposal'),
    'vroeg-ziek': flag('illnessSigns'),
    weekterugblik: card('weekReview'),
    'volgende-tocht': flag('showNextTrek'),
    dagweer: card('dayWeather'),
    'horloge-stil': flag('watchSilence'),
    // Week
    weekvoorstel: flag('weekFixProposal'),
    'week-vol': flag('fullWeekAsk'),
    'weekdag-patroon': flag('weekdayPattern'),
    'rustdag-schuift': flag('restDayFollows'),
    'rustdag-terug': flag('restDayBack'),
    'rustdag-ritme': flag('restDayRhythm'),
    'log-koppelen': flag('missedLink'),
    'instap-rustdag': flag('reentryCatchUp'),
    samenvoegen: forge('mergeMissed', 'Samenvoegen staat nog zoals het stond.'),
    bijvullen: forge('topUpMissed', 'Bijvullen staat nog zoals het stond.'),
    weerruil: card('weatherSwap'),
    'wat-test': flag('influenceTestMove'),
    // With your training
    weerregel: card('weatherLine'),
    'beste-moment': card('bestMoment'),
    'hitte-tempo': flag('heatPace'),
    'uv-hoogte': card('uvAltitude'),
    kledingadvies: card('clothingAdvice'),
    maanstand: card('moonLine'),
    'eten-onderweg': flag('fuelOnTheGo'),
    'route-donker': flag('routeBackBeforeDark'),
    'hoogte-voorstel': (on) => { set({ routeAscentAsk: on }); if (!on) void clearAscentAsks(); },
    'langer-voor-rit': (on) => set({ routeLongerForDrive: on ? 'on' : 'off' }),
    'bergschoenen-herinnering': flag('bootBreakInReminder'),
    'test-klaar-melden': flag('testReadyLine'),
    'horloge-status': (on) => set({ showWatchStatus: on, showWatchStatusOnWeek: on }),
    datavelden: flag('watchFieldsShown'),
    // After your training
    loopinzicht: (on) => setInsight({ enabled: on }),
    'run-detail': (on) => setDetail({ show: on }),
    'run-detail-patronen': (on) => setDetail({ patterns: on }),
    'run-detail-advies': (on) => setDetail({ advice: on }),
    'zweet-vragen': flag('askSweat'),
    'loop-waar': flag('askGround'),
    citaten: card('completionMoment'),
    'wat-teken': flag('influenceSign'),
    twijfeltest: flag('askDoubtTest'),
    'nieuwe-test': flag('newTestOnStops'),
    'test-oud': flag('testWhenOld'),
    'sport-vragen': (on) => setCounting({ askNew: on }),
    'sport-zwaarte': (on) => setCounting({ askFelt: on }),
    'strava-tekst': flag('stravaText'),
    'scherm-na-training': flag('doneScreenOpens'),
    // Forge
    'forge-1rm': forge('showOneRm'),
    'forge-extras': forge('showExtras'),
    'forge-lijntjes': forge('showTrendLines'),
    'forge-kent-je': forge('knowsYou'),
    'forge-schijven': forge('showPlates'),
    'forge-stappen': forge('ladderRow'),
    'forge-netjes': forge('askClean'),
    'forge-band': forge('askBand'),
    'forge-stapvoorstel': forge('stepProposal'),
    'forge-lichte-week': forge('lightWeek'),
    // The week from which the rest weeks of the plan count, so nothing before it changes.
    'forge-lichte-week-plan': (on) => save({ lightWithPlan: on ? mondayOfWeek(todayISO()) : LIGHT_PLAN_OFF }),
    'forge-rustig-terug': forge('restartAfterBreak'),
    'forge-opbouw': forge('rampOn'),
    'forge-afwisseling': forge('blockVariety'),
    'forge-bergspieren-aan': forge('mountainMuscles'),
    'forge-enkel': forge('mountainBalance'),
    // Ascend and your standing
    seizoensstrook: flag('showSeasonStrip'),
    vaardigheidsdoelen: flag('showSkillGoals'),
    racedag: flag('raceDay'),
    'golf-terugblik': (on) => set({ waves: wavesPatch({ ...resolveWaveSettings(settings.waves), review: on }) }),
    'doeltijd-voorstel': flag('proposeTargetTime'),
    'gewicht-kaart': flag('weightCard'),
    vetpercentage: flag('showBodyFat'),
    'wat-overzicht': flag('influenceOverview'),
    'slaap-patroon': flag('sleepPattern'),
    'slaap-voorstel': flag('sleepProposals'),
    klimtempo: flag('climbPace'),
    'etappetijd-eigen': flag('stageOwnPace'),
    'water-per-etappe': flag('showStageWater'),
    'wennen-warmte': flag('heatAcclimation'),
    tempocurve: flag('paceCurve'),
    'beenindex-leert': (on) => void leg.legLearningTo(on ? 'aan' : 'uit'),
  };
  return { switches, legNote: leg.note, impact: leg.impact };
}
