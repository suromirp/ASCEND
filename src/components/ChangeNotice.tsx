// ASCEND — the "melding" level of the feedback pattern (Fase 2): after
// ASCEND changed the calendar, say what changed and why, with one tap to
// undo. Sits above the bottom navigation, never blocks the screen: the
// notice shows itself for a few seconds, then folds into a small round
// chip (44 x 44, tap to open it again) and leaves after ten minutes, when
// undoing is no longer the sensible thing to do. Opened by hand, it stays
// open until you close it. Motion falls under the global
// prefers-reduced-motion rule in index.css.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { openLayerCount, subscribeOpenLayers } from '../utils/openLayers';
import { capList, moreLine } from '../utils/listCap';
import { useAppData } from '../state/AppDataContext';
import { Eyebrow } from './ui';
import { Icon } from './icons';
import { TextButton } from './TextButton';
import { useSessionPill } from './forge/useForgeSession';
import { useInSheetRow } from '../state/sheetRow';

const SHOW_MS = 6_000;
const CHIP_MS = 10 * 60_000;

type View = 'full' | 'chip' | 'gone';

export function ChangeNotice() {
  const { recentChange, undoRecentChange, dismissRecentChange } = useAppData();
  const [open, setOpen] = useState(false);
  const [undoing, setUndoing] = useState(false);
  // The view belongs to one change: a new change (or repairs joining the
  // current one) starts again with the full notice.
  const changeKey = recentChange ? `${recentChange.id}:${recentChange.lines.length}` : '';
  const [state, setState] = useState<{ key: string; view: View }>({ key: '', view: 'full' });
  const view: View = state.key === changeKey ? state.view : 'full';
  // In de gedeelde rij zolang de hele melding er staat of open is (state/sheetRow.ts).
  // De zes seconden tellen pas als er geen blad meer open staat (I-166).
  const layersOpen = useSyncExternalStore(subscribeOpenLayers, openLayerCount) > 0;
  useInSheetRow('change-notice', !!recentChange && (view === 'full' || open));

  useEffect(() => {
    if (!recentChange) return;
    if (view === 'full') {
      if (open || undoing || layersOpen) return;
      const t = window.setTimeout(() => setState({ key: changeKey, view: 'chip' }), SHOW_MS);
      return () => window.clearTimeout(t);
    }
    if (view === 'chip') {
      const t = window.setTimeout(() => setState({ key: changeKey, view: 'gone' }), CHIP_MS);
      return () => window.clearTimeout(t);
    }
  }, [recentChange, changeKey, view, open, undoing, layersOpen]);

  // Staat de pil van een lopende training er, dan schuift de melding erboven.
  const pill = useSessionPill();

  if (!recentChange || view === 'gone') return null;

  const capped = capList(recentChange.lines, 6);
  const summary = recentChange.summary ?? (recentChange.lines.length === 1 ? recentChange.lines[0] : `${recentChange.lines.length} trainingen aangepast`);

  async function handleUndo() {
    setUndoing(true);
    await undoRecentChange();
    setUndoing(false);
    setOpen(false);
  }

  const anchor = 'pointer-events-none fixed inset-x-0 z-40 flex px-4';
  const anchorStyle = { bottom: `calc(${pill ? '8.25rem' : '4.5rem'} + var(--rand-onder))` };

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
        className="mx-notice-in pointer-events-auto w-full max-w-md rounded-2xl border pl-3 shadow-lg"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
        role="status"
      >
        <div className="flex items-center gap-1">
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="min-h-[44px] min-w-0 flex-1 py-1.5 text-left">
            <Eyebrow warn={recentChange.failed}>{recentChange.failed ? 'Niet gelukt' : 'Aangepast'}</Eyebrow>
            <p className="mt-0.5 line-clamp-2 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{recentChange.title}</p>
            {!open && <p className="line-clamp-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{summary}{recentChange.why ? ' · waarom' : ''}</p>}
          </button>
          {!recentChange.failed && (
            <TextButton onClick={handleUndo} disabled={undoing} className="shrink-0 px-2">
              {undoing ? 'Bezig…' : 'Ongedaan maken'}
            </TextButton>
          )}
          <button
            onClick={dismissRecentChange}
            aria-label="Melding sluiten"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-lg"
            style={{ color: 'var(--color-ink-dim)' }}
          >
            <Icon name="sluiten" size={20} />
          </button>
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
