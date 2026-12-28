import { useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/core/icons';
import { Eyebrow, InfoButton } from '../components/core/ui';
import { SkyBand } from '../components/core/SkyBand';
import { LegFatigueCard } from '../components/body/LegFatigueCard';
import { LegFatigueInfoSheet } from '../components/body/LegFatigueInfoSheet';
import { FreshnessChart } from '../components/goals/standing/FreshnessChart';
import { LegCalendar } from '../components/goals/standing/LegCalendar';
import { IndexCheckCard } from '../components/goals/standing/IndexCheckCard';
import { WeeklyLoadChart } from '../components/goals/standing/WeeklyLoadChart';
import { LOAD_INFO } from '../components/goals/standing/standingChartData';
import { IntensityMixCard } from '../components/goals/standing/IntensityMixCard';
import { DescentBody } from '../components/goals/standing/DescentCard';
import { ClimbPaceBody } from '../components/goals/standing/ClimbPaceCard';
import { CalibrationBody } from '../components/goals/standing/CalibrationCard';
import { useClimbPace } from '../components/goals/standing/useClimbPace';
import { TrainingSplitSheet } from '../components/planning/TrainingSplitSheet';
import { OnCourseCard } from '../components/goals/OnCourseCard';
import { RhythmCard, RhythmSheet } from '../components/goals/standing/RhythmCard';
import { RunTrendsCard } from '../components/goals/standing/RunTrendsCard';
import { useRunTrendRows } from '../components/goals/standing/useRunTrendRows';
import { PaceCurveCard } from '../components/goals/standing/PaceCurveCard';
import { usePaceCurve } from '../components/goals/standing/usePaceCurve';
import { InfluenceCard } from '../components/planning/influence/InfluenceCard';
import { useStandingData } from '../components/goals/standing/useStandingData';
import { useLegLearning } from '../components/goals/standing/useLegLearning';
import { LegLearningBlock } from '../components/goals/standing/LegLearningBlock';
import { legLearningRowValue } from '../engine/body/legIndexLearning';
import { StandingInfoSheet, StandingRow, StandingRows, StandingSheet } from '../components/goals/standing/StandingParts';
import { AllNumbers } from '../components/goals/standing/AllNumbers';
import { SleepCard } from '../components/goals/standing/SleepCard';
import { SettingsLinkRow } from '../components/settings/SettingsLink';
import { useSleepPattern } from '../components/goals/standing/useSleepPattern';
import { SLEEP_INFO } from '../engine/body/sleepPattern';
import { useInfluenceEffects } from '../components/planning/influence/useInfluenceEffects';
import { standingText } from '../text/standing';
import { useAppData } from '../state/AppDataContext';
import { hasAnythingToShow, recordedCounts } from '../engine/planning/influenceEffects';
import { standingGoals } from '../engine/goals/standing/standingGoals';
import { goalTiming } from '../engine/goals/goalRoute';
import { climbRowValue, descentRowValue, hasRunTrendPoints, indexCheckValue, influenceRowShown, legDaysValue } from '../engine/goals/standingPage';

// The screens behind "Je stand": Benen, Belasting and Ritme behind the three lines, "Lopen" and "Wat speelde er"
// behind their row. Each has the low sky with back button, name and info button, so the name appears once. Below
// it a graph in the style of the zone 2 card and the rows; explanation behind the info button, a warning on the
// screen. Read only.

export type StandingScreenId = 'benen' | 'belasting' | 'ritme' | 'lopen' | 'invloed' | 'slaap' | 'alles';

const TITLES: Record<StandingScreenId, string> = {
  benen: 'Benen',
  belasting: 'Belasting',
  ritme: 'Ritme',
  lopen: 'Lopen',
  invloed: 'Wat speelde er',
  slaap: 'Slaap',
  alles: standingText.more,
};

// The info button in the sky: which help it opens. "Lopen" and "Wat speelde er" explain themselves in their rows.
const INFO_LABEL: Partial<Record<StandingScreenId, string>> = {
  benen: 'Hoe de beenindex werkt',
  belasting: 'Wat Belasting telt',
  ritme: 'Wat Ritme telt',
  slaap: 'Wat Slaap telt',
};

const isScreen = (id: string | undefined): id is StandingScreenId => !!id && id in TITLES;

function ScreenInfo({ screen, onClose }: { screen: StandingScreenId; onClose: () => void }) {
  if (screen === 'benen') return <LegFatigueInfoSheet onClose={onClose} />;
  if (screen === 'belasting') return <StandingInfoSheet eyebrow="Belasting" title="Belasting per week" lines={LOAD_INFO} onClose={onClose} />;
  if (screen === 'slaap') return <StandingInfoSheet eyebrow="Slaap" title="Wat Slaap telt" lines={SLEEP_INFO} onClose={onClose} />;
  return <RhythmSheet onClose={onClose} />;
}

type Sheet = 'beendagen' | 'index' | 'bergaf' | 'klimtempo' | 'ijktocht' | 'verdeling' | null;

function Legs() {
  const d = useStandingData();
  const [sheet, setSheet] = useState<Sheet>(null);
  const learning = useLegLearning();
  const checks = legLearningRowValue(learning, indexCheckValue(d.checks));
  return (
    <>
      <LegFatigueCard />
      <FreshnessChart points={d.curve} today={d.today} />
      <StandingRows label="Meer over je benen">
        <StandingRow label="Beendagen" value={legDaysValue(d.calendar.map((c) => c.level))} onClick={() => setSheet('beendagen')} sheet />
        {checks && <StandingRow label="Index en je benen" value={checks} onClick={() => setSheet('index')} sheet />}
      </StandingRows>
      {sheet === 'beendagen' && <StandingSheet eyebrow="Benen" title="Beendagen" onClose={() => setSheet(null)}><LegCalendar days={d.calendar} today={d.today} /></StandingSheet>}
      {sheet === 'index' && <StandingSheet eyebrow="Benen" title="Index en je benen" onClose={() => setSheet(null)}><div className="flex flex-col gap-6"><LegLearningBlock learning={learning} /><IndexCheckCard checks={d.checks} /></div></StandingSheet>}
    </>
  );
}

function Load() {
  const d = useStandingData();
  const climb = useClimbPace();
  const [sheet, setSheet] = useState<Sheet>(null);
  const descent = descentRowValue(d.descent, d.routeDescent !== undefined);
  const climbValue = climbRowValue(climb);
  return (
    <>
      <WeeklyLoadChart weeks={d.weeks} />
      <IntensityMixCard mix={d.mix} />
      <StandingRows label="Meer over je belasting">
        {descent && <StandingRow label="Bergaf" value={descent} onClick={() => setSheet('bergaf')} sheet />}
        {climbValue && <StandingRow label="Klimtempo" value={climbValue} onClick={() => setSheet('klimtempo')} sheet />}
        {d.calibration && <StandingRow label="IJktocht" value={d.calibration.row} onClick={() => setSheet('ijktocht')} sheet />}
        <StandingRow label="Soorten" value="Kracht, lopen en bergwerk" onClick={() => setSheet('verdeling')} sheet />
      </StandingRows>
      {sheet === 'bergaf' && <StandingSheet eyebrow="Belasting" title="Bergaf" onClose={() => setSheet(null)}><DescentBody weeks={d.descent} routeDayDescent={d.routeDescent} /></StandingSheet>}
      {sheet === 'klimtempo' && climb && <StandingSheet eyebrow="Belasting" title="Klimtempo" onClose={() => setSheet(null)}><ClimbPaceBody state={climb} goalDay={d.goalDay} pack={{ packKg: d.goalPack, bodyKg: d.inputs.bodyKg }} /></StandingSheet>}
      {sheet === 'ijktocht' && d.calibration && <StandingSheet eyebrow="Belasting" title="IJktocht" onClose={() => setSheet(null)}><CalibrationBody view={d.calibration} /></StandingSheet>}
      {sheet === 'verdeling' && <TrainingSplitSheet onClose={() => setSheet(null)} />}
    </>
  );
}

function Rhythm() {
  const d = useStandingData();
  const { trainingGoals, goalMilestones, settings } = useAppData();
  const goal = standingGoals(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), d.today, settings)[0]?.goal;
  return (
    <>
      <RhythmCard rhythm={d.rhythm} mainPast={d.mainPast} />
      {d.rhythm.enough && goal?.targetDate && goalTiming(goal, d.today).state === 'ahead' && <OnCourseCard goalName={goal.name} goalDate={goal.targetDate} />}
    </>
  );
}

