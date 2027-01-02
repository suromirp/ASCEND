// Adjust the chosen loop and view it in pieces: other way round, longer, shorter and back to the
// proposal, plus avoiding one piece. On failure the loop stays and one line says why. Renders
// only and plans nothing.

import { useEffect, useRef, useState } from 'react';
import type { RouteSearchModel } from './search/routeSearchModel';
import { pieceLine } from '../../engine/route/routeAdjust';
import { pickTransition } from '../../engine/route/routeSheet';
import { TextButton } from '../core/TextButton';
import { Eyebrow } from '../core/ui';
import { Icon } from '../core/icons';

// A search takes the buttons away at once, so longer after the tap something else did it.
const GONE_MS = 1_000;

// The pieces are collapsed by default, because up to ten rows push the rest far down.
// `piecesOpen` is for the test.
export function RouteAdjust({ model, selected, onSelect, motion, onSteer, landed, piecesOpen = false }: { model: RouteSearchModel; selected: number | undefined; onSelect: (index: number | undefined) => void; motion: 'full' | 'calm' | 'off'; onSteer?: () => void; landed?: () => boolean; piecesOpen?: boolean }) {
  const [open, setOpen] = useState(piecesOpen);
  const dim = { color: 'var(--color-ink-dim)' };
  const adjusted = model.adjustLine !== '';
  const line = model.adjustFail || model.adjustLine;
  // The search emptied the sheet and it came back where it was: bring the answer of your tap into view.
  const said = useRef<HTMLParagraphElement>(null);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (model.adjustFail) said.current?.scrollIntoView({ block: 'nearest' });
  }, [model.adjustFail]);
  // The same when the new loop came: these buttons went away while it was searched, and the sheet went to its top.
  useEffect(() => {
    if (landed?.()) row.current?.scrollIntoView({ block: 'center' });
  }, [landed]);
  // Only a tap that made these buttons go away: one that gave a line, or a loop at once, leaves you where you are.
  const tapped = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    if (tapped.current !== undefined && performance.now() - tapped.current < GONE_MS) onSteer?.();
  }, [onSteer]);
  const step = (dir: 'longer' | 'shorter') => {
    tapped.current = performance.now();
    model.stepLength(dir);
  };
  // A search for another route runs: a new search for the length would take its place.
  const waiting = model.more || model.other.busy;
  const piece = selected === undefined ? undefined : model.pieces[selected];
  return (
    <div className="flex flex-col gap-2">
      <div ref={row} className="flex scroll-mb-24 flex-col">
        <Eyebrow tone="var(--color-ink-dim)">Bijsturen</Eyebrow>
        <div className="flex flex-wrap gap-x-5">
          {model.canReverse && <TextButton tone="dim" disabled={model.more} onClick={model.reverse}>Andere kant op</TextButton>}
          <TextButton tone="dim" disabled={waiting} onClick={() => step('longer')}>Langer</TextButton>
          <TextButton tone="dim" disabled={waiting} onClick={() => step('shorter')}>Korter</TextButton>
          {adjusted && <TextButton tone="dim" onClick={model.resetAdjust}>Terug naar het voorstel</TextButton>}
        </div>
        {line && <p ref={said} role="status" className="scroll-mb-24 text-xs leading-snug" style={model.adjustFail ? { color: 'var(--color-ink)' } : dim}>{line}</p>}
      </div>
      {model.pieces.length > 1 && (
        <div className="flex flex-col gap-1">
          <div>
            <TextButton tone="dim" icon="omlaag" flipped={open} aria-expanded={open} onClick={() => { if (open) onSelect(undefined); setOpen(!open); }}>
              {`Per stuk: ${model.pieces.length} stukken`}
            </TextButton>
          </div>
          {open && <ul className="flex flex-col gap-1">
            {model.pieces.map((p) => {
              const on = p.index === selected;
              return (
                <li key={p.index}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onSelect(on ? undefined : p.index)}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border px-3 text-left text-sm tabular-nums leading-snug"
                    style={{ borderColor: on ? 'var(--color-ink)' : 'var(--color-card-border)', background: on ? 'var(--color-raised)' : 'transparent', color: 'var(--color-ink)', transition: pickTransition(motion) }}
                  >
                    <span className="min-w-0 flex-1">{pieceLine(p)}</span>
                    {on && <span aria-hidden className="shrink-0"><Icon name="vinkje" size={16} /></span>}
                  </button>
                  {on && piece && (
                    <div className="flex flex-wrap gap-x-5 pl-3">
                      <TextButton tone="dim" onClick={() => { onSelect(undefined); model.avoidStretch(piece); }}>Vermijd dit stuk</TextButton>
                      <TextButton tone="dim" onClick={() => onSelect(undefined)}>Annuleren</TextButton>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>}
        </div>
      )}
    </div>
  );
}
