import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { resolveMotion, type MotionMode } from '../../engine/settings/motionSettings';
import { MOTION_KEY } from '../../utils/updateFlag';
import { resolveHaptics } from '../../engine/settings/hapticsSettings';
import { rememberOpeningSound } from '../../utils/openingSound';
import { setHapticsEnabled } from '../../utils/haptics';

// `prefers-reduced-motion: reduce` always counts as off. The CSS reads the same mode from `data-motion` on <html>;
// these hooks are for what only code can do.

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useMotionMode(): MotionMode {
  const { settings } = useAppData();
  return resolveMotion(settings, prefersReducedMotion());
}

// As long as the settings load (`ready` is false) the mode of the previous time stays.
export function useMotionAttribute(ready = true): void {
  const mode = useMotionMode();
  useLayoutEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.motion = mode;
    // The settings load only after the opening screen. The next time utils/updateFlag.ts sets this mode in advance,
    // so that the logo is at its end state at once in the calm and off modes.
    try {
      localStorage.setItem(MOTION_KEY, mode);
    } catch {
      // No storage: then the mode applies only once the settings are loaded.
    }
  }, [mode, ready]);
}

// Follows its own setting and not the motion setting.
export function useHapticsSetting(): void {
  const { settings } = useAppData();
  const on = resolveHaptics(settings);
  useLayoutEffect(() => {
    setHapticsEnabled(on);
  }, [on]);
}

// Kept once the settings are loaded (`ready`), for the next opening screen.
export function useOpeningSoundSetting(ready: boolean): void {
  const on = useAppData().settings.introSoundEnabled !== false;
  useLayoutEffect(() => {
    if (ready) rememberOpeningSound(on);
  }, [on, ready]);
}

// Only at the first appearance. It writes straight into the text through a ref, so there is no render per frame;
// after that a new value just jumps into place.
export function useCountUp(target: number, enabled: boolean, durationMs = 500) {
  const ref = useRef<HTMLSpanElement>(null);
  const played = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = (n: number) => {
      el.textContent = String(Math.round(n));
    };
    if (!enabled || played.current || !Number.isFinite(target) || target <= 0) {
      played.current = true;
      show(target);
      return;
    }
    show(0);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      show(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(step);
      else played.current = true;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      show(target);
    };
  }, [target, enabled, durationMs]);
  return ref;
}

// Looks for the block whose `data-advice-ids` holds the id, and does nothing when there is none. The normal motion
// scrolls smoothly and gives the block one pulse; calm and off jump.
export function useScrollToAdvice(): (id: string) => void {
  const mode = useMotionMode();
  return (id: string) => {
    const el = Array.from(document.querySelectorAll<HTMLElement>('[data-advice-ids]')).find((e) => (e.dataset.adviceIds ?? '').split(' ').includes(id));
    if (!el) return;
    el.scrollIntoView({ behavior: mode === 'full' ? 'smooth' : 'auto', block: 'center' });
    if (mode !== 'full') return;
    el.classList.remove('mx-pulse-once');
    void el.offsetWidth;
    el.classList.add('mx-pulse-once');
    window.setTimeout(() => el.classList.remove('mx-pulse-once'), 1800);
  };
}

// Lets a block that just appeared grow from the height of what was there (`from`, in px) to its own height, so that
// what is below it does not jump. The duration is in `.mx-height` in index.css. `overflow` and `height` are set only
// while it runs.
export function useHeightMorph(from: number): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || from <= 0) return;
    if (prefersReducedMotion() || document.documentElement.dataset.motion === 'off') return;
    const natural = el.getBoundingClientRect().height;
    if (Math.abs(natural - from) < 1) return;
    el.style.height = `${from}px`;
    el.style.overflow = 'hidden';
    void el.offsetHeight;
    el.classList.add('mx-height');
    el.style.height = `${natural}px`;
    const done = () => {
      el.classList.remove('mx-height');
      el.style.height = '';
      el.style.overflow = '';
    };
    const id = window.setTimeout(done, 300);
    return () => { window.clearTimeout(id); done(); };
    // Only when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}
