// What is going on beside the next turn: the run is being kept, the phone saves power, and which cue you just heard.

import type { ReactNode } from 'react';
import { onlySpoken } from '../../../engine/route/turns/cueChoice';
import type { GuidedState } from '../../../integrations/routeCues';
import { guideText } from '../../../text/guide';
import { CueIcon } from './CueLegend';
import { metresText } from './guideLook';

// Less than this is as long as it was.
const SAME_M = 75;
function newRouteText(extraM = 0): string {
  if (Math.abs(extraM) < SAME_M) return guideText.newRoute;
  const { value, unit } = metresText(Math.round(Math.abs(extraM) / 50) * 50);
  return extraM > 0 ? guideText.newRouteLonger(`${value} ${unit}`) : guideText.newRouteShorter(`${value} ${unit}`);
}

// Long enough to take the phone out of your pocket.
const HEARD_SEC = 30;

function Pill({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return <p role="status" className="flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium leading-snug" style={{ background: 'var(--color-bg)', color: warn ? 'var(--color-warning)' : 'var(--color-ink)' }}>{children}</p>;
}

export function RunPills({ state, onSaver, fresh }: { state: GuidedState; onSaver: () => void; /** The route you got after you left yours. */ fresh?: { extraM?: number; home?: true } }) {
  const last = state.heardKey === 'aroundLonger' || state.heardKey === 'aroundBack' ? 'around' : state.heardKey;
  const heard = last && last !== 'longer' && !onlySpoken(last) && (state.heardSec ?? Infinity) < HEARD_SEC && !state.silent ? last : undefined;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 empty:hidden">
      {state.saver && (
        <button type="button" onClick={onSaver} className="flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 py-1.5 text-left text-sm font-semibold leading-snug" style={{ background: 'var(--color-warning)', color: 'var(--color-on-status)' }}>
          {guideText.saverOn}
          <span className="shrink-0 underline underline-offset-2">{guideText.saverOff}</span>
        </button>
      )}
      {fresh && <Pill>{fresh.home ? guideText.goToStart : newRouteText(fresh.extraM)}</Pill>}
      {heard && <Pill><CueIcon name={heard} size={18} />{guideText.heard(guideText.cues[heard])}</Pill>}
      {state.log && (
        <Pill warn={state.log !== 'on'}>
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: state.log === 'on' ? 'var(--color-ink)' : 'transparent', border: '2px solid currentColor' }} />
          {state.log === 'on' ? guideText.testOn : guideText.testFailed}
        </Pill>
      )}
    </div>
  );
}
