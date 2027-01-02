import type { HTMLAttributes, ReactNode } from 'react';
import { haptics } from '../../utils/haptics';
import { BackButton } from './BackButton';
import { SkyBand } from './SkyBand';
import { Icon, type IconName } from './icons';
import { EFFORT_COLOR } from './effortColor';
import { CountUp } from './CountUp';
import '../settings/settings.css';
import './sheets.css';

// On the light sky (SkyBand) the same card becomes the almost white one by itself.
export function Card({ children, className = '', texture = false, ...rest }: { children: ReactNode; className?: string; texture?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className' | 'style'>) {
  return (
    <div
      {...rest}
      className={`ui-card rounded-2xl border p-4 ${texture ? 'topo-texture' : ''} ${className}`}
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
    >
      {children}
    </div>
  );
}

// Everything inside reads the normal tokens and becomes dark on light by itself (`.on-light` in index.css).
export function LightCard({ children, className = '', as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' }) {
  const Tag = as;
  return (
    <Tag className={`on-light light-card rounded-2xl p-4 ${className}`} style={{ background: 'var(--color-light-card)' }}>
      {children}
    </Tag>
  );
}

// The main button. One per screen.
export function PrimaryButton({
  children,
  onClick,
  disabled,
  className = '',
  fullWidth = true,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  fullWidth?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${fullWidth ? 'w-full' : 'flex-1'} min-h-[52px] rounded-xl px-4 py-3 text-base font-semibold active:opacity-80 disabled:opacity-40 mx-primary ${className}`}
      style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}
    >
      {children}
    </button>
  );
}

// A normal button beside the main one. `tall`: as high as the main button, for two equal buttons side by side.
// `ink`: without mint, on a screen that has its mint already; `strong` marks the one that helps most.
export function SecondaryButton({
  children,
  onClick,
  disabled,
  className = '',
  tall = false,
  tone,
  strong = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  tall?: boolean;
  tone?: 'ink';
  strong?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex-1 ${tall ? 'min-h-[52px] text-base font-semibold' : 'min-h-[44px] text-sm font-medium'} rounded-xl px-3 py-2 active:opacity-70 disabled:opacity-40 ${className}`}
      style={tone === 'ink'
        ? { border: `1.5px solid var(--color-${strong ? 'ink' : 'control-border'})`, color: 'var(--color-ink)', fontWeight: strong ? 600 : undefined }
        : { border: '1.5px solid color-mix(in srgb, var(--color-action) 75%, transparent)', color: 'var(--color-action)' }}
    >
      {children}
    </button>
  );
}

// On is a dim mint with a mint edge, so that the filled mint button stays the one accent of the screen. A row in the
// settings is itself the button and draws only this track.
export function ToggleVisual({ checked, className = '' }: { checked: boolean; className?: string }) {
  return <span aria-hidden="true" className={`st-switch ${className}`} data-on={checked} />;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        haptics.tap();
        onChange(!checked);
      }}
      // A real box of 44 by 44 px; the negative margin keeps the height of the row.
      className="-my-2.5 flex h-11 w-11 shrink-0 items-center rounded-full"
    >
      <ToggleVisual checked={checked} />
    </button>
  );
}

export function InfoButton({ onClick, label = 'Meer informatie', compact = false, expanded }: { onClick: () => void; label?: string; compact?: boolean; expanded?: boolean }) {
  // `compact`: the small circle of the settings, 20 px with an invisible edge up to 44 px.
  if (compact) {
    return (
      <button type="button" onClick={onClick} aria-label={label} className="st-info">
        <Icon name="info" size={14} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      // A real box of 44 by 44 px around the circle of 24 px; the negative margin keeps the height of the title line.
      className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
      style={{ color: 'var(--color-ink-dim)' }}
    >
      <span className="flex h-6 w-6 items-center justify-center rounded-full border" style={{ borderColor: 'var(--color-control-border)' }}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="11" x2="12" y2="16.5" />
          <circle cx="12" cy="7.5" r="0.25" fill="currentColor" />
        </svg>
      </span>
    </button>
  );
}

// A number inside a sentence in Marcellus: Marcellus is for words and Inter for numbers.
export function Num({ children }: { children: ReactNode }) {
  return <span className="font-sans tabular-nums">{children}</span>;
}

// A text in Marcellus with numbers in it ("15 km wandeling"): the numbers become Inter with fixed-width digits.
export function NumText({ children }: { children: string }) {
  const parts = children.split(/(\d+(?:[.,:]\d+)*)/);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <Num key={i}>{part}</Num> : part))}
    </>
  );
}

