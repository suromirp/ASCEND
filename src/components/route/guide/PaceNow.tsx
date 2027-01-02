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

/** A hard piece is held by its zone, a short one by how it feels. */
export type Effort = { zone: 4; feel?: undefined } | { feel: string; zone?: undefined };

const Pin = ({ at }: { at: number }) => (
  <svg width="18" height="14" viewBox="0 0 18 14" className="guide-pin absolute -top-3 z-[2] -translate-x-1/2" style={{ left: `${Math.max(3, Math.min(97, at * 100))}%` }}><path d="M2 1.5h14L9 12.500z" fill="var(--color-ink)" stroke="var(--color-bg)" strokeWidth="2" strokeLinejoin="round" paintOrder="stroke" /></svg>
);

/** Five parts of one width: the one you are in is lit, the one of your training has the rim. The mark stands in the middle of it, so its number moves to the left half. */
function ZonesNow({ bar, asks, markAt, unsure, away }: { bar: ZoneBar; asks: number | undefined; /** The one heart rate to steer on, as a share of the bar. */ markAt: number | undefined; unsure: boolean; away: boolean }) {
  return (
    <div className="relative mt-3 flex h-6 gap-0.5 leading-6" aria-hidden="true">
      {bar.parts.map(({ zone }) => {
        const here = zone === bar.zone && !unsure;
        const asked = zone === asks;
        return (
          <span key={zone} className={`flex-1 text-center font-bold ${here ? 'text-base leading-6' : 'text-sm leading-6'} ${asked ? 'z-[1] rounded-md' : zone === 1 ? 'rounded-l-xl rounded-r-sm' : zone === 5 ? 'rounded-l-sm rounded-r-xl' : 'rounded-sm'}`} style={{ background: here ? EFFORT_COLOR[zone] : `color-mix(in srgb, ${EFFORT_COLOR[zone]} 35%, var(--color-bg))`, color: here ? 'var(--color-on-status)' : 'var(--color-ink)', boxShadow: asked ? RIM : undefined }}>{asked && markAt !== undefined ? <span className="block w-1/2 pr-0.5">{zone}</span> : zone}</span>
        );
      })}
      {markAt !== undefined && <span className="absolute inset-y-0 z-[2] w-[3px] -translate-x-1/2" style={{ left: `${markAt * 100}%`, background: 'var(--color-ink)', boxShadow: '0 0 0 1.5px var(--color-bg)' }} />}
      {!away && <Pin at={bar.evenAt} />}
    </div>
  );
}

function PaceBar({ aim, pace, named }: { aim: PaceAim; pace: number | undefined; /** The band says the pace itself, and not its zone. */ named: boolean }) {
  const band = paceBand(aim.range, pace);
  return (
    <div className="relative mt-3 h-6 rounded-xl text-xs leading-6" aria-hidden="true" style={{ background: 'var(--color-track)', color: 'var(--color-ink-dim)' }}>
      <span className="absolute left-3">{guideText.slower}</span>
      <span className="absolute right-3">{guideText.faster}</span>
      <span className="absolute inset-y-0 grid place-items-center overflow-hidden whitespace-nowrap rounded-md font-bold" style={{ left: `${band.from * 100}%`, width: `${(band.to - band.from) * 100}%`, background: EFFORT_COLOR[aim.zone], color: 'var(--color-on-status)', boxShadow: RIM }}>{named ? formatPace((aim.range.fast + aim.range.slow) / 2) : guideText.zone(aim.zone)}</span>
      {band.at !== undefined && <Pin at={band.at} />}
    </div>
  );
}

const Heart = ({ bpm, zone, unsure, end }: { bpm: number | undefined; zone: ZoneBar['zone'] | undefined; unsure: boolean; end: boolean }) => (
  <div className={end ? 'text-right' : ''} role="img" aria-label={bpm === undefined ? `${guideText.heart}: ${heartStrapText.notConnected}` : heartStrapText.picture(bpm, zone === undefined ? '' : zone === 0 ? heartStrapText.below : heartStrapText.zone(zone))}>
    <p className="text-[13px] leading-[18px]" style={dim}>{guideText.heart}</p>
    <p className={`flex items-center gap-2 whitespace-nowrap text-[44px] font-bold leading-[46px] tabular-nums tracking-tight ${end ? 'justify-end' : ''}`} style={unsure || bpm === undefined ? dim : undefined}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill={zone && !unsure ? EFFORT_COLOR[zone] : 'var(--color-ink-dim)'}><path d="M12 21C5.500 16 2 12.500 2 8.500A5.500 5.500 0 0 1 12 5.300 5.500 5.500 0 0 1 22 8.500C22 12.500 18.500 16 12 21z" /></svg>
      {bpm ?? '--'}
    </p>
  </div>
);

