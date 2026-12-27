// The climb parts of the Route block: the choice between height and distance, the row for extra
// climbing elsewhere and the amber line for a missing area map. All sums come from the engine.

import { Link } from 'react-router-dom';
import { routeWayText } from '../../text/routeWay';
import type { LoopPriority } from '../../engine/route/planner/planInput';
import type { LoopChoiceRow, OutdoorPlus } from '../../engine/route/routeClimbPlan';
import { pickTransition } from '../../engine/route/routeSheet';
import { OFFER_TITLE, type AscentAskView } from '../../engine/running/ascentAsk';
import { TextButton } from '../core/TextButton';
import { Icon } from '../core/icons';
import { Eyebrow } from '../core/ui';

const dim = { color: 'var(--color-ink-dim)' };

// Two rows to choose between, like the loops: the chosen one has an ink border and a tick.
export function RouteLoopChoice({ rows, onPick, motion }: { rows: LoopChoiceRow[]; onPick: (p: LoopPriority) => void; motion: 'full' | 'calm' | 'off' }) {
  if (rows.length === 0) return null;
  return (
    <div role="group" aria-label="Hoogtemeters of afstand" className="flex flex-col gap-2">
      {rows.map((r) => (
        <button
          key={r.priority}
          type="button"
          aria-pressed={r.picked}
          onClick={() => onPick(r.priority)}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left"
          style={{ borderColor: r.picked ? 'var(--color-ink)' : 'var(--color-card-border)', background: r.picked ? 'var(--color-raised)' : 'transparent', transition: pickTransition(motion) }}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{r.label}{r.advised ? <span style={dim}> · Advies</span> : null}</span>
            <span className="block text-sm tabular-nums leading-snug" style={dim}>{r.sum}</span>
          </span>
          {r.picked && <span className="shrink-0" style={{ color: 'var(--color-ink)' }} aria-hidden><Icon name="vinkje" size={18} /></span>}
        </button>
      ))}
    </div>
  );
}

// The third row is not a choice but a proposal with the sum; the place opens the training places
// guide.
// `short`: inside another card, so no card of its own, only what you would do and where.
export function RouteOutdoorPlus({ plus, short = false }: { plus: OutdoorPlus & { href: string }; short?: boolean }) {
  const link = <Link to={plus.href} className="inline-flex min-h-[44px] items-center text-sm underline underline-offset-2" style={{ color: 'var(--color-ink)' }}>{routeWayText.plus.spotsLink}</Link>;
  if (short) {
    return (
      <div className="flex flex-col gap-1" data-plus="">
        <Eyebrow tone="var(--color-ink-dim)">{plus.title}</Eyebrow>
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{plus.facts}</p>
        {link}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }}>
      <Eyebrow tone="var(--color-ink-dim)">{plus.title}</Eyebrow>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{plus.facts}</p>
      <p className="text-sm tabular-nums leading-snug" style={dim}>{plus.sum}</p>
      {plus.kind === 'spot'
        ? <p className="text-sm leading-snug" style={dim}>{plus.spotLine}</p>
        : <p className="text-sm leading-snug" style={dim}>{plus.noSpotLine}</p>}
      <p className="text-xs leading-snug" style={dim}>{plus.info}</p>
      {link}
    </div>
  );
}

// Shown when the map of the area was missing. "Opnieuw proberen" fetches only that map, with a
// time limit.
export function RouteMapMissing({ line, busy, onRetry }: { line: string; busy: boolean; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-0">
      <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{line}</p>
      <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} disabled={busy} onClick={onRetry}>Opnieuw proberen</TextButton>
    </div>
  );
}

// The proposal "Minder hoogtemeters": Akkoord lowers the demand for this training, "Niet nu"
// keeps it and the proposal does not return. The goal stays the goal.
export function RouteAscentAsk({ ascent }: { ascent: { view: AscentAskView; accept: () => void; later: () => void; undo: () => void } }) {
  const { view } = ascent;
  if (view.kind === 'lowered') {
    return (
      <div className="flex flex-col items-start gap-0">
        <p role="status" className="text-sm leading-snug" style={dim}>{view.line}</p>
        <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} onClick={ascent.undo}>Terugzetten</TextButton>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }}>
      <Eyebrow tone="var(--color-ink-dim)">{OFFER_TITLE}</Eyebrow>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{view.question}</p>
      {view.ways.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-sm leading-snug" style={dim}>Of haal ze toch:</p>
          {view.ways.map((w) => <p key={w} className="text-sm leading-snug" style={dim}>{w}</p>)}
        </div>
      )}
      <div className="flex items-center gap-2">
        <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} onClick={ascent.accept}>Akkoord</TextButton>
        <TextButton tone="dim" onClick={ascent.later}>Niet nu</TextButton>
      </div>
    </div>
  );
}
