// The course of a day as one picture: temperature as a line, the chance of rain as bars, dark as a darker ground and
// the training as the one mint mark. The whole graph is one control: slide or tap to another hour and the page
// follows. All numbers come from engine/weather/weatherCourse.ts.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { DayCourse } from '../../engine/weather/weatherCourse';
import { pad } from '../../utils/pad';
import { weatherPageText } from '../../text/weatherPage';

const HEIGHT = 160;
const TOP = 22;
const BOTTOM = 138;
const TEMP_TOP = 42;
const TEMP_BOTTOM = 74;
const RAIN_BASE = 134;
const RAIN_HEIGHT = 34;
const LABEL_EVERY = 3;
// A finger moves this far sideways before it counts as a drag, and stays within it for a tap.
const DRAG_FROM_PX = 10;
const INK = 'var(--color-ink)';
const DIM = 'var(--color-ink-dim)';

export function DayCourseChart({ course, start, minutes, best, hours, onPick }: {
  course: DayCourse;
  // The hour the training starts in and how long it takes.
  start: number;
  minutes: number;
  // A better block of the day, drawn as a dashed frame.
  best?: { from: number; to: number };
  // The hours a start can be picked in.
  hours: readonly number[];
  onPick: (hour: number) => void;
}) {
  const T = weatherPageText.course;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const span = course.toHour - course.fromHour;
  const x = (hour: number) => 2 + ((Math.min(course.toHour, Math.max(course.fromHour, hour)) - course.fromHour) * (width - 4)) / span;
  const temps = course.hours.map((h) => h.tempC);
  const low = Math.min(...temps);
  const high = Math.max(...temps);
  const y = (tempC: number) => TEMP_BOTTOM - ((tempC - low) / Math.max(1, high - low)) * (TEMP_BOTTOM - TEMP_TOP);
  const step = (width - 4) / span;
  const end = start + minutes / 60;
  // A number under the edge of the training would be struck through; the card above already says it.
  const free = (hour: number, from: number, to: number) => x(hour) < from - 16 || x(hour) > to + 16;
  const clear = (hour: number) => free(hour, x(start), Math.max(x(start) + 8, x(end))) && (!best || (free(hour, x(best.from), x(best.from)) && free(hour, x(best.to), x(best.to))));

  const pickAt = (clientX: number) => {
    const node = box.current;
    if (!node || hours.length === 0 || width <= 0) return;
    const hour = course.fromHour + ((clientX - node.getBoundingClientRect().left - 2) / (width - 4)) * span - minutes / 120;
    const nearest = hours.reduce((a, b) => (Math.abs(b - hour) < Math.abs(a - hour) ? b : a), hours[0]);
    if (nearest !== start) onPick(nearest);
  };
  // A finger that scrolls the page over the graph must not move the hour: a tap picks when the finger lifts where it
  // came down, and a drag only starts after a clear move sideways.
  const touch = useRef<{ x: number; y: number; drag: boolean }>(undefined);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    touch.current = { x: e.clientX, y: e.clientY, drag: false };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    if (!t) return;
    const dx = Math.abs(e.clientX - t.x);
    if (!t.drag && dx >= DRAG_FROM_PX && dx > Math.abs(e.clientY - t.y) * 1.5) t.drag = true;
    if (t.drag) pickAt(e.clientX);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    touch.current = undefined;
    if (t && !t.drag && Math.abs(e.clientX - t.x) < DRAG_FROM_PX && Math.abs(e.clientY - t.y) < DRAG_FROM_PX) pickAt(e.clientX);
  };
  const onCancel = () => {
    touch.current = undefined;
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    if (dir === 0) return;
    e.preventDefault();
    const next = dir < 0 ? [...hours].reverse().find((h) => h < start) : hours.find((h) => h > start);
    if (next !== undefined) onPick(next);
  };

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={T.pick}
      aria-valuemin={hours[0] ?? start}
      aria-valuemax={hours[hours.length - 1] ?? start}
      aria-valuenow={start}
      aria-valuetext={T.hour(pad(start))}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onPointerLeave={onCancel}
      onKeyDown={onKey}
      className="w-full select-none [touch-action:pan-y]"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden className="block tabular-nums" fontSize={12}>
          <rect x={2} y={TOP} width={width - 4} height={BOTTOM - TOP} rx={8} fill="var(--color-raised)" fillOpacity={0.55} />
          {course.sunriseAt !== undefined && course.sunriseAt > course.fromHour && (
            <rect x={2} y={TOP} width={x(course.sunriseAt) - 2} height={BOTTOM - TOP} rx={8} fill="var(--color-charcoal)" />
          )}
          {course.sunsetAt !== undefined && course.sunsetAt < course.toHour && (
            <rect x={x(course.sunsetAt)} y={TOP} width={width - 2 - x(course.sunsetAt)} height={BOTTOM - TOP} rx={8} fill="var(--color-charcoal)" />
          )}
          {course.sunrise && course.sunriseAt !== undefined && (
            <text x={Math.max(x(course.sunriseAt), 46)} y={13} textAnchor="middle" fill={DIM}>{T.sunrise(course.sunrise)}</text>
          )}
          {course.sunset && course.sunsetAt !== undefined && (
            <text x={Math.min(x(course.sunsetAt), width - 58)} y={13} textAnchor="middle" fill={DIM}>{T.sunset(course.sunset)}</text>
          )}

          {course.hours.filter((h) => h.hour < course.toHour && h.precipProb !== undefined).map((h) => {
            const tall = Math.max(2, ((h.precipProb ?? 0) / 100) * RAIN_HEIGHT);
            const inside = h.hour >= Math.floor(start) && h.hour < end;
            return <rect key={h.hour} x={x(h.hour) + 3} y={RAIN_BASE - tall} width={Math.max(2, step - 6)} height={tall} rx={2.5} fill={inside ? DIM : 'var(--color-picture)'} />;
          })}

          <polyline fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={course.hours.map((h) => `${x(h.hour)},${y(h.tempC)}`).join(' ')} />
          {course.hours.filter((h) => (h.hour - course.fromHour) % LABEL_EVERY === 0 && h.hour < course.toHour).map((h) => (
            <g key={h.hour}>
              <circle cx={x(h.hour)} cy={y(h.tempC)} r={3} fill={INK} />
              {clear(h.hour) && <text x={Math.max(x(h.hour), 10)} y={y(h.tempC) - 8} textAnchor="middle" fontWeight={600} fill={INK}>{h.tempC}°</text>}
              <text x={h.hour === course.fromHour ? 2 : x(h.hour)} y={156} textAnchor={h.hour === course.fromHour ? 'start' : 'middle'} fill={DIM}>{T.hour(String(h.hour))}</text>
            </g>
          ))}

          {best && <rect x={x(best.from)} y={TOP + 1} width={x(best.to) - x(best.from)} height={BOTTOM - TOP - 2} rx={6} fill="none" stroke={INK} strokeWidth={1.5} strokeDasharray="4 4" />}
          <rect x={x(start)} y={TOP + 1} width={Math.max(8, x(end) - x(start))} height={BOTTOM - TOP - 2} rx={6} fill="var(--color-action-soft)" stroke="var(--color-action)" strokeWidth={1.5} />
          <rect x={(x(start) + Math.max(x(start) + 8, x(end))) / 2 - 7} y={TOP - 2} width={14} height={5} rx={2.5} fill="var(--color-action)" />
        </svg>
      )}
    </div>
  );
}

export function CourseLegend({ best }: { best: boolean }) {
  const T = weatherPageText.course;
  const item = 'flex items-center gap-1.5';
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs" style={{ color: DIM }} aria-hidden>
      <span className={item}><i className="block h-3 w-3 rounded-[3px] border-[1.5px]" style={{ borderColor: 'var(--color-action)', background: 'var(--color-action-soft)' }} />{T.training}</span>
      {best && <span className={item}><i className="block h-3 w-3 rounded-[3px] border-[1.5px] border-dashed" style={{ borderColor: INK }} />{T.best}</span>}
      <span className={item}><i className="block h-0.5 w-3.5" style={{ background: INK }} />{T.degrees}</span>
      <span className={item}><i className="block h-3 w-1.5 rounded-[2px]" style={{ background: 'var(--color-picture)' }} />{T.rainChance}</span>
      <span className={item}><i className="block h-3 w-3 rounded-[3px] border" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)' }} />{T.dark}</span>
    </div>
  );
}
