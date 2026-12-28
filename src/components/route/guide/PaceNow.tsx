// Your pace while you run, against what your training asks. With a chest strap your heart rate stands beside it and the
// same bar shows your zones; without one, or while it is away, the bar is that of your pace. Without a pace to aim for only the figure stands there, and a strap that dropped out keeps its place.

import { zoneBar, type ZoneBar } from '../../../engine/body/liveZone';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import { paceBand, paceOfSpeed, type PaceAim } from '../../../engine/route/turns/paceBand';
import { formatPace } from '../../../engine/running/racePaces';
import { paceRangeText } from '../../../engine/today/missionFacts';
import { guideText } from '../../../text/guide';
import { heartStrapText } from '../../../text/heartStrap';
import { EFFORT_COLOR } from '../../core/effortColor';

const dim = { color: 'var(--color-ink-dim)' };
const RIM = '0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-ink)';

const Pin = ({ at }: { at: number }) => (
  <svg width="18" height="14" viewBox="0 0 18 14" className="guide-pin absolute -top-3 z-[2] -translate-x-1/2" style={{ left: `${Math.max(3, Math.min(97, at * 100))}%` }}><path d="M2 1.5h14L9 12.500z" fill="var(--color-ink)" stroke="var(--color-bg)" strokeWidth="2" strokeLinejoin="round" paintOrder="stroke" /></svg>
);

/** Five parts of one width: the one you are in is lit, the one of your training has the rim. */
function ZonesNow({ bar, aim, unsure, away }: { bar: ZoneBar; aim: PaceAim | undefined; unsure: boolean; away: boolean }) {
  return (
    <div className="relative mt-3 flex h-6 gap-0.5 leading-6" aria-hidden="true">
      {bar.parts.map(({ zone }) => {
        const here = zone === bar.zone && !unsure;
        const asked = zone === aim?.zone;
        return (
          <span key={zone} className={`flex-1 text-center font-bold ${here ? 'text-base leading-6' : 'text-sm leading-6'} ${asked ? 'z-[1] rounded-md' : zone === 1 ? 'rounded-l-xl rounded-r-sm' : zone === 5 ? 'rounded-l-sm rounded-r-xl' : 'rounded-sm'}`} style={{ background: here ? EFFORT_COLOR[zone] : `color-mix(in srgb, ${EFFORT_COLOR[zone]} 35%, var(--color-bg))`, color: here ? 'var(--color-on-status)' : 'var(--color-ink)', boxShadow: asked ? RIM : undefined }}>{zone}</span>
        );
      })}
      {!away && <Pin at={bar.evenAt} />}
    </div>
  );
}

function PaceBar({ aim, pace }: { aim: PaceAim; pace: number | undefined }) {
  const band = paceBand(aim.range, pace);
  return (
    <div className="relative mt-3 h-6 rounded-xl text-xs leading-6" aria-hidden="true" style={{ background: 'var(--color-track)', color: 'var(--color-ink-dim)' }}>
      <span className="absolute left-3">{guideText.slower}</span>
      <span className="absolute right-3">{guideText.faster}</span>
      <span className="absolute inset-y-0 grid place-items-center overflow-hidden whitespace-nowrap rounded-md font-bold" style={{ left: `${band.from * 100}%`, width: `${(band.to - band.from) * 100}%`, background: EFFORT_COLOR[aim.zone], color: 'var(--color-on-status)', boxShadow: RIM }}>{guideText.zone(aim.zone)}</span>
      {band.at !== undefined && <Pin at={band.at} />}
    </div>
  );
}

export function PaceNow({ speedMps, aim, back, bpm, beaten, unsure, hr }: {
  speedMps: number | undefined;
  aim: PaceAim | undefined;
  /** Stands there when there is no pace to aim for and no heart rate. */
  back: string | undefined;
  /** Only a heart rate of now. */
  bpm: number | undefined;
  /** There was a heart rate during this run. */
  beaten: boolean;
  /** The strap does not feel skin, so the figure stands back. */
  unsure: boolean;
  hr: HeartRateSettings | undefined;
}) {
  const pace = paceOfSpeed(speedMps);
  // With a pace to aim for that bar takes over; without one an empty bar and dashes hold the place.
  const away = bpm === undefined && beaten && !aim;
  const zones = bpm === undefined && !away ? undefined : zoneBar(bpm ?? 0, hr);
  const beside = aim ? { label: aim.whole ? guideText.paceAim : guideText.paceAimBlocks, value: paceRangeText(aim.range) } : back === undefined ? undefined : { label: guideText.backAround, value: back };
  const zone = away ? undefined : zones?.zone;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-3">
        <div className="shrink-0">
          <p className="text-[13px] leading-[18px]" style={dim}>{guideText.paceNow}</p>
          <p className="whitespace-nowrap text-[44px] font-bold leading-[46px] tabular-nums tracking-tight">{pace === undefined ? <span style={dim}>…</span> : formatPace(pace)}<span className="ml-1 text-lg font-semibold tracking-normal" style={dim}>/km</span></p>
        </div>
        {bpm !== undefined || away ? (
          <div className="text-right" role="img" aria-label={bpm === undefined ? `${guideText.heart}: ${heartStrapText.notConnected}` : heartStrapText.picture(bpm, zone === undefined ? '' : zone === 0 ? heartStrapText.below : heartStrapText.zone(zone))}>
            <p className="text-[13px] leading-[18px]" style={dim}>{guideText.heart}</p>
            <p className="flex items-center justify-end gap-2 whitespace-nowrap text-[44px] font-bold leading-[46px] tabular-nums tracking-tight" style={unsure || away ? dim : undefined}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill={zone && !unsure ? EFFORT_COLOR[zone] : 'var(--color-ink-dim)'}><path d="M12 21C5.500 16 2 12.500 2 8.500A5.500 5.500 0 0 1 12 5.300 5.500 5.500 0 0 1 22 8.500C22 12.500 18.500 16 12 21z" /></svg>
              {bpm ?? '--'}
            </p>
          </div>
        ) : beside && (
          <div className="min-w-0 text-right">
            <p className="text-[13px] leading-[18px]" style={dim}>{beside.label}</p>
            {/* With large letters on a narrow phone the range takes two lines. */}
            <p className={`font-bold tabular-nums ${aim ? 'flex min-h-10 items-center justify-end text-[22px] leading-6' : 'whitespace-nowrap text-[44px] leading-[46px] tracking-tight'}`}>{beside.value}</p>
          </div>
        )}
      </div>
      {zones ? <ZonesNow bar={zones} aim={aim} unsure={unsure} away={away} /> : aim && <PaceBar aim={aim} pace={pace} />}
    </div>
  );
}
