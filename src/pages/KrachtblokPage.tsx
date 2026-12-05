// ASCEND: de pagina Krachtblok samenstellen (Krachtblok-wizard fase 3, docs/ontwerp/Krachtblok wizard ontwerp en bouwplan
// 2026-12-05.md hoofdstuk 2). Eén pagina met een eigen adres per stap: /forge/krachtblok/:stap. De terugknop van het
// toestel gaat zo vanzelf één stap terug, en van de eerste stap naar Forge. Wat je invult is een concept (geheugen en
// sessionStorage); er wordt niets opgeslagen tot Akkoord op stap 5. Deze pagina kiest alleen de stap; elke stap staat in
// components/krachtblok/ en de motor in engine/krachtblokWizard.ts.
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { isWizardStep, FIRST_STEP, stepPath, stepEyebrow, STEP_TITLE, type WizardStep } from '../engine/krachtblokWizard';
import { strengthTrainingOn } from '../engine/strengthTraining';
import { useAppData } from '../state/AppDataContext';
import { PageHeader, SecondaryButton } from '../components/ui';
import { TextButton } from '../components/TextButton';
import { AimStep } from '../components/krachtblok/AimStep';
import { DaysStep } from '../components/krachtblok/DaysStep';
import { DoneStep } from '../components/krachtblok/DoneStep';
import { FocusStep } from '../components/krachtblok/FocusStep';
import { OverviewStep } from '../components/krachtblok/OverviewStep';
import { StepProgress, StepSkeleton } from '../components/krachtblok/StepFrame';
import { TimeStep } from '../components/krachtblok/TimeStep';
import { useWizard, type Wizard } from '../components/krachtblok/useWizard';
import '../components/settings/settings.css';

const DIM = { color: 'var(--color-ink-dim)' };

// Zolang de gegevens laden staat de kop er al, met de voortgang en drie grijze rijen. Verder is dan uit.
function Loading({ step }: { step: WizardStep }) {
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-6" aria-busy="true">
      <PageHeader eyebrow={step === 'klaar' ? undefined : stepEyebrow(step)} title={STEP_TITLE[step]} fallback="/forge" />
      {step !== 'klaar' && <StepProgress step={step} />}
      <StepSkeleton />
    </div>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-6">
      <PageHeader title="Krachtblok" fallback="/forge" />
      <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>Je Krachtblok kon niet geladen worden.</p>
      <div className="flex flex-col items-start gap-2">
        <SecondaryButton onClick={onRetry}>Opnieuw proberen</SecondaryButton>
        <TextButton tone="dim" onClick={() => navigate('/forge')}>Terug naar Forge</TextButton>
      </div>
    </div>
  );
}

function Off() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-6">
      <PageHeader title="Krachtblok" fallback="/forge" />
      <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>Kracht staat uit in je planning.</p>
      <p className="text-sm leading-snug" style={DIM}>Zet kracht aan in je instellingen om een blok samen te stellen.</p>
      <div className="flex"><TextButton tone="ink" onClick={() => navigate('/forge')}>Terug naar Forge</TextButton></div>
    </div>
  );
}

function Step({ step, w }: { step: WizardStep; w: Wizard }) {
  switch (step) {
    case 'doel': return <AimStep w={w} />;
    case 'trainingen': return <DaysStep w={w} />;
    case 'tijd': return <TimeStep w={w} />;
    case 'nadruk': return <FocusStep w={w} />;
    case 'overzicht': return <OverviewStep w={w} />;
    case 'klaar': return <DoneStep w={w} />;
  }
}

export function KrachtblokPage() {
  const { stap } = useParams();
  const { settings } = useAppData();
  const w = useWizard();
  if (!isWizardStep(stap)) return <Navigate to={stepPath(FIRST_STEP)} replace />;
  if (w.bootError) return <Failed onRetry={() => void w.refresh()} />;
  if (!w.ready) return <Loading step={stap} />;
  if (!strengthTrainingOn(settings)) return <Off />;
  // Klaar heeft het concept niet nodig; de andere stappen wachten een tik op het concept (één tekening).
  if (stap !== 'klaar' && !w.concept) return <Loading step={stap} />;
  return <Step step={stap} w={w} />;
}
