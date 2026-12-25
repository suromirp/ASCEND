// The page Krachtblok, /forge/krachtblok: one screen with a ready proposal, and /forge/krachtblok/klaar after Akkoord.
// What you fill in is a concept (memory and sessionStorage); nothing is stored before Akkoord.
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { stepPath } from '../engine/forge/program/strengthBlockWizard/wizardSteps';
import { strengthTrainingOn } from '../engine/forge/program/strengthTraining';
import { useAppData } from '../state/AppDataContext';
import { PageHeader, SecondaryButton } from '../components/core/ui';
import { TextButton } from '../components/core/TextButton';
import { BlockScreen } from '../components/forge/strengthBlock/BlockScreen';
import { DoneStep } from '../components/forge/strengthBlock/DoneStep';
import { useWizard } from '../components/forge/strengthBlock/useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const TITLE = 'Krachtblok';

// While the data loads the header and three grey rows show.
function Loading() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4 px-4 pb-6 pt-6">
      <PageHeader title={TITLE} fallback="/forge" />
      {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl" style={{ background: 'var(--color-track)' }} />)}
    </div>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-6">
      <PageHeader title={TITLE} fallback="/forge" />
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
      <PageHeader title={TITLE} fallback="/forge" />
      <p className="text-base leading-snug" style={{ color: 'var(--color-ink)' }}>Kracht staat uit in je planning.</p>
      <p className="text-sm leading-snug" style={DIM}>Zet kracht aan in je instellingen om een blok samen te stellen.</p>
      <div className="flex"><TextButton tone="ink" onClick={() => navigate('/forge')}>Terug naar Forge</TextButton></div>
    </div>
  );
}

export function StrengthBlockPage() {
  const { stap: step } = useParams();
  const { search } = useLocation();
  const { settings } = useAppData();
  const w = useWizard();
  // Old addresses of the steps lead to the one screen.
  if (step !== undefined && step !== 'klaar') return <Navigate to={step === 'nadruk' ? stepPath('nadruk') : `${stepPath('doel')}${search}`} replace />;
  if (w.bootError) return <Failed onRetry={() => void w.refresh()} />;
  if (!w.ready) return <Loading />;
  if (!strengthTrainingOn(settings)) return <Off />;
  if (step === 'klaar') return <DoneStep w={w} />;
  if (!w.concept) return <Loading />;
  return <BlockScreen w={w} />;
}
