import type { TileFact } from '../../../engine/running/detailView/runTiles';

const dim = { color: 'var(--color-ink-dim)' };

/** Numbers three beside each other, each with its small name under it. */
export function RunFacts({ facts }: { facts: TileFact[] }) {
  return (
    <dl className="grid grid-cols-3 gap-x-2 gap-y-3">
      {facts.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-xs leading-tight" style={dim}>{f.label}</dt>
          <dd className="font-sans text-base font-semibold leading-tight tabular-nums" style={{ color: 'var(--color-ink)' }}>
            {f.value}{f.unit && <span className="ml-0.5 text-xs font-normal" style={dim}>{f.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
