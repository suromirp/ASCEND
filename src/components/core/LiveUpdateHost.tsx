import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { liveUpdatePort } from '../../integrations/liveUpdate';
import { Icon } from './icons';
import { TextLink } from './TextButton';
import { useInSheetRow } from '../../state/sheetRow';
import { storageIsBusy } from '../../storage/core/lifecycle';
import { isAppBusy, workIsRunning } from '../../utils/appBusy';
import { createLiveUpdateRun, SETTLE_MS, TICK_MS, type LiveUpdateRun } from '../../utils/liveUpdateRun';

const DISMISSED_KEY = 'ascend-nieuwe-app-niet-nu';
// Like ChangeNotice: the line for a few seconds, then a round button, and gone after ten minutes.
const SHOW_MS = 6_000;
const CHIP_MS = 10 * 60_000;

function dismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

type View = 'full' | 'chip' | 'gone';

// Once the app has started well this reports it; without that report the app falls back to the version in the
// APK. Then it looks for a newer version, and again when you come back (utils/liveUpdateRun.ts).
// A version that needs a newer app gives one quiet line with a link, once per run. In the browser it does nothing.
export function LiveUpdateHost({ ready }: { ready: boolean }) {
  const { settings } = useAppData();
  const port = liveUpdatePort();
  const enabled = settings.autoUpdate !== false;
  const [view, setView] = useState<View>('gone');
  const enabledRef = useRef(enabled);
  const run = useRef<LiveUpdateRun | undefined>(undefined);
  // In the shared row as long as the whole line is shown.
  useInSheetRow('live-update', view === 'full');

  useEffect(() => {
    enabledRef.current = enabled;
    // Switched on in the settings: look at once.
    if (enabled) void run.current?.look();
  }, [enabled]);

  useEffect(() => {
    if (!ready || !port.available) return;
    let alive = true;
    let told = false;
    const visible = () => document.visibilityState === 'visible';
    const updates = createLiveUpdateRun({
      port,
      enabled: () => enabledRef.current,
      isBusy: () => !alive || isAppBusy() || workIsRunning() || storageIsBusy(),
      isVisible: visible,
      isOnline: () => navigator.onLine,
      now: () => Date.now(),
      onNeedsApp: () => {
        if (!alive || told || dismissed() === new Date().toISOString().slice(0, 10)) return;
        told = true;
        setView('full');
      },
    });
    let settle: number | undefined;
    const onVisibility = () => {
      window.clearTimeout(settle);
      if (!visible()) {
        updates.hidden();
        return;
      }
      updates.visible();
      settle = window.setTimeout(() => updates.tick(), SETTLE_MS);
    };
    document.addEventListener('visibilitychange', onVisibility);
    const ticking = window.setInterval(() => updates.tick(), TICK_MS);
    void port.ready().then(() => {
      if (!alive) return;
      run.current = updates;
      void updates.look();
    });
    return () => {
      alive = false;
      run.current = undefined;
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(ticking);
      window.clearTimeout(settle);
    };
  }, [ready, port]);

  useEffect(() => {
    if (view === 'gone') return;
    const t = window.setTimeout(() => setView(view === 'full' ? 'chip' : 'gone'), view === 'full' ? SHOW_MS : CHIP_MS);
    return () => window.clearTimeout(t);
  }, [view]);

  if (view === 'gone') return null;
  const anchor = 'pointer-events-none fixed inset-x-0 z-40 flex px-4';
  const anchorStyle = { bottom: 'calc(4.5rem + var(--edge-bottom))' };

  if (view === 'chip') {
    // On the left, so that it never falls on the round button of ChangeNotice on the right.
    return (
      <div className={`${anchor} justify-start`} style={anchorStyle}>
        <button
          type="button"
          onClick={() => setView('full')}
          aria-label="Er staat een nieuwe versie van de app klaar. Open om te downloaden."
          className="animate-fade-in pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border shadow-lg"
          style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', color: 'var(--color-action)' }}
        >
          <Icon name="omlaag" size={20} />
        </button>
      </div>
    );
  }

  return (
    <div className={`${anchor} justify-center`} style={anchorStyle}>
      <div role="status" className="mx-notice-in pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-2xl border py-1 pl-4 pr-1 shadow-lg" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
        <p className="min-w-0 text-sm" style={{ color: 'var(--color-ink)' }}>Er staat een nieuwe versie van de app klaar.</p>
        <div className="flex shrink-0 items-center">
          {port.releasesUrl && <TextLink href={port.releasesUrl}>Downloaden</TextLink>}
          <button
            type="button"
            aria-label="Niet nu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center"
            style={{ color: 'var(--color-ink-dim)' }}
            onClick={() => {
              try {
                localStorage.setItem(DISMISSED_KEY, new Date().toISOString().slice(0, 10));
              } catch {
                // Without storage the line comes back at the next start.
              }
              setView('gone');
            }}
          >
            <Icon name="sluiten" size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
