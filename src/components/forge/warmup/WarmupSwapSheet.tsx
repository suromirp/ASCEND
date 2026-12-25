import type { WarmupMove } from '../../../data/strengthWarmup';
import { WARMUP_NEED_LABEL } from '../../../data/strengthWarmup';
import type { WarmupStepPlan } from '../../../engine/forge/session/warmupPlan';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Icon } from '../../core/icons';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { TextButton } from '../../core/TextButton';
import { Card, SheetGrip, StatusPill } from '../../core/ui';

// No reason when the name already says it ("Band pull-aparts", "Fiets, rustig").
const saysNeed = (m: WarmupMove) => {
  const name = m.name.toLowerCase();
  return !!m.needs && (name.includes(m.needs) || name.includes(WARMUP_NEED_LABEL[m.needs]));
};

// Another exercise for the same place. At the top what your gym has, remembered per gym; below it what you may carry
// yourself, for today only.
export function WarmupSwapSheet({
  step,
  onPick,
  onPickToday,
  onReset,
  onGear,
  onClose,
}: {
  step: WarmupStepPlan;
  onPick: (move: WarmupMove) => void;
  onPickToday: (move: WarmupMove) => void;
  onReset: () => void;
  onGear?: () => void;
  onClose: () => void;
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const choose = (fn: () => void) => {
    fn();
    requestClose();
  };
  const option = (m: WarmupMove, today: boolean) => {
    const chosen = m.id === step.move.id;
    return (
      <li key={m.id}>
        <button type="button" onClick={() => choose(() => (today ? onPickToday(m) : onPick(m)))} aria-pressed={chosen} className="block w-full text-left">
          <Card className="flex min-h-[64px] items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug" style={{ color: today ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>{m.name}</p>
              <p className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                {m.amount}
                {today && m.needs && !saysNeed(m) ? ` · met ${WARMUP_NEED_LABEL[m.needs]}` : ''}
              </p>
            </div>
            {m.id === step.advice.id && <StatusPill tone="neutral">Advies</StatusPill>}
            {chosen && <span style={{ color: 'var(--color-action)' }} aria-hidden><Icon name="vinkje" size={20} /></span>}
          </Card>
        </button>
      </li>
    );
  };
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[88dvh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-4 rounded-b-none border-b-0 pb-8">
            <div className="-mt-2">
              <SheetHeader eyebrow="Ruilen" title={step.slot.title} facts={step.slot.does} onBack={requestClose} onClose={requestClose} />
            </div>
            <section className="flex flex-col gap-2">
              <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Kan in je sportschool</p>
              <ul className="flex flex-col gap-2">{step.available.map((m) => option(m, false))}</ul>
            </section>
            {step.others.length > 0 && (
              <section className="flex flex-col gap-2">
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Heb je er een bij je?</p>
                <ul className="flex flex-col gap-2">{step.others.map((m) => option(m, true))}</ul>
                {onGear && step.others.some((m) => m.needs === 'band') && (
                  <TextButton tone="dim" onClick={() => choose(onGear)}>Elastiek in je sportschool zetten</TextButton>
                )}
              </section>
            )}
            {step.own && <TextButton tone="dim" onClick={() => choose(onReset)}>Terug naar advies</TextButton>}
          </Card>
        </div>
      </div>
    </Portal>
  );
}
