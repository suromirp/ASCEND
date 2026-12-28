import type { TileFact } from '../../../engine/running/detailView/runTiles';

const dim = { color: 'var(--color-ink-dim)' };

// Above this many characters a number needs half the width on a narrow phone.
const LONG = 9;

/** Numbers three beside each other, or two when one is long, each with its small name under it. */
export function RunFacts({ facts }: { facts: TileFact[] }) {
  const long = facts.some((f) => f.value.length + (f.unit?.length ?? 0) > LONG);
  return (
    <dl className={`grid gap-x-2 gap-y-3 ${long ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {facts.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col-reverse justify-end break-words">
          <dt className="text-xs leading-tight" style={dim}>{f.label}</dt>
          <dd className="font-sans text-base font-semibold leading-tight tabular-nums" style={{ color: 'var(--color-ink)' }}>
            {f.value}{f.unit && <span className="ml-0.5 text-xs font-normal" style={dim}>{f.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
