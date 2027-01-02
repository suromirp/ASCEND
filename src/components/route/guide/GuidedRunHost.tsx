import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { routeCues, type GuidedState } from '../../../integrations/routeCues';
import { closeGuidedRun, forgetRunningLine, reopenFreeRun, reopenGuidedRun, runningFree, runningLine, useGuidedLoop } from '../../../state/guidedRun';
import { guideText } from '../../../text/guide';
import { useAppHold } from '../../../utils/useAppHold';
import { SecondaryButton } from '../../core/ui';
import { stopRun } from './stopRun';

const GuideScreen = lazy(() => import('./GuideScreen').then((m) => ({ default: m.GuideScreen })));

const over = (phase: GuidedState['phase']) => phase === 'none' || phase === 'done' || phase === 'stopped';

/** The cues go on without a map: this is then the only way to stop them in the app. */
function OnlyStop({ onStopped }: { onStopped: () => void }) {
  const [state, setState] = useState<'busy' | 'failed'>();
  // The phone is still guiding, so the app does not reload itself.
  useAppHold(true);
  const ended = useRef(onStopped);
  useEffect(() => {
    ended.current = onStopped;
  });
  useEffect(() => {
    const cues = routeCues();
    if (!cues || cues === 'missing') return;
    return cues.onState(({ phase }) => {
      if (!over(phase)) return;
      forgetRunningLine();
      ended.current();
    });
  }, []);
  async function stop() {
    setState('busy');
    if (await stopRun()) return onStopped();
    setState('failed');
  }
  return (
    <div role="alert" className="fixed inset-x-0 bottom-0 z-[60] flex flex-col gap-3 rounded-t-3xl border-t px-5 pt-5" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)', paddingBottom: 'max(var(--edge-bottom), 16px)' }}>
      <p className="text-base leading-snug">{state === 'failed' ? guideText.stopFailed : guideText.crashed}</p>
      <SecondaryButton disabled={state === 'busy'} onClick={() => void stop()}>{state === 'busy' ? guideText.stopping : guideText.stop}</SecondaryButton>
    </div>
  );
}

/** The app itself stays when the map crashes, and so does a way to stop. */
class GuideBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? <OnlyStop onStopped={closeGuidedRun} /> : this.props.children;
  }
}

/** The map of a guided run over the app. After a restart it comes back while the phone is still guiding. */
export function GuidedRunHost() {
  const open = useGuidedLoop();
  const [mapless, setMapless] = useState(false);
  if (open && mapless) setMapless(false);
  useEffect(() => {
    const line = runningLine();
    const free = runningFree();
    const cues = routeCues();
    if (cues === null || cues === 'missing') return void ((line || free) && forgetRunningLine());
    cues.status().then(
      ({ phase }) => {
        if (over(phase)) forgetRunningLine();
        else if (line) reopenGuidedRun(line);
        else if (free) reopenFreeRun(free);
        else setMapless(true);
      },
      () => undefined,
    );
  }, []);
  if (!open) return mapless ? <OnlyStop onStopped={() => setMapless(false)} /> : null;
  return (
    <GuideBoundary>
      <Suspense fallback={null}>
        <GuideScreen loop={open.loop} free={open.free} running={open.line} templateId={open.templateId} sessionId={open.sessionId} kept={open.steps} onClose={closeGuidedRun} />
      </Suspense>
    </GuideBoundary>
  );
}
