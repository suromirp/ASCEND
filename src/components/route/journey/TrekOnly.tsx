import { Outlet, useNavigate } from 'react-router-dom';
import { PageHeader, SecondaryButton } from '../../core/ui';
import { NO_TREK_LINE } from '../../../engine/goals/journeyAccess';
import { useHasTrekGoal } from './useHasTrekGoal';

// Guards the trek screens: without a trek as goal a direct address shows one line and the way
// back instead of an empty screen.
export function TrekOnly() {
  const trek = useHasTrekGoal();
  const navigate = useNavigate();
  if (trek) return <Outlet />;
  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-24 pt-6">
      <PageHeader eyebrow="Reis" title="Nog geen tocht" line={NO_TREK_LINE} fallback="/ascend" />
      <SecondaryButton onClick={() => navigate('/ascend', { replace: true })}>Naar Ascend</SecondaryButton>
    </div>
  );
}
