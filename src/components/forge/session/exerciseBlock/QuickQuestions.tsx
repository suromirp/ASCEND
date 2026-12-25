// The two short questions under a set you just ticked: how many reps were left, and whether it went cleanly.

import { QUICK_RIR, QUICK_RIR_HINT, quickRirLabel } from '../../../../engine/forge/session/forgeReckon';

// "Hoeveel over?" after ticking, in the row and without a sheet. When you choose nothing, the aim stays as the
// assumed RIR; that aim is preselected in a muted way.
export function QuickRir({ label, aim, onPick }: { label: string; aim?: number; onPick: (n: number) => void }) {
  const aimAt = aim === undefined ? undefined : Math.min(aim, 5);
  return (
    <div className="animate-fade-in flex flex-col gap-1 pb-1 pl-1" role="group" aria-label={`Hoeveel had je over bij set ${label}?`}>
      <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Hoeveel over?</span>
      {/* Six buttons of 44 px on one line, also at 360 px: never wrap. */}
      <div className="flex flex-nowrap items-center gap-1">
        {QUICK_RIR.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            aria-label={`${quickRirLabel(n)} over, set ${label}${n === aimAt ? ', het doel, staat al' : ''}`}
            className="flex h-11 w-11 items-center justify-center rounded-full border font-sans text-sm font-semibold tabular-nums"
            style={n === aimAt ? { borderColor: 'var(--color-control-border)', background: 'var(--color-surface)', color: 'var(--color-ink-dim)' } : { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
            data-aim={n === aimAt || undefined}
          >
            {quickRirLabel(n)}
          </button>
        ))}
      </div>
      {/* People usually have a bit more left than they think. */}
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{QUICK_RIR_HINT}</p>
    </div>
  );
}

// "Ging het netjes?" after a work set on a ladder step. When you choose nothing it stays unknown, which counts as
// clean.
export function CleanAsk({ label, onPick }: { label: string; onPick: (clean: boolean) => void }) {
  return (
    <div className="mx-row-in flex items-center gap-1.5 pb-1 pl-1" role="group" aria-label={`Ging set ${label} netjes?`}>
      <span className="mr-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Ging het netjes?</span>
      {([['Ja', true], ['Nee', false]] as const).map(([text, value]) => (
        <button
          key={text}
          type="button"
          onClick={() => onPick(value)}
          aria-label={`${text}, set ${label} ging ${value ? '' : 'niet '}netjes`}
          className="flex h-11 min-w-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold"
          style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
