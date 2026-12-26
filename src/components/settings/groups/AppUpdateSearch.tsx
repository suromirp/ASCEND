import { useEffect, useRef, useState } from 'react';
import { liveUpdatePort, type UpdateSearch } from '../../../integrations/liveUpdate';
import { storageIsBusy } from '../../../storage/core/lifecycle';
import { appUpdateText as t } from '../../../text/appUpdate';
import { appHold, trackWork, workIsRunning } from '../../../utils/appBusy';
import { buildLabel } from '../../../utils/buildLabel';
import { runGuarded } from '../../../utils/guardedAction';
import { Icon, type IconName } from '../../core/icons';
import { Meter } from '../../core/ui';

/** Longer than every step in integrations/liveUpdate.ts together; those give the outcome, this is the last resort. */
const SEARCH_LIMIT_MS = 180_000;
/** A page that still stands here after this did not reload. */
export const SWITCH_LIMIT_MS = 10_000;
const QUIET_STEP_MS = 250;

type View =
  | { kind: 'idle' }
  // `share` is empty as long as nothing is being fetched.
  | { kind: 'searching'; share?: number }
  | { kind: 'switching' }
  | { kind: 'held' | 'saving' | 'switchFailed' }
  | UpdateSearch;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits for a sync or something that is being saved; false when that takes too long. */
async function quiet(): Promise<boolean> {
  for (let waited = 0; workIsRunning() || storageIsBusy(); waited += QUIET_STEP_MS) {
    if (waited >= SWITCH_LIMIT_MS) return false;
    await pause(QUIET_STEP_MS);
  }
  return true;
}

function lineOf(view: View): { text: string; icon?: IconName; tone?: 'good' | 'warn' } | null {
  switch (view.kind) {
    case 'idle': return null;
    case 'searching': return { text: view.share === undefined ? t.searching : t.fetching, icon: view.share === undefined ? 'zoeken' : 'gedaald' };
    case 'switching': return { text: t.switching, icon: 'gedaan', tone: 'good' };
    case 'latest': return { text: t.latest, icon: 'gedaan', tone: 'good' };
    case 'ready': {
      const [day, time] = buildLabel(view.builtAt).split(', ');
      return { text: [t.ready(day, time), ...(appHold() === 'notice' ? [t.losesUndo] : [])].join(' '), icon: 'gedaan', tone: 'good' };
    }
    case 'held': return { text: t.held, icon: 'pauze' };
    case 'needs-app': return { text: t.needsApp, icon: 'gedaald' };
    default: return { text: t[view.kind], icon: 'minrond', tone: 'warn' };
  }
}

const COLOR = { good: 'var(--color-progress)', warn: 'var(--color-warning)' };

// The Android app fetches a new version itself. The outcome stands above the button: the sheet stands on the bottom of
// the screen, so the button stays under the finger and the line is always in view.
export function AppUpdateSearch() {
  const port = liveUpdatePort();
  const [view, setView] = useState<View>({ kind: 'idle' });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const show = (next: View) => {
    if (alive.current) setView(next);
  };

  async function search() {
    setView({ kind: 'searching' });
    let done = false;
    const out = await runGuarded(() => trackWork(port.search((share) => { if (!done) show({ kind: 'searching', share }); })), { ms: SEARCH_LIMIT_MS, failText: t.failed, slowText: t.slow });
    done = true;
    if (!out.ok) show({ kind: out.timedOut ? 'slow' : 'failed' });
    else show(out.value.kind === 'ready' && appHold() === 'work' ? { kind: 'held' } : out.value);
  }

  async function use() {
    setView({ kind: 'switching' });
    const free = await quiet();
    // Closed in the meantime: then you do something else, and it comes at the next start.
    if (!alive.current) return;
    if (appHold() === 'work') return show({ kind: 'held' });
    if (!free) return show({ kind: 'saving' });
    // The page goes away; whoever still stands here after the limit was not reloaded.
    await Promise.race([port.switchNow(true).then((asked) => (asked ? pause(SWITCH_LIMIT_MS) : undefined)), pause(SWITCH_LIMIT_MS)]);
    show({ kind: 'switchFailed' });
  }

  const line = lineOf(view);
  const busy = view.kind === 'searching' || view.kind === 'switching';
  const share = view.kind === 'searching' ? view.share : undefined;
  return (
    <>
      {line && (
        <div className="st-update">
          {line.icon && <span style={{ color: line.tone ? COLOR[line.tone] : 'var(--color-ink-dim)' }}><Icon name={line.icon} size={20} /></span>}
          <p role="status">{line.text}</p>
          {share !== undefined && <span className="st-num" aria-hidden="true">{t.percent(Math.round(share * 100))}</span>}
          {share !== undefined && <div className="bar"><Meter value={share} label={t.fetching} /></div>}
        </div>
      )}
      <div className={`st-btns${line ? '' : ' first'}`}>
        {view.kind === 'ready' || view.kind === 'switching'
          ? <button type="button" className="st-btn gold" disabled={busy} onClick={() => void use()}>{t.use}</button>
          : view.kind === 'needs-app' && port.releasesUrl
            ? <a className="st-btn" href={port.releasesUrl} target="_blank" rel="noopener noreferrer">{t.download}<Icon name="buiten" size={16} /></a>
            : <button type="button" className="st-btn" disabled={busy} onClick={() => void search()}>{t.search}</button>}
      </div>
    </>
  );
}
