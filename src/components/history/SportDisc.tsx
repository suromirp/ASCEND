import type { SessionLog, SessionTemplate } from '../../models/training';
import { Icon, type IconName } from '../core/icons';
import { Pictogram } from '../core/pictograms';
import { sportColor, sportPictogram } from './sportKind';
import { lookOfLog } from './logbook/sportLook';

// `done` adds a small mint tick, as in the week strip.
export function SportDisc({ template, size = 44, done = false, className = '' }: { template: SessionTemplate; size?: number; done?: boolean; className?: string }) {
  const color = sportColor(template);
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
    >
      <Pictogram name={sportPictogram(template)} size={Math.round(size * 0.58)} />
      {done && (
        <span
          className="absolute flex items-center justify-center rounded-full"
          style={{ width: 14, height: 14, right: -2, bottom: -2, background: 'var(--color-action-fill)', color: 'var(--color-on-action)', boxShadow: '0 0 0 1px var(--color-action)' }}
        >
          <Icon name="vinkje" size={10} strokeWidth={3.4} />
        </span>
      )}
    </span>
  );
}

// For a log without a planned training: the sport as the logbook shows it.
export function LogDisc({ log, size = 44 }: { log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData' | 'countedSport'> & { templateId?: string }; size?: number }) {
  if (log.type === 'recovery') return <IconDisc icon="maan" size={size} tone="status" />;
  const look = lookOfLog(log);
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${look.color} 18%, transparent)`, color: look.color }}
    >
      <Pictogram name={look.icon} size={Math.round(size * 0.58)} />
    </span>
  );
}

// A disc with its own icon; 'maan' is the rest day.
export function IconDisc({ icon, size = 40, tone = 'neutral' }: { icon: IconName | 'maan' | 'vrij' | 'ziek'; size?: number; tone?: 'neutral' | 'status' | 'progress' }) {
  const color = tone === 'status' ? 'var(--color-status)' : tone === 'progress' ? 'var(--color-progress)' : 'var(--color-ink-dim)';
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
    >
      {icon === 'maan' ? (
        <Pictogram name="rust" size={Math.round(size * 0.58)} />
      ) : icon === 'rekken' || icon === 'vrij' || icon === 'ziek' ? (
        <Pictogram name={icon} size={Math.round(size * 0.58)} />
      ) : (
        <Icon name={icon} size={Math.round(size * 0.46)} />
      )}
    </span>
  );
}
