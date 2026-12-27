// Your pace while you run, against what your training asks. Without a pace to aim for only the figure stands there.

import { paceBand, paceOfSpeed, type PaceAim } from '../../../engine/route/turns/paceBand';
import { formatPace } from '../../../engine/running/racePaces';
import { paceRangeText } from '../../../engine/today/missionFacts';
import { guideText } from '../../../text/guide';
import { EFFORT_COLOR } from '../../core/effortColor';

export function PaceNow({ speedMps, aim, back }: { speedMps: number | undefined; aim: PaceAim | undefined; /** Stands there when there is no pace to aim for. */ back: string | undefined }) {
  const pace = paceOfSpeed(speedMps);
  const band = aim && paceBand(aim.range, pace);
  const beside = aim ? { label: aim.whole ? guideText.paceAim : guideText.paceAimBlocks, value: paceRangeText(aim.range) } : back === undefined ? undefined : { label: guideText.backAround, value: back };
  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] leading-[18px]" style={dim}>{guideText.paceNow}</p>
          <p className="whitespace-nowrap text-[44px] font-bold leading-[46px] tabular-nums tracking-tight">{pace === undefined ? <span style={dim}>…</span> : formatPace(pace)}<span className="ml-1 text-lg font-semibold tracking-normal" style={dim}>/km</span></p>
        </div>
        {beside && (
          <div className="text-right">
            <p className="text-[13px] leading-[18px]" style={dim}>{beside.label}</p>
            <p className={`whitespace-nowrap font-bold tabular-nums ${aim ? 'text-[22px] leading-10' : 'text-[44px] leading-[46px] tracking-tight'}`}>{beside.value}</p>
          </div>
        )}
      </div>
      {aim && band && (
        <div className="relative mt-3 h-6 rounded-xl text-xs leading-6" aria-hidden="true" style={{ background: 'var(--color-track)', color: 'var(--color-ink-dim)' }}>
          <span className="absolute left-3">{guideText.slower}</span>
          <span className="absolute right-3">{guideText.faster}</span>
          <span className="absolute inset-y-0 grid place-items-center overflow-hidden whitespace-nowrap rounded-md font-bold" style={{ left: `${band.from * 100}%`, width: `${(band.to - band.from) * 100}%`, background: EFFORT_COLOR[aim.zone], color: 'var(--color-on-status)', boxShadow: '0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-ink)' }}>{guideText.zone(aim.zone)}</span>
          {band.at !== undefined && (
            <svg width="18" height="14" viewBox="0 0 18 14" className="guide-pin absolute -top-3 -translate-x-1/2" style={{ left: `${band.at * 100}%` }}><path d="M2 1.5h14L9 12.500z" fill="var(--color-ink)" stroke="var(--color-bg)" strokeWidth="2" strokeLinejoin="round" paintOrder="stroke" /></svg>
          )}
        </div>
      )}
    </div>
  );
}
