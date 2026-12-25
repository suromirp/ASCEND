// The way for a Samsung or another Android watch: its app shares with Health Connect, and ASCEND reads that. The switch
// itself has one home, the row Health Connect in the settings. Sending trainings goes another way and stays folded.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { healthConnectPort } from '../../integrations/healthConnect';
import { getHealthConnectState, onHealthConnectChange } from '../../storage/integrations/healthConnect';
import { jumpRoute } from '../settings/jump';
import { Card, Eyebrow, PrimaryButton, SecondaryButton } from '../core/ui';
import { watchText } from '../../text/watch';
import { LinkStep } from './LinkStep';

const T = watchText.link;

type Reading = 'elsewhere' | 'off' | 'on' | 'failing';

/** How Health Connect stands on this device; undefined until it is read. A browser and an iPhone do not have it. */
function useHealthConnectReading(): Reading | undefined {
  const inApp = healthConnectPort().inApp;
  const [reading, setReading] = useState<Reading>();
  useEffect(() => {
    let alive = true;
    const load = () => void getHealthConnectState()
      .then((s) => alive && setReading(!s.enabled ? 'off' : s.lastError ? 'failing' : 'on'))
      .catch(() => alive && setReading('off'));
    load();
    const stop = onHealthConnectChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return inApp ? reading : 'elsewhere';
}

/** `quiet`: the steps for sending are open and have the one mint button of the screen. */
export function AndroidLinkSteps({ quiet }: { quiet: boolean }) {
  const navigate = useNavigate();
  const reading = useHealthConnectReading();
  const open = () => {
    const to = jumpRoute('lichaam', { jumpTo: 'health-connect' });
    navigate(to.to, { state: to.state });
  };
  const Button = reading === 'off' && !quiet ? PrimaryButton : SecondaryButton;
  return (
    <>
      {[T.androidShare, T.androidHealth, T.androidTry].map((step, i) => <LinkStep key={step} n={i + 1}>{step}</LinkStep>)}
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{T.androidTrial}</p>
      {reading === 'on' && <p className="text-xs leading-snug" role="status" style={{ color: 'var(--color-success-text)' }}>{T.androidOn}</p>}
      {reading === 'failing' && <p className="text-xs leading-snug" role="status" style={{ color: 'var(--color-warning)' }}>{T.androidFailing}</p>}
      {reading === 'elsewhere'
        ? <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{T.androidApp}</p>
        : <Button onClick={open}>{T.androidOpen}</Button>}
    </>
  );
}

/** Sending needs intervals.icu and a paid app of another maker, so the steps show only after a tap. */
export function AndroidSendCard({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  return (
    <Card className="flex flex-col gap-3">
      <Eyebrow>{T.androidSendTitle}</Eyebrow>
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{T.androidSendLine}</p>
      {open
        ? [T.account, T.androidSendApp, T.key, T.sendSwitch].map((step, i) => <LinkStep key={step} n={i + 1}>{step}</LinkStep>)
        : <SecondaryButton onClick={onOpen}>{T.androidSendOpen}</SecondaryButton>}
    </Card>
  );
}
