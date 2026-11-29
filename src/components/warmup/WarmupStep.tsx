import type { WarmupStepPlan } from '../../engine/warmupPlan';
import { formatCountdown } from '../../engine/warmupPlan';
import type { WarmupTimer } from '../../engine/strengthSettings';
import { haptics } from '../../utils/haptics';
import { Icon } from '../icons';
import { TextButton } from '../TextButton';
import { Ring } from '../ui';
import type { WarmupTimerState } from './useWarmupTimer';

// Eén stap van de warming-up: links het vinkje onder de duim, in het midden de oefening, rechts de timer en
// Ruilen. Een lopende timer maakt de rij hoger (een tweede regel), geen uitklap. Een gedane stap dimt en blijft staan.
export function WarmupStep({
  step,
  done,
  active,
  fresh = false,
  timerMode,
  timer,
  leftMs,
  onToggle,
  onTimer,
  onSwap,
  onPause,
  onResume,
  onStop,
  onExtend,
}: {
  step: WarmupStepPlan;
  done: boolean;
  active: boolean;
  fresh?: boolean;
  timerMode: WarmupTimer;
  timer?: WarmupTimerState;
  leftMs: number;
  onToggle: () => void;
  onTimer: () => void;
  onSwap: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onExtend: () => void;
}) {
  const { move } = step;
  const ink = done ? 'var(--color-ink-dim)' : 'var(--color-ink)';
  const paused = !!timer && timer.endsAt === undefined;
  const otherSide = !!timer && timer.sides && leftMs <= timer.totalMs / 2;
  return (
    <li className={`forge-row rounded-xl ${fresh ? 'mx-row-in' : ''}`} data-active={active ? 'true' : undefined} style={{ background: 'var(--color-charcoal)' }}>
      <div className="flex min-h-[64px] items-center gap-1 py-1 pl-1 pr-1">
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onToggle();
          }}
          aria-pressed={done}
          aria-label={done ? `${move.name} gedaan, tik om weg te halen` : `${move.name} afvinken`}
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors duration-150 ease-out"
            style={done ? { borderColor: 'var(--color-action)', background: 'var(--color-action-muted)', color: 'var(--color-action)' } : { borderColor: 'var(--color-control-border)' }}
          >
            {done && <Icon key="on" name="vinkje" size={16} className="mx-check-draw" />}
          </span>
        </button>
        <div className="min-w-0 flex-1 py-1">
          <p className="text-sm leading-snug" style={{ color: ink }}>{move.name}</p>
          <p className="text-xs tabular-nums" style={{ color: active ? 'var(--color-action)' : 'var(--color-ink-dim)' }}>{move.amount}</p>
        </div>
        {timerMode !== 'uit' && !timer && (
          <button type="button" onClick={onTimer} aria-label={`Timer starten, ${move.seconds} seconden`} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
            <Icon name="timer" size={20} />
          </button>
        )}
        <button type="button" onClick={onSwap} data-sheet-from aria-label={`Ruilen: ${move.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="ruilen" size={20} />
        </button>
      </div>
      {timer && (
        <div className="flex items-center gap-3 pb-3 pl-3 pr-2">
          <Ring value={timer.totalMs > 0 ? leftMs / timer.totalMs : 0} label={`Nog ${formatCountdown(leftMs)}`} size={56} stroke={5}>
            <span className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatCountdown(leftMs)}</span>
          </Ring>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
            {timer.sides && <span className="w-full text-xs" style={{ color: otherSide ? 'var(--color-ink)' : 'var(--color-ink-dim)' }} aria-live="polite">{otherSide ? 'Andere kant' : 'Eerste kant'}</span>}
            <TextButton tone="dim" onClick={onExtend}>+15 s</TextButton>
            <TextButton tone="dim" onClick={paused ? onResume : onPause}>{paused ? 'Verder' : 'Pauze'}</TextButton>
            <TextButton tone="dim" onClick={onStop}>Stop</TextButton>
          </div>
        </div>
      )}
    </li>
  );
}
