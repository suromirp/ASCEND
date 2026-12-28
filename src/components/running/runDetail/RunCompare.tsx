import type { RunDetail } from '../../../models/runDetail';
import { compareWords, type SimilarComparison } from '../../../engine/running/detailView/testCompare';
import { isNum } from '../../../utils/guards';
import { runDetailText } from '../../../text/runDetail';
import { DisclosureRow } from '../../core/DisclosureRow';
import { Card, Eyebrow } from '../../core/ui';
import { pathOf, rangeOf } from './graphPaths';
import { useElementSize } from './useElementSize';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const text = runDetailText.compare;
const H = 92;

/** This run against the middle of the earlier ones, or one sentence why not. */
export function RunCompare({ rd, comparison, reason, test, open, onToggle }: {
  rd: RunDetail;
  comparison?: SimilarComparison;
  reason?: string;
  test: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const title = <Eyebrow tone="var(--color-ink-dim)">{test ? text.testTitle : text.title}</Eyebrow>;
  if (!comparison) return <Card>{title}<p className="mt-2 text-sm leading-snug" style={dim}>{reason ? text.not(reason) : text.notPlain}</p></Card>;
  const words = compareWords(comparison);
  return (
    <Card className="!pb-1">
      {title}
      <p className="mt-1.5 text-base font-semibold leading-tight" style={ink}>{words.word}</p>
      <p className="mt-0.5 text-sm leading-snug" style={dim}>{words.note}</p>
      <BandChart rd={rd} comparison={comparison} />
      <DisclosureRow title={text.more} open={open} onToggle={onToggle}>
        {comparison.rows.map((r) => (
          <div key={r.label} className="border-t py-2.5" style={{ borderColor: 'var(--color-card-border)' }}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span style={ink}>{r.label}</span>
              <span className="font-semibold" style={{ color: r.word === 'Beter' ? 'var(--color-ink)' : r.word === 'Slechter' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{r.word}</span>
            </div>
            <p className="font-sans text-xs leading-snug tabular-nums" style={dim}>{r.value}, {r.note}</p>
          </div>
        ))}
        <p className="py-2 text-xs leading-snug" style={dim}>{text.trend}</p>
      </DisclosureRow>
    </Card>
  );
}

function BandChart({ rd, comparison }: { rd: RunDetail; comparison: SimilarComparison }) {
  const [ref, w] = useElementSize(300);
  const own = rd.kms.map((k) => (k.partial ? null : k.paceSecKm));
  const n = own.filter(isNum).length;
  const middle = comparison.medianPerKm.slice(0, n);
  const lows = comparison.rangePerKm.slice(0, n);
  if (n < 2 || middle.filter(isNum).length < 2) return null;
  const r = rangeOf([...own, ...lows.flatMap((x) => x ?? [])]);
  if (!r) return null;
  const xs = own.map((_, i) => 5 + (i / Math.max(1, n - 1)) * (w - 10));
  const y = (v: number) => 8 + ((v - r.lo) / Math.max(12, r.hi - r.lo)) * (H - 16);
  const seen = lows.flatMap((x, i) => (x ? [{ x: xs[i], fast: y(x[0]), slow: y(x[1]) }] : []));
  const band = `M${seen.map((p) => `${p.x.toFixed(1)} ${p.fast.toFixed(1)}`).join('L')}L${[...seen].reverse().map((p) => `${p.x.toFixed(1)} ${p.slow.toFixed(1)}`).join('L')}Z`;
  return (
    <div className="mt-3" aria-hidden="true">
      <div ref={ref}>
        <svg width={w} height={H} className="block" style={{ overflow: 'visible' }}>
          <path d={band} fill="var(--color-control-border)" opacity="0.28" />
          <path d={pathOf(xs, middle, y)} fill="none" stroke="var(--color-control-border)" strokeWidth="1.5" strokeDasharray="3 4" />
          <path d={pathOf(xs, own, y)} fill="none" stroke="var(--color-sage)" strokeWidth="2.5" strokeLinejoin="round" className="mx-chart-in" />
          {own.map((v, i) => (isNum(v) ? <circle key={i} cx={xs[i]} cy={y(v)} r="3.5" fill="var(--color-sage)" stroke="var(--color-card)" strokeWidth="1.5" /> : null))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" style={dim}>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-3.5 rounded-full" style={{ background: 'var(--color-sage)' }} />{text.today}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-3.5 rounded-sm" style={{ background: 'var(--color-control-border)', opacity: 0.5 }} />{text.before}</span>
        <span className="ml-auto">{text.up}</span>
      </div>
    </div>
  );
}