function Running() {
  const rows = useRunTrendRows();
  const curve = usePaceCurve();
  // Opened directly with nothing behind it: one line, never an empty screen.
  if (!curve && rows.every((r) => r.word === 'Te weinig gegevens') && !hasRunTrendPoints(rows)) {
    return <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Nog geen loopjes met details. Na een paar lopen met je horloge staan je trends hier.</p>;
  }
  return (
    <>
      <RunTrendsCard />
      <PaceCurveCard />
    </>
  );
}

function Influence() {
  const { settings } = useAppData();
  const { entries, effects } = useInfluenceEffects();
  // Opened directly while the overview is off or nothing to show: one line, never an empty sky.
  if (!influenceRowShown(settings.influenceOverview, recordedCounts(entries).length, hasAnythingToShow(effects))) {
    return <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Hier staat nog niets. Leg bij een training of een dag in het logboek vast wat er speelde.</p>;
  }
  return <InfluenceCard />;
}

function Sleep() {
  const pattern = useSleepPattern();
  // Opened directly while "Slaap als patroon" is off: one line, never an empty sky.
  if (!pattern) return <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Slaap als patroon staat uit, dus hier staat niets.</p>;
  return <SleepCard pattern={pattern} />;
}

const BODY: Record<StandingScreenId, () => ReactNode> = { benen: Legs, belasting: Load, ritme: Rhythm, lopen: Running, invloed: Influence, slaap: Sleep, alles: AllNumbers };

