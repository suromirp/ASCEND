import type { ReactNode } from 'react';
import { groundMeters, STEEP_FROM, type Ground, type Terrain } from '../../../engine/route/turns/terrain';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import { Icon, type IconName } from '../../core/icons';
import { CLIMB_COLOR, GROUND_COLOR } from './guideLook';

/** A round button on the map: 56 px, because you tap it while running. */
export function MapRound({ label, onClick, icon, on, children }: { label: string; onClick: () => void; icon?: IconName; /** For a button that opens something. */ on?: boolean; children?: ReactNode }) {
  return (
    <button type="button" aria-label={label} aria-expanded={on} onClick={onClick} className="pointer-events-auto grid h-14 w-14 place-items-center rounded-full border text-[17px] font-bold" style={{ background: on ? 'var(--color-ink)' : 'var(--color-bg)', borderColor: 'var(--color-card-border)', color: on ? 'var(--color-bg)' : 'var(--color-ink)' }}>
      {icon ? <Icon name={icon} size={24} /> : children}
    </button>
  );
}

/** Closer and further, as one piece on the map. */
export function MapSize({ end, onStep }: { /** 1: as close as it gets, -1: as far. */ end: 1 | -1 | 0; onStep: (step: 1 | -1) => void }) {
  return (
    <div data-corner className="pointer-events-auto w-14 overflow-hidden rounded-full border" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
      <button type="button" aria-label={guideText.zoomIn} disabled={end === 1} onClick={() => onStep(1)} className="grid h-14 w-full place-items-center border-b active:opacity-60 disabled:opacity-40" style={{ borderColor: 'var(--color-card-border)' }}><Icon name="plus" size={26} /></button>
      <button type="button" aria-label={guideText.zoomOut} disabled={end === -1} onClick={() => onStep(-1)} className="grid h-14 w-full place-items-center active:opacity-60 disabled:opacity-40"><Icon name="min" size={26} /></button>
    </div>
  );
}

/** The head of a view over the start of a run, with the way back. */
export function ViewHead({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="-ml-3 flex items-center">
      <button type="button" onClick={onBack} aria-label={guideText.back} className="grid h-11 w-11 shrink-0 place-items-center"><Icon name="terug" size={22} /></button>
      <h2 className="font-display text-[26px] leading-8">{title}</h2>
    </div>
  );
}

/** Neutral: the mint on this screen is the line you follow. */
export function RunButton({ children, onClick, filled = false, slim = false, disabled = false }: { children: ReactNode; onClick: () => void; filled?: boolean; slim?: boolean; disabled?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={`flex shrink-0 items-center justify-center gap-2 rounded-full border-[1.5px] font-semibold disabled:opacity-60 ${slim ? 'h-11 px-4 text-[15px]' : 'h-14 px-5 text-[17px]'}`} style={filled ? { background: 'var(--color-ink)', borderColor: 'var(--color-ink)', color: 'var(--color-bg)' } : { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>{children}</button>;
}

export function Fact({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="min-w-0">
      <p className="whitespace-nowrap text-[13px] leading-[18px]" style={{ color: 'var(--color-ink-dim)' }}>{label}</p>
      <p className="whitespace-nowrap text-2xl font-semibold leading-7 tabular-nums tracking-tight">{value}{unit && <span className="ml-[3px] text-sm font-medium tracking-normal" style={{ color: 'var(--color-ink-dim)' }}>{unit}</span>}</p>
    </div>
  );
}

/** The place of a number that is still being fetched, as high as the number itself. */
export function FactToCome({ label }: { label: string }) {
  return (
    <div className="min-w-0">
      <p className="whitespace-nowrap text-[13px] leading-[18px]" style={{ color: 'var(--color-ink-dim)' }}>{label}</p>
      <div className="flex h-7 items-center"><span className="h-4 w-9 rounded" style={{ background: 'var(--color-track)' }} /></div>
    </div>
  );
}

/** What the colours of the graph mean. */
export function ClimbLegend() {
  return (
    <div className="ml-auto w-36">
      <p className="text-[13px] leading-[18px]" style={{ color: 'var(--color-ink-dim)' }}>{guideText.steep}</p>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full">{CLIMB_COLOR.map((color) => <span key={color} className="flex-1" style={{ background: color }} />)}</div>
      <div className="relative mt-0.5 h-4 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
        {STEEP_FROM.map((from, i) => <span key={from} className="absolute -translate-x-1/2" style={{ left: `${(i + 1) * 25}%` }}>{Math.round(from * 100)}{i === STEEP_FROM.length - 1 ? '%' : ''}</span>)}
      </div>
    </div>
  );
}

/** What the colours of the band mean, with how far. */
export function GroundLegend({ terrain }: { terrain: Terrain }) {
  const meters = groundMeters(terrain);
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
      {(Object.keys(meters) as Ground[]).filter((g) => meters[g] >= 50).map((g) => (
        <li key={g} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded" style={{ background: GROUND_COLOR[g] }} />
          {guideText.grounds[g]} {guideText.km(formatNumberNL(meters[g] / 1000, 1))}
        </li>
      ))}
    </ul>
  );
}
