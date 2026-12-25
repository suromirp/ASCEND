import type { ReactNode } from 'react';
import type { CueSound } from '../../../models/turnCue';
import { guideText } from '../../../text/guide';
import { Icon } from '../../core/icons';
import { metresText } from './guideLook';

const RIGHT = 'M7 20v-7a4 4 0 0 1 4-4h8M14.5 4.5 19 9l-4.5 4.5';
const RIGHT_LEFT = 'M6 20.5v-4a3.5 3.5 0 0 1 3.5-3.5h4a3.5 3.5 0 0 0 3.5-3.5V4M12.5 8.5 17 4l4.5 4.5';
const RIGHT_RIGHT = 'M6 20V8.5A3.5 3.5 0 0 1 9.5 5H13a3.5 3.5 0 0 1 3.5 3.5V18M12 13.5l4.5 4.5 4.5-4.5';
const AROUND = 'M17 20V9A5 5 0 0 0 7 9v9M2.5 13.5 7 18l4.5-4.5';
const BACK = 'M12 20V5M5.5 11.5 12 5l6.5 6.5';
const FINISH = 'M6.5 21V4h11l-3 4 3 4h-11';

const DRAWN: Record<CueSound, { d: string; mirrored?: boolean } | undefined> = {
  right: { d: RIGHT },
  left: { d: RIGHT, mirrored: true },
  'right-left': { d: RIGHT_LEFT },
  'left-right': { d: RIGHT_LEFT, mirrored: true },
  'right-right': { d: RIGHT_RIGHT },
  'left-left': { d: RIGHT_RIGHT, mirrored: true },
  around: { d: AROUND },
  end: { d: FINISH },
  off: { d: BACK },
  on: undefined,
  lost: undefined,
  stop: undefined,
};

/** `sign`: which arrow. `turnDeg` only for the way back to the line. `alert`: you left the route. */
export function TurnStrip({ sign, metres, title, sub, alert = false, turnDeg = 0 }: { sign?: CueSound; metres?: number; title?: string; sub: string; alert?: boolean; turnDeg?: number }) {
  const drawn = sign && DRAWN[sign];
  const text = metres === undefined ? undefined : metresText(metres);
  const dim = alert ? 'var(--color-on-status)' : 'var(--color-ink-dim)';
  let big: ReactNode = title;
  if (!title && text) big = <>{text.value}<span className="ml-1 text-xl font-semibold" style={{ color: dim }}>{text.unit}</span></>;
  return (
    <div
      className="flex items-center gap-4 rounded-[20px] border p-3 pr-5"
      style={alert ? { background: 'var(--color-warning)', borderColor: 'var(--color-warning)', color: 'var(--color-on-status)' } : { background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
    >
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[14px]" style={{ background: alert ? 'color-mix(in srgb, var(--color-on-status) 12%, transparent)' : 'var(--color-raised)' }}>
        {drawn ? (
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: drawn.mirrored ? 'scaleX(-1)' : `rotate(${turnDeg}deg)` }}>
            <path d={drawn.d} />
          </svg>
        ) : <Icon name="locatie" size={36} />}
      </span>
      <div className="min-w-0" role="status">
        <p className={`font-bold tabular-nums ${title ? 'text-[22px] leading-7' : 'text-[40px] leading-[44px] tracking-tight'}`}>{big}</p>
        <p className="text-base leading-snug" style={{ color: dim }}>{sub || guideText.silence}</p>
      </div>
    </div>
  );
}
