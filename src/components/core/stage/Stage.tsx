import { useEffect, useRef, type ReactNode } from 'react';
import { coreText } from '../../../text/core';
import { Icon, type IconName } from '../icons';
import { Portal } from '../Portal';
import { SkyRidge } from '../SkyBand';
import { StatusStrip } from '../StatusStrip';
import { Eyebrow, NumText } from '../ui';

// One full-screen proposal or story: the low light sky with the title and one HeroCard, tiles below it, a StageBar
// that stays in view. `closing` and `onClose` come from the caller's useSheetClose. Nothing below the sky stands loose:
// every text is in a tile (tiles.tsx).

// More letters than fit on one line beside the back button.
const LONG_TITLE = 17;

function HeadButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-40" style={{ color: 'var(--color-ink)' }}>
      <Icon name={icon} size={22} />
    </button>
  );
}

export function Stage({
  eyebrow,
  title,
  hero,
  scene,
  bar,
  children,
  closing,
  onClose,
  onBack,
  busy = false,
  step,
  screen = '',
}: {
  eyebrow: string;
  title: string;
  hero: ReactNode;
  // A drawing from edge to edge below the hero, in place of the low ridge. It starts in the colour of the foot of the sky.
  scene?: ReactNode;
  bar: ReactNode;
  children?: ReactNode;
  closing: boolean;
  onClose: () => void;
  onBack?: () => void;
  // While an answer is being saved: back, close and Escape wait. The back button of the phone does not know this, so also
  // give useSheetClose a `canClose`.
  busy?: boolean;
  // The strip at the top; `at` counts from 1.
  step?: { at: number; of: number };
  // The id of the current screen. Another one starts at its top and rises in, while the sky stays still.
  screen?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Beside the back button a long title would break with an empty strip below the arrow, so it gets the full width.
  const below = !!onBack && title.length > LONG_TITLE;
  const heading = <h2 ref={titleRef} tabIndex={-1} className="wrap-anywhere text-balance font-display text-[28px] leading-[34px]" style={{ color: 'var(--color-ink)' }}><NumText>{title}</NumText></h2>;
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    scrollRef.current?.scrollTo({ top: 0 });
    // The button that was tapped may be gone, and a screen reader has to hear that this is another screen.
    titleRef.current?.focus({ preventScroll: true });
  }, [screen]);
  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-bar-layer=""
        className={`fixed inset-0 z-[60] flex flex-col bg-bg ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        // Escape taps the layer itself (useOverlayA11y); a tap on anything inside it never closes.
        onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
      >
        <StatusStrip />
        <div ref={scrollRef} className="min-h-0 flex-1 scroll-pb-4 overflow-y-auto overflow-x-hidden" style={{ outlineOffset: -2 }}>
          <div className="mx-auto w-full max-w-md px-4 pb-4">
            <div className="sky-band on-light" data-variant="low" style={{ marginInline: '-1rem', ...(scene ? { paddingBottom: 4 } : {}) }}>
              {step && (
                <div role="img" aria-label={coreText.screenOf(step.at, step.of)} className="mb-1 flex gap-1">
                  {Array.from({ length: step.of }, (_, i) => (
                    <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i < step.at ? 'var(--color-ink)' : 'var(--color-track)' }} />
                  ))}
                </div>
              )}
              <div className="-mx-2.5 flex min-h-[54px] items-start">
                {onBack && <HeadButton icon="terug" label={coreText.back} onClick={onBack} disabled={busy} />}
                <div key={screen} className={`mx-step-in min-w-0 flex-1 pr-2 pt-1 ${onBack ? 'pl-2' : 'pl-2.5'}`}>
                  <Eyebrow>{eyebrow}</Eyebrow>
                  {!below && heading}
                </div>
                <HeadButton icon="sluiten" label={coreText.close} onClick={onClose} disabled={busy} />
              </div>
              {below && <div key={`title ${screen}`} className="mx-step-in -mt-2.5">{heading}</div>}
              <div key={`hero ${screen}`} className="mx-step-in mt-2">{hero}</div>
              {!scene && <SkyRidge />}
            </div>
            {scene && <div className="-mx-4">{scene}</div>}
            <div key={screen} className={`mx-step-in flex flex-col gap-3 ${scene ? 'pt-2' : 'pt-4'}`}>{children}</div>
          </div>
        </div>
        {bar}
      </div>
    </Portal>
  );
}