export function PaceNow({ speedMps, aim, back, bpm, beaten, unsure, hr, target, effort, byPace }: {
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
  /** The one heart rate to steer on now, and the zone it is the middle of. */
  target?: { bpm: number; zone: 1 | 2 | 3 | 4 };
  effort?: Effort;
  /** This step has a pace to hold, so the bar is that of your pace, also with a chest strap. */
  byPace?: boolean;
}) {
  const pace = paceOfSpeed(speedMps);
  const steer = target && (bpm !== undefined || beaten) ? zoneBar(bpm ?? 0, hr) : undefined;
  if (target && steer) {
    return (
      <div className="min-w-0 flex-1">
        <div className="flex items-end justify-between gap-3">
          <Heart bpm={bpm} zone={bpm === undefined ? undefined : steer.zone} unsure={unsure} end={false} />
          <div className="pb-1 text-right">
            <p className="text-[13px] leading-[18px]" style={dim}>{guideText.steps.aimAt}</p>
            <p className="text-2xl font-bold leading-[30px] tabular-nums tracking-tight" style={{ color: EFFORT_COLOR[target.zone] }}>{target.bpm}</p>
          </div>
        </div>
        <ZonesNow bar={steer} asks={target.zone} markAt={zoneBar(target.bpm, hr)?.evenAt} unsure={unsure} away={bpm === undefined} />
      </div>
    );
  }
  // With a pace to aim for that bar takes over; without one an empty bar and dashes hold the place.
  const away = bpm === undefined && beaten && !aim;
  const zones = bpm === undefined && !away ? undefined : zoneBar(bpm ?? 0, hr);
  const beside = effort?.feel ? { label: guideText.steps.byFeel, value: effort.feel } : effort?.zone ? { label: guideText.steps.aimAt, value: guideText.steps.zone(effort.zone) } : aim ? { label: aim.whole ? guideText.paceAim : guideText.paceAimBlocks, value: paceRangeText(aim.range) } : back === undefined ? undefined : { label: guideText.backAround, value: back };
  const zone = away ? undefined : zones?.zone;
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-3">
        <div className="shrink-0">
          <p className="text-[13px] leading-[18px]" style={dim}>{guideText.paceNow}</p>
          {/* From ten minutes a kilometre, walking, it takes a figure more. */}
          <p className={`whitespace-nowrap font-bold leading-[46px] tabular-nums tracking-tight ${pace !== undefined && pace >= 600 ? 'text-[36px]' : 'text-[44px]'}`}>{pace === undefined ? <span style={dim}>…</span> : formatPace(pace)}<span className="ml-1 text-lg font-semibold tracking-normal" style={dim}>/km</span></p>
        </div>
        {/* In twenty seconds your heart rate comes too late to say anything. */}
        {!effort?.feel && (bpm !== undefined || away) ? <Heart bpm={bpm} zone={zone} unsure={unsure} end /> : beside && (
          <div className="min-w-0 text-right">
            <p className="text-[13px] leading-[18px]" style={dim}>{beside.label}</p>
            {/* With large letters on a narrow phone the range takes two lines. */}
            <p className={`font-bold tabular-nums ${aim || effort ? 'flex min-h-10 items-center justify-end text-[22px] leading-6' : 'whitespace-nowrap text-[44px] leading-[46px] tracking-tight'}`}>{beside.value}</p>
          </div>
        )}
      </div>
      {zones && !byPace ? <ZonesNow bar={zones} asks={effort ? effort.zone : aim?.zone} markAt={undefined} unsure={unsure} away={away} /> : aim && <PaceBar aim={aim} pace={pace} named={byPace === true} />}
    </div>
  );
}
