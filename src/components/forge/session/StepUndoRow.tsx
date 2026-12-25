// Puts an accepted ladder step back to the exercise of the template, from the next time you open the training; this
// session stays as it is. The outcome shows in the row itself. The sheet decides when it opens whether the row
// belongs there (`stepUndoFrom`).

import { useEffect, useRef, useState } from 'react';
import { blockVarietyText as text } from '../../../text/blockVariety';
import { MenuRow } from './parts';
import { saveWithLimit } from './stepUndo';

// `why`: how the exercise came into your plan. `done`: from when the old one stands there again.
export function StepUndoRow({ fromName, why = text.stepSub, done = text.stepDone, onUndo }: { fromName: string; why?: string; done?: string; onUndo: () => Promise<unknown> }) {
  const [state, setState] = useState<'open' | 'busy' | 'done' | 'failed'>('open');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function undo() {
    if (state === 'busy' || state === 'done') return;
    setState('busy');
    const result = await saveWithLimit(onUndo, undefined, () => {
      if (mounted.current) setState('done');
    });
    if (mounted.current) setState(result);
  }

  if (state === 'done') return <MenuRow icon="vinkje" title={text.backDoneTitle(fromName)} sub={done} />;
  return (
    <MenuRow
      icon="ruilen"
      title={text.backTitle(fromName)}
      sub={state === 'failed' ? text.backFailed : why}
      onClick={state === 'busy' ? undefined : () => void undo()}
    />
  );
}
