import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import { formatPace } from '../../../engine/running/aerobicTrend';
import { hrZoneOf } from '../../../engine/running/detailView/detailLines';
import type { PaceBar } from '../../../engine/running/detailView/paceBars';
import type { RunStretch } from '../../../engine/running/detailView/runStretches';
import { EFFORT_COLOR } from '../../core/effortColor';

const dim = { color: 'var(--color-ink-dim)' };

/** The run in two or three stretches in plain words; a tap marks one in the graph. */
export function RunStretchCards({ stretches, bars, hr, selected, onSelect }: {
  stretches: RunStretch[];
  bars: PaceBar[];
  hr: HeartRateSettings | undefined;
  selected: number | undefined;
  onSelect: (i: number) => void;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${stretches.length}, minmax(0, 1fr))` }}>
      {stretches.map((s, i) => {
        const inside = bars.filter((b) => (b.startM + b.endM) / 2 >= s.startM && (b.startM + b.endM) / 2 <= s.endM);
        const on = selected === i;
        return (
          <button
            key={s.startM}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(i)}
            className="flex min-h-[112px] min-w-0 flex-col rounded-2xl border p-2.5 text-left active:opacity-80"
            style={{ background: 'var(--color-card)', borderColor: on ? 'var(--color-action)' : 'var(--color-card-border)' }}
          >
            <span className="font-sans text-xs tabular-nums" style={dim}>{s.label}</span>
            <span className="mt-2 flex h-1.5 w-full gap-0.5" aria-hidden="true">
              {inside.map((b) => {
                const zone = hrZoneOf(b.hr, hr);
                return <span key={b.index} className="rounded-full" style={{ flex: Math.max(1, b.endM - b.startM), background: zone ? EFFORT_COLOR[zone] : 'var(--color-sage)' }} />;
              })}
            </span>
            <span className="mt-2 text-sm font-semibold leading-tight" style={{ color: 'var(--color-ink)' }}>{s.words}</span>
            {s.paceSecKm !== undefined && <span className="mt-auto pt-1.5 font-sans text-xs tabular-nums" style={dim}>{formatPace(s.paceSecKm)} /km</span>}
          </button>
        );
      })}
    </div>
  );
}