// Back: from within the app (the row passed `from`) one step back, keeping the scroll height; otherwise to Je
// stand, never out of the app.
function BackButton() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return (
    <button
      type="button"
      onClick={() => (from ? navigate(-1) : navigate('/stand'))}
      aria-label={from === 'vandaag' ? 'Terug naar Vandaag' : 'Terug naar Je stand'}
      className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center"
      style={{ color: 'var(--color-ink-dim)' }}
    >
      <Icon name="terug" size={24} />
    </button>
  );
}

export function StandingDetailPage() {
  const { scherm: screen } = useParams();
  const [info, setInfo] = useState(false);
  // An address that no longer exists opens Je stand, not an empty screen.
  if (!isScreen(screen)) return <Navigate to="/stand" replace />;
  const Body = BODY[screen];
  const infoLabel = INFO_LABEL[screen];
  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-6" data-standing-screen={screen}>
      <SkyBand variant="low">
        <div className="flex items-start gap-2">
          <BackButton />
          <div className="min-w-0 flex-1 pt-1">
            <Eyebrow>Je stand</Eyebrow>
            <h1 className="font-display text-[28px] leading-[34px]" style={{ color: 'var(--color-ink)' }}>{TITLES[screen]}</h1>
          </div>
          {infoLabel && <div className="mt-8 pr-2.5"><InfoButton onClick={() => setInfo(true)} label={infoLabel} /></div>}
        </div>
      </SkyBand>
      <Body />
      {screen === 'slaap' && <SettingsLinkRow page="laat-zien" row="slaap-patroon" />}
      {info && <ScreenInfo screen={screen} onClose={() => setInfo(false)} />}
    </div>
  );
}