// The colour is that of the current tab (--color-page). At most one per card. `tone` is for an eyebrow with a meaning
// of its own.
// `warn` means that something needs attention: a dim eyebrow with an amber dot before it. An amber eyebrow does not
// exist.
// `as="span"` is for inside a button or a line of text, where a div is not allowed.
export function Eyebrow({ children, as = 'div', tone, warn }: { children: ReactNode; as?: 'div' | 'span'; tone?: string; warn?: boolean }) {
  const Tag = as;
  const layout = warn ? 'flex items-center gap-1.5 ' : as === 'span' ? 'block ' : '';
  return (
    <Tag className={`${layout}text-xs font-semibold uppercase leading-4 tracking-[0.08em]`} style={{ color: warn ? 'var(--color-ink-dim)' : tone ?? 'var(--color-page)' }}>
      {warn && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
      {children}
    </Tag>
  );
}

// The band runs to the top edge: the page below has `pt-6`, and the band pulls that straight itself. `line` is at
// most one line, and `right` is beside the title.
export function PageHeader({
  eyebrow,
  title,
  line,
  fallback,
  right,
}: {
  eyebrow?: string;
  title: string;
  line?: string;
  fallback?: string;
  right?: ReactNode;
}) {
  return (
    <div className="-mt-6 -mb-2">
      <SkyBand variant="low">
        <div className="flex items-start gap-2">
          <BackButton fallback={fallback} />
          <div className="min-w-0 flex-1 pt-1">
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            <h1 className="font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{title}</h1>
            {line && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>}
          </div>
          {right}
        </div>
      </SkyBand>
    </div>
  );
}

// What ASCEND keeps up or receives by itself.
export function AutoTag() {
  return <span className="st-auto">auto</span>;
}

// A setting that differs from the advice. When the row already says so in its label, the dot is silent for a screen
// reader (`hidden`).
export function AdjustedTag({ hidden = false }: { hidden?: boolean }) {
  return (
    <span
      {...(hidden ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'aangepast' })}
      className="inline-block shrink-0 rounded-full"
      style={{ width: 8, height: 8, background: 'var(--color-action)', opacity: 0.55 }}
    />
  );
}

// A dashed chip is "Eigen gewicht" or "Anders". `tone="quiet"`: chosen without mint, for a row of choices on a screen
// that has its mint accent somewhere else.
export function Chip({ selected, onClick, children, dashed = false, label, tone }: { selected?: boolean; onClick: () => void; children: ReactNode; dashed?: boolean; label?: string; tone?: 'quiet' | 'lead' }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        onClick();
      }}
      aria-pressed={selected === undefined ? undefined : selected}
      aria-label={label}
      className={`st-chip${dashed ? ' dashed' : ''}${tone ? ` ${tone}` : ''}`}
    >
      {children}
    </button>
  );
}

