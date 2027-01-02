import type { ReactNode } from 'react';
import type { CueSound } from '../../../models/turnCue';
import { guideText } from '../../../text/guide';
import { Icon, type IconName } from '../../core/icons';
import { CueSign } from './CueSign';
import { metresText } from './guideLook';

/** `sign`: which arrow. `turnDeg` only for the way back to the line. `alert`: you left the route. */
export function TurnStrip({ sign, metres, title, sub, icon = 'locatie', alert = false, turnDeg = 0, children }: { /** Without an arrow. */ icon?: IconName; sign?: CueSound; metres?: number; title?: string; sub: string; alert?: boolean; turnDeg?: number; /** A button at the end. */ children?: ReactNode }) {
  const text = metres === undefined ? undefined : metresText(metres);
  const dim = alert ? 'var(--color-on-status)' : 'var(--color-ink-dim)';
  let big: ReactNode = title;
  if (!title && text) big = <>{text.value}<span className="ml-1 text-xl font-semibold" style={{ color: dim }}>{text.unit}</span></>;
  return (
    <div
      className={`flex items-center ${children ? 'gap-3' : 'gap-4'} rounded-[20px] border p-3`}
      style={alert ? { background: 'var(--color-warning)', borderColor: 'var(--color-warning)', color: 'var(--color-on-status)' } : { background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
    >
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[14px]" style={{ background: alert ? 'color-mix(in srgb, var(--color-on-status) 12%, transparent)' : 'var(--color-raised)' }}>
        <CueSign sign={sign} size={44} turnDeg={turnDeg}><Icon name={icon} size={36} /></CueSign>
      </span>
      <div className="min-w-0" role="status">
        <p className={`font-bold tabular-nums ${title ? 'text-xl leading-7' : 'text-[40px] leading-[44px] tracking-tight'}`}>{big}</p>
        <p className="text-base leading-snug" style={{ color: dim }}>{sub || guideText.silence}</p>
      </div>
      {children && <span className="ml-auto shrink-0">{children}</span>}
    </div>
  );
}
