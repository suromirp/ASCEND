import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { hasSettingsHelp } from '../../data/settingsHelpKeys';
import { ANY_HOUR, clockMinutes, type HourRange } from '../../utils/clock';
import { timePickerText } from '../../text/timePicker';
import { SkyRidge } from '../core/SkyBand';
import { Icon } from '../core/icons';
import { InfoButton } from '../core/ui';
import { InfoSheet, Sheet } from './Sheet';

const ROW = 44;
const two = (n: number) => String(n).padStart(2, '0');

// Sun from 06:00 to 20:00, moon for the rest of the day, along one arc above the ridge.
function DaySky({ minutes }: { minutes: number }) {
  const day = minutes >= 360 && minutes < 1200;
  const t = day ? (minutes - 360) / 840 : ((minutes - 1200 + 1440) % 1440) / 600;
  const x = 28 + t * 304;
  const y = 92 - Math.sin(t * Math.PI) * 62;
  return (
    <div
      className="relative h-[clamp(96px,17vh,136px)] overflow-hidden rounded-2xl"
      style={{ background: day ? 'linear-gradient(var(--color-sky-top), var(--color-sky-bottom))' : 'linear-gradient(var(--color-bg), var(--color-raised))' }}
      aria-hidden="true"
    >
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 360 136">
        <path d="M28 92 Q180 -32 332 92" fill="none" stroke={day ? 'var(--color-light-control)' : 'var(--color-control-border)'} strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
        {!day && [[52, 26], [98, 48], [236, 20], [292, 44], [164, 14]].map(([sx, sy]) => <circle key={sx} cx={sx} cy={sy} r="1.3" fill="var(--color-ink)" opacity="0.6" />)}
        <circle cx={x} cy={y} r="20" fill={day ? 'var(--color-sport-mountain)' : 'var(--color-ink)'} opacity="0.22" />
        <circle cx={x} cy={y} r="11" fill={day ? 'var(--color-sport-mountain)' : 'var(--color-ink)'} />
        {!day && <circle cx={x + 5} cy={y - 4} r="9" fill="var(--color-bg)" />}
      </svg>
      <div className={`[&>svg]:absolute [&>svg]:inset-x-0 [&>svg]:bottom-0 [&>svg]:h-14 [&>svg]:w-full ${day ? '' : 'opacity-35'}`}>
        <SkyRidge />
      </div>
    </div>
  );
}

// A wheel you flick or tap; arrow keys step one.
function Wheel({ label, first, count, value, onChange }: { label: string; first: number; count: number; value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const index = value - first;
  // The wheel is put in place once. After that only your finger or a key moves it: writing scrollTop in answer to its
  // own scroll event makes it jump back on a slow phone.
  const start = useRef(index);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = start.current * ROW;
  }, []);
  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + count) % count;
    if (ref.current) ref.current.scrollTop = next * ROW;
    onChange(first + next);
  }
  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={first}
      aria-valuemax={first + count - 1}
      aria-valuetext={two(value)}
      onKeyDown={key}
      onScroll={(e) => {
        const next = Math.min(count - 1, Math.max(0, Math.round(e.currentTarget.scrollTop / ROW)));
        if (first + next !== value) onChange(first + next);
      }}
      data-no-sheet-drag
      className="w-[72px] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [touch-action:pan-y]"
      style={{ height: ROW * 5, paddingBlock: ROW * 2, maskImage: 'linear-gradient(transparent, black 35%, black 65%, transparent)' }}
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' })}
          className="flex snap-center items-center justify-center tabular-nums"
          style={{ height: ROW, fontSize: i === index ? 24 : 17, color: i === index ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}
        >
          {two(first + i)}
        </div>
      ))}
    </div>
  );
}

export function TimePickerSheet({ eyebrow, title, line, helpKey, range = ANY_HOUR, value, fallback, others = [], onSave, onClose }: {
  eyebrow: string;
  title: string;
  line?: string;
  helpKey?: string;
  range?: HourRange;
  // The stored choice; when it is not a time (one of `others`) the wheels start at `fallback`, else at noon.
  value: string;
  fallback?: string;
  others?: { value: string; label: string }[];
  onSave: (time: string) => void;
  onClose: () => void;
}) {
  const first = range.fromHour;
  const stored = clockMinutes(value) ?? clockMinutes(fallback) ?? 20 * 60;
  // A time from before the range (an older choice) starts the wheels at the nearest end.
  const start = Math.min(Math.max(stored, first * 60), range.toHour * 60 + 59);
  const [hour, setHour] = useState(Math.floor(start / 60));
  const [minute, setMinute] = useState(start % 60);
  const [help, setHelp] = useState(false);
  const time = `${two(hour)}:${two(minute)}`;
  return (
    <>
      <Sheet
        eyebrow={eyebrow}
        title={title}
        line={line}
        onClose={onClose}
        action={helpKey && hasSettingsHelp(helpKey) ? <span className="mt-2.5 flex"><InfoButton label={timePickerText.help} onClick={() => setHelp(true)} /></span> : undefined}
      >
        {(close) => (
          <>
            <DaySky minutes={hour * 60 + minute} />
            <div className="relative mt-2 flex items-center justify-center gap-1">
              <div className="pointer-events-none absolute left-1/2 w-44 -translate-x-1/2 rounded-xl border" style={{ top: ROW * 2, height: ROW, background: 'var(--color-raised)', borderColor: 'var(--color-card-border)' }} />
              <div className="relative"><Wheel label={timePickerText.hour} first={first} count={range.toHour - first + 1} value={hour} onChange={setHour} /></div>
              <span className="relative text-xl" aria-hidden="true">:</span>
              <div className="relative"><Wheel label={timePickerText.minutes} first={0} count={60} value={minute} onChange={setMinute} /></div>
            </div>
            {/* The buttons stay in view when a large text size makes the sheet scroll. */}
            <div className="st-btns col sticky -bottom-6 z-10 -mb-6 pb-6 pt-2" style={{ background: 'var(--color-surface)' }}>
              <button type="button" className="st-btn gold" onClick={() => { onSave(time); close(); }}>{timePickerText.set(time)}</button>
              {others.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className="st-btn"
                  aria-pressed={o.value === value}
                  style={o.value === value ? { background: 'var(--color-raised)', borderColor: 'var(--color-status)' } : undefined}
                  onClick={() => { onSave(o.value); close(); }}
                >
                  {o.value === value && <Icon name="gedaan" size={20} />}
                  {o.label}
                </button>
              ))}
            </div>
          </>
        )}
      </Sheet>
      {help && helpKey && <InfoSheet helpKey={helpKey} onClose={() => setHelp(false)} />}
    </>
  );
}
