// Your heart rate of this moment on the bar of your zones. The figure is there also without zones.

import { zoneBar } from '../../engine/body/liveZone';
import type { HeartRateSettings } from '../../engine/body/heartRateZones';
import { heartStrapText as text } from '../../text/heartStrap';
import { EFFORT_COLOR } from '../core/effortColor';

/** `unsure`: the strap does not feel skin, so the figure may be wrong and stands back. */
export function HeartNow({ bpm, hr, unsure = false }: { bpm: number | undefined; hr: HeartRateSettings | undefined; unsure?: boolean }) {
  // Without a heart rate the bar stands ready, without a mark.
  const bar = zoneBar(bpm ?? 0, hr);
  const zone = bpm === undefined || !bar ? undefined : bar.zone;
  const zoneName = zone === undefined ? '' : zone === 0 ? text.below : text.zone(zone);
  return (
    <div role="img" aria-label={bpm === undefined ? text.title : text.picture(bpm, zoneName)}>
      <div className="flex items-end justify-between gap-3">
        <p className="whitespace-nowrap text-[56px] font-bold leading-[60px] tabular-nums tracking-tight" style={{ color: bpm === undefined || unsure ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
          {bpm ?? '--'}<span className="ml-2 text-base font-semibold tracking-normal" style={{ color: 'var(--color-ink-dim)' }}>{text.bpm}</span>
        </p>
        {zone !== undefined && (
          <p className="mb-2 flex items-center gap-2 whitespace-nowrap text-xl font-bold leading-7" style={{ color: unsure ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
            {zone > 0 && <span className="h-3 w-3 rounded-full" style={{ background: EFFORT_COLOR[zone as 1 | 2 | 3 | 4 | 5] }} />}
            {zoneName}
          </p>
        )}
      </div>
      {bar && (
        <div className="relative mt-4">
          <div className="flex h-7 gap-0.5 overflow-hidden rounded-xl">
            {bar.parts.map((p) => (
              <span key={p.zone} className="grid place-items-center text-sm font-bold transition-opacity duration-200" style={{ width: `${p.share * 100}%`, background: EFFORT_COLOR[p.zone], color: 'var(--color-on-status)', opacity: zone === p.zone && !unsure ? 1 : 0.4 }}>{p.zone}</span>
            ))}
          </div>
          <div className="flex gap-0.5 text-xs tabular-nums leading-5" style={{ color: 'var(--color-ink-dim)' }}>
            {bar.parts.map((p) => <span key={p.zone} style={{ width: `${p.share * 100}%` }}>{p.from}</span>)}
          </div>
          {bpm !== undefined && (
            <svg width="18" height="14" viewBox="0 0 18 14" className="absolute -top-3 -translate-x-1/2 transition-[left] duration-300 ease-out" style={{ left: `${Math.max(2, Math.min(98, bar.at * 100))}%` }}>
              <path d="M2 1.5h14L9 12.500z" fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth="2" strokeLinejoin="round" paintOrder="stroke" />
            </svg>
          )}
        </div>
      )}
    </div>
  );
}
