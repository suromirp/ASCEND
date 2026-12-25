import type { WarmupStepPlan } from '../../../engine/forge/session/warmupPlan';
import { formatCountdown } from '../../../engine/forge/session/warmupPlan';
import type { WarmupTimer } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { Ring } from '../../core/ui';
import type { WarmupTimerState } from './useWarmupTimer';
import { WarmupMoveArt } from './WarmupMoveArt';
import { WarmupVideoLink } from './WarmupVideoLink';

// One step of the warm-up, with the tick on the left under the thumb. A running timer makes the row higher instead of
// unfolding something. A step that is done dims and stays.
const SWAP_MS = 2000;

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
  // Per side: a mark halfway the ring and "Wissel" for two seconds at that moment.
  const half = timer ? timer.totalMs / 2 : 0;
  const swapNow = !!timer && timer.sides && leftMs <= half && leftMs > half - SWAP_MS;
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
        <WarmupMoveArt move={move} />
        <div className="min-w-0 flex-1 py-1 pl-1">
          <p className="text-sm leading-snug" style={{ color: ink }}>{move.name}</p>
          <p className="text-xs tabular-nums" style={{ color: active ? 'var(--color-action)' : 'var(--color-ink-dim)' }}>{move.amount}</p>
        </div>
        <WarmupVideoLink name={move.name} url={move.videoUrl} />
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
          <Ring value={timer.totalMs > 0 ? leftMs / timer.totalMs : 0} label={`Nog ${formatCountdown(leftMs)}`} size={56} stroke={5} marks={timer.sides ? [0.5] : undefined}>
            {swapNow ? (
              <span className="text-xs" style={{ color: 'var(--color-ink)' }}>Wissel</span>
            ) : (
              <span className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatCountdown(leftMs)}</span>
            )}
          </Ring>
          {timer.sides && <span className="sr-only" aria-live="polite">{swapNow ? 'Wissel van kant' : ''}</span>}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
            <TextButton tone="dim" onClick={onExtend}>+15 s</TextButton>
            <TextButton tone="dim" onClick={paused ? onResume : onPause}>{paused ? 'Verder' : 'Pauze'}</TextButton>
            <TextButton tone="dim" onClick={onStop}>Stop</TextButton>
          </div>
        </div>
      )}
    </li>
  );
}