// A segment is 36 px in a strip of 44 px; with `tall` the segment itself is 44 px.
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  tall = false,
}: {
  options: { value: T; label: ReactNode; disabled?: boolean; aria?: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  label: string;
  tall?: boolean;
}) {
  return (
    <div className={`st-seg${tall ? ' tall' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.aria}
          disabled={o.disabled}
          onClick={() => {
            haptics.tap();
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  label,
  display,
  onDec,
  onInc,
  decDisabled = false,
  incDisabled = false,
  decLabel,
  incLabel,
  compact = false,
}: {
  label: string;
  display: ReactNode;
  onDec: () => void;
  onInc: () => void;
  decDisabled?: boolean;
  incDisabled?: boolean;
  decLabel: string;
  incLabel: string;
  compact?: boolean;
}) {
  return (
    <div>
      <p className="st-lab">{label}</p>
      <div className="st-stepper" role="group" aria-label={label} style={compact ? { gridTemplateColumns: '44px 1fr 44px' } : undefined}>
        <button type="button" disabled={decDisabled} aria-label={decLabel} onClick={() => { haptics.tap(); onDec(); }}>
          <Icon name="min" size={18} />
        </button>
        <span aria-live="polite">{display}</span>
        <button type="button" disabled={incDisabled} aria-label={incLabel} onClick={() => { haptics.tap(); onInc(); }}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  );
}

// The label is above the number, never beside it. The sizes: s for a row or tile, m beside a hero, l the hero of a
// card, xl the one hero of the screen.
const STAT_SIZE = { s: 'text-xl', m: 'text-[28px]', l: 'text-[40px] tracking-[-0.03em]', xl: 'text-[56px] tracking-[-0.04em]' } as const;
export function Stat({
  label,
  value,
  unit,
  size = 's',
  className = '',
  as: Tag = 'div',
}: {
  label?: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  size?: keyof typeof STAT_SIZE;
  className?: string;
  // 'span' inside a button, because a div in a button is not valid HTML.
  as?: 'div' | 'span';
}) {
  return (
    <Tag className={`flex min-w-0 flex-col gap-1 ${className}`}>
      {label && <span className="text-xs font-medium leading-4" style={{ color: 'var(--color-ink-dim)' }}>{label}</span>}
      <span className={`whitespace-nowrap font-sans font-semibold leading-none tabular-nums tracking-[-0.02em] ${STAT_SIZE[size]}`} style={{ color: 'var(--color-ink)' }}>
        {(size === 'l' || size === 'xl') && typeof value === 'number' && Number.isInteger(value) && value >= 0 ? <CountUp value={value} /> : value}
        {unit && <span className="ml-[3px] text-sm font-medium tracking-normal" style={{ color: 'var(--color-ink-dim)' }}>{unit}</span>}
      </span>
    </Tag>
  );
}

// A short state at the right of a row, at most one per row. `action` is filled mint; the others are a soft tint with
// the colour as text.
const PILL_TONE = {
  action: { bg: 'var(--color-action-fill)', fg: 'var(--color-on-action)' },
  progress: { bg: 'color-mix(in srgb, var(--color-progress) 16%, transparent)', fg: 'var(--color-progress)' },
  status: { bg: 'color-mix(in srgb, var(--color-status) 14%, transparent)', fg: 'var(--color-status)' },
  warning: { bg: 'color-mix(in srgb, var(--color-warning) 16%, transparent)', fg: 'var(--color-warning)' },
  danger: { bg: 'color-mix(in srgb, var(--color-danger-text) 14%, transparent)', fg: 'var(--color-danger-text)' },
  neutral: { bg: 'transparent', fg: 'var(--color-ink-dim)' },
} as const;
export function StatusPill({ children, tone = 'status', icon }: { children: ReactNode; tone?: keyof typeof PILL_TONE; icon?: IconName }) {
  const t = PILL_TONE[tone];
  return (
    <span
      className="inline-flex h-6 w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold"
      style={{ background: t.bg, color: t.fg, boxShadow: tone === 'neutral' ? 'inset 0 0 0 1px var(--color-card-border)' : undefined }}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  );
}

// `value` is a part from 0 to 1.
export function Ring({
  value,
  label,
  size = 68,
  stroke = 7,
  marks,
  children,
}: {
  value: number;
  label: string;
  size?: number;
  stroke?: number;
  // Marks on the track, as a part of the ring from the top, clockwise (0.5 is at the bottom).
  marks?: number[];
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  const c = size / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-track)" strokeWidth={stroke} />
        {pct > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-progress)" strokeWidth={stroke} strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} className="mx-ring" />
        )}
        {marks?.map((m) => {
          const a = m * 2 * Math.PI;
          const r1 = r - stroke / 2 - 1;
          const r2 = r + stroke / 2 + 1;
          return <line key={m} x1={c + r1 * Math.cos(a)} y1={c + r1 * Math.sin(a)} x2={c + r2 * Math.cos(a)} y2={c + r2 * Math.sin(a)} stroke="var(--color-ink)" strokeWidth={2} strokeLinecap="round" />;
        })}
      </svg>
      {children && <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>}
    </div>
  );
}

// `value` is a part from 0 to 1; above 1 the bar stays full.
export function Meter({ value, label, tone = 'progress' }: { value: number; label: string; tone?: 'progress' | 'status' | 'warning' }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-1.5 w-full overflow-hidden rounded-full"
      style={{ background: 'var(--color-track)' }}
    >
      <div className="mx-meter h-full rounded-full" style={{ width: `${pct}%`, background: `var(--color-${tone})` }} />
    </div>
  );
}

// The names Z1 to Z5 are below the bar, because colour is never the only signal. `active` is empty when no zone
// applies.
// `grow`: the bar grows once from left to right when it appears.
// `share`: the result, in seconds per zone 1 to 5. Each zone is then as wide as the time in it, and a zone without
// time drops out. Only a part of at least a tenth has its name below it; the sentence under the bar names the
// minutes.
// `bare`: without the names under the bar, where the zone stands beside it.
export function ZoneBar({ active, label, grow = false, share, bare = false }: { active?: 1 | 2 | 3 | 4 | 5; label?: string; grow?: boolean; share?: readonly number[]; bare?: boolean }) {
  const zones = [1, 2, 3, 4, 5] as const;
  const total = share ? share.reduce((a, b) => a + b, 0) : 0;
  if (share && total > 0) {
    const parts = zones.filter((z) => (share[z - 1] ?? 0) > 0);
    return (
      <div className="flex flex-col gap-2" role="img" aria-label={label ?? 'Tijd per zone'}>
        <div aria-hidden="true" className={`flex items-center gap-1${grow ? ' mx-zonebar' : ''}`}>
          {parts.map((z) => (
            <span key={z} className="rounded" style={{ flex: share[z - 1] / total, minWidth: 4, height: 12, background: EFFORT_COLOR[z] }} />
          ))}
        </div>
        {!bare && (
          <div aria-hidden="true" className="flex gap-1">
            {parts.map((z) => (
              <span key={z} className="overflow-hidden text-center text-xs leading-4 tabular-nums" style={{ flex: share[z - 1] / total, minWidth: 4, fontWeight: 500, color: 'var(--color-ink-dim)' }}>
                {share[z - 1] / total >= 0.1 ? `Z${z}` : ''}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2" role="img" aria-label={label ?? (active ? `Zone ${active}` : 'Zone 1 tot 5')}>
      <div aria-hidden="true" className={`flex items-center gap-1${grow ? ' mx-zonebar' : ''}`}>
        {zones.map((z) => (
          <span
            key={z}
            className="rounded"
            style={{
              flex: z === active ? 2 : 1,
              height: z === active ? 12 : 8,
              background: z === active ? EFFORT_COLOR[z] : `color-mix(in srgb, ${EFFORT_COLOR[z]} 28%, var(--color-track))`,
            }}
          />
        ))}
      </div>
      {!bare && (
        <div aria-hidden="true" className="flex gap-1">
          {zones.map((z) => (
            <span
              key={z}
              className="text-center text-xs leading-4 tabular-nums"
              style={{ flex: z === active ? 2 : 1, fontWeight: z === active ? 700 : 500, color: z === active ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}
            >
              Z{z}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Absolute at the top of the panel (which is `relative`), so the heading does not move. The whole panel is the drag
// area (useSheetClose).
export function SheetGrip() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center pt-2">
      <span className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
    </div>
  );
}
