// After a change to the calendar: what changed, with one tap to undo. It never blocks the screen: it folds into a
// small chip after a few seconds and leaves after ten minutes, when undoing is no longer sensible. Opened by hand, it
// stays open. A change made in a sheet that stays open stands at the top above that sheet for those seconds, and
// once more at the bottom when the sheet closes.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { holdTapSpot } from '../../utils/tapSpot';
import { openLayerCount, openedLayerCount, subscribeOpenLayers } from '../../utils/openLayers';
import { capList, moreLine } from '../../utils/listCap';
import { useAppData } from '../../state/AppDataContext';
import { Eyebrow } from './ui';
import { Icon } from './icons';
import { TextButton } from './TextButton';
import { useSessionPill } from '../forge/session/useForgeSession';
import { UNDO_HOLD_MS, useAppHold } from '../../utils/useAppHold';
import { useInSheetRow } from '../../state/sheetRow';

const SHOW_MS = 6_000;
const CHIP_MS = 10 * 60_000;
// Most sheets close right after their change. Without this wait the notice would flash at the top first.
const ABOVE_AFTER_MS = 700;

type View = 'full' | 'chip' | 'gone';
type Above = 'waits' | 'shown' | 'done';

export function ChangeNotice() {
  const { recentChange, undoRecentChange, dismissRecentChange } = useAppData();
  const [open, setOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const letGo = useRef<(() => void) | undefined>(undefined);
  // The view belongs to one change: a new change (or repairs joining the current one) starts again with the full
  // notice.
  const changeKey = recentChange ? `${recentChange.id}:${recentChange.lines.length}` : '';
  const [state, setState] = useState<{ key: string; view: View }>({ key: '', view: 'full' });
  const view: View = state.key === changeKey ? state.view : 'full';
  // In the shared row as long as the full notice is shown or open. The seconds at the bottom count only once no sheet
  // is open any more.
  const layersOpen = useSyncExternalStore(subscribeOpenLayers, openLayerCount) > 0;
  // Only for a change that came while a sheet was open. A sheet you open later covers the notice.
  const opened = useSyncExternalStore(subscribeOpenLayers, openedLayerCount);
  const [came, setCame] = useState<{ key: string; opened: number; above: Above }>({ key: '', opened: 0, above: 'done' });
  if (came.key !== changeKey) setCame({ key: changeKey, opened, above: layersOpen ? 'waits' : 'done' });
  else if ((!layersOpen || opened !== came.opened) && came.above !== 'done') setCame({ ...came, above: 'done' });
  const { above } = came;
  useInSheetRow('change-notice', !!recentChange && (view === 'full' || open));

  useEffect(() => {
    if (!recentChange) return;
    if (view === 'full') {
      if (open || undoing) return;
      if (layersOpen) {
        if (above === 'done') return;
        const t = window.setTimeout(() => setCame((c) => ({ ...c, above: above === 'waits' ? 'shown' : 'done' })), above === 'waits' ? ABOVE_AFTER_MS : SHOW_MS);
        return () => window.clearTimeout(t);
      }
      const t = window.setTimeout(() => setState({ key: changeKey, view: 'chip' }), SHOW_MS);
      return () => window.clearTimeout(t);
    }
    if (view === 'chip') {
      const t = window.setTimeout(() => setState({ key: changeKey, view: 'gone' }), CHIP_MS);
      return () => window.clearTimeout(t);
    }
  }, [recentChange, changeKey, view, open, undoing, layersOpen, above]);

  // The notice went or became another one, or this screen goes.
  useEffect(() => () => letGo.current?.(), [changeKey]);

  // With the pill of a running training on screen the notice moves above it.
  const pill = useSessionPill();
  // A reload would take the undo away.
  useAppHold(!!recentChange && view !== 'gone', UNDO_HOLD_MS, changeKey);

  if (!recentChange || view === 'gone') return null;
  const onTop = above === 'shown' && view === 'full';

  const capped = capList(recentChange.lines, 6);
  const summary = recentChange.summary ?? (recentChange.lines.length === 1 ? recentChange.lines[0] : `${recentChange.lines.length} trainingen aangepast`);

  // From the tap itself: undoing takes the notice away first and then reads everything again, which can last.
  function holdSpot() {
    letGo.current?.();
    letGo.current = card.current ? holdTapSpot(card.current.getBoundingClientRect(), card.current) : undefined;
  }

  async function handleUndo() {
    holdSpot();
    setUndoing(true);
    try {
      await undoRecentChange();
    } finally {
      letGo.current?.();
      setUndoing(false);
      setOpen(false);
    }
  }

  function dismiss() {
    holdSpot();
    dismissRecentChange();
  }

  const anchor = `pointer-events-none fixed inset-x-0 flex px-4 ${onTop ? 'z-[90]' : 'z-40'}`;
  const anchorStyle = onTop ? { top: 'calc(0.5rem + env(safe-area-inset-top))' } : { bottom: `calc(${pill ? '8.25rem' : '4.5rem'} + var(--edge-bottom))` };

  if (view === 'chip') {
    return (
      <div className={`${anchor} justify-end`} style={anchorStyle}>
        <button
          onClick={() => setState({ key: changeKey, view: 'full' })}
          aria-label={recentChange.failed ? `Niet gelukt: ${recentChange.title}. Open om te lezen.` : `Planning aangepast: ${recentChange.title}. Open om te lezen of ongedaan te maken.`}
          className="animate-fade-in pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border shadow-lg"
          style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', color: recentChange.failed ? 'var(--color-warning)' : 'var(--color-action)' }}
        >
          {recentChange.failed ? (
            <Icon name="info" size={18} />
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
            </svg>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className={`${anchor} justify-center`} style={anchorStyle}>
      <div
        ref={card}
        className="mx-notice-in pointer-events-auto w-full max-w-md rounded-2xl border pl-3 shadow-lg"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
        role="status"
      >
        {/* With large letters the words keep the whole width and the buttons go below them. */}
        <div className="flex flex-wrap items-center justify-end gap-x-1">
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="min-h-[44px] min-w-0 flex-1 basis-[12ch] py-1.5 text-left">
            <Eyebrow warn={recentChange.failed}>{recentChange.failed ? 'Niet gelukt' : 'Aangepast'}</Eyebrow>
            <p className={`mt-0.5 ${open ? '' : 'line-clamp-3'} text-sm leading-snug`} style={{ color: 'var(--color-ink)' }}>{recentChange.title}</p>
            {!open && <p className="line-clamp-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{summary}{recentChange.why ? ' · waarom' : ''}</p>}
          </button>
          <div className="flex shrink-0 items-center gap-1">
            {!recentChange.failed && (
              <TextButton onClick={handleUndo} disabled={undoing} className="shrink-0 px-2">
                {undoing ? 'Bezig…' : 'Ongedaan maken'}
              </TextButton>
            )}
            <button
              onClick={dismiss}
              aria-label="Melding sluiten"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-lg"
              style={{ color: 'var(--color-ink-dim)' }}
            >
              <Icon name="sluiten" size={20} />
            </button>
          </div>
        </div>
        {open && (
          <div className="mb-3 mr-3 flex max-h-[40vh] flex-col gap-1 overflow-y-auto text-xs" style={{ color: 'var(--color-ink-dim)' }}>
            {capped.shown.map((l, i) => <p key={i} style={{ color: 'var(--color-ink)' }}>{l}</p>)}
            {capped.more > 0 && <p>{moreLine(capped.more, 'andere')}</p>}
            {recentChange.why && <p className="mt-1 leading-relaxed">{recentChange.why}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
