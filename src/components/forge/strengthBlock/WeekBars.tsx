// Seven bars, one per day: strength in its colour, the other trainings in theirs. The words under each bar say what it is,
// so colour is not the only sign. When the letters of the phone are too large for that, the same words stand in two
// columns below the chart instead of running into each other.
import { useLayoutEffect, useRef, useState } from 'react';
import type { WeekBarDay, WeekBarLabel, WeekBarSport } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { coreText } from '../../../text/core';
import { strengthBlockText } from '../../../text/strengthBlock';

const COLOR: Record<WeekBarSport, string> = {
  strength: 'var(--color-chart-strength)', run: 'var(--color-chart-run)', walk: 'var(--color-chart-walk)', other: 'var(--color-chart-other)',
};
const HEIGHT = 96;
// A bar stays visible for a short training, and the longest one fills the track.
const MIN_PART = 12;
const FULL_MINUTES = 120;

const WORD: Record<WeekBarLabel, keyof typeof strengthBlockText.screen.bar> = {
  heel_zwaar: 'all', heel_licht: 'all', heel_zonder_benen: 'all', boven: 'upper', zonder_benen: 'upper', onder: 'legs', onder_licht: 'legs', duwen: 'push', trekken: 'pull',
  strength: 'strength', easy: 'easy', long: 'long', blocks: 'blocks', test: 'test', race: 'race', run: 'run', walk: 'walk', stroll: 'stroll', other: 'other',
};
const barWord = (label: WeekBarLabel): string => strengthBlockText.screen.bar[WORD[label]];

// One sentence for a screen reader, as LineChart gives; the picture itself is hidden from it.
export function WeekBars({ days }: { days: readonly WeekBarDay[] }) {
  const text = strengthBlockText.screen;
  const chart = useRef<HTMLDivElement>(null);
  const [tooWide, setTooWide] = useState(false);
  useLayoutEffect(() => {
    const el = chart.current;
    if (!el) return;
    const measure = () => setTooWide([...el.querySelectorAll('[data-word]')].some((w) => w.scrollWidth > w.clientWidth + 1));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    // The columns follow the screen, the words the letters.
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    el.querySelectorAll('[data-word]').forEach((w) => seen.observe(w));
    return () => seen.disconnect();
  }, [days]);
  const words = (d: WeekBarDay) => d.parts.filter((p) => p.label !== 'stroll').map((p) => barWord(p.label));
  const sentence = days.map((d) => {
    const what = d.parts.length === 0 ? text.barRest : d.parts.map((p) => text.barMinutes(barWord(p.label), p.minutes)).join(', ');
    return text.barAria(coreText.weekdaysLong[d.weekday], what);
  }).join('. ');
  return (
    <div role="img" aria-label={sentence}>
      <div ref={chart} aria-hidden="true" className="mx-chart-in grid grid-cols-7 gap-1.5">
        {days.map((d) => (
          <div key={d.weekday} data-day={d.weekday} className="flex min-w-0 flex-col items-center gap-1">
            <span className="flex w-full flex-col-reverse gap-0.5 overflow-hidden rounded-lg" style={{ height: HEIGHT, background: 'var(--color-track)' }}>
              {d.parts.map((p, i) => (
                <span key={i} className="w-full shrink-0 rounded-md" style={{ height: Math.max(MIN_PART, Math.min(HEIGHT, (p.minutes / FULL_MINUTES) * HEIGHT)), background: COLOR[p.sport] }} />
              ))}
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--color-ink)' }}>{coreText.weekdaysInText[d.weekday]}</span>
            {words(d).map((word, i) => <span key={i} data-word="" className={`w-full text-center text-xs ${tooWide ? 'invisible -mb-1 h-0' : ''}`} style={{ color: 'var(--color-ink-dim)' }}>{word}</span>)}
          </div>
        ))}
      </div>
      {tooWide && (
        <div aria-hidden="true" className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          {days.filter((d) => words(d).length > 0).map((d) => (
            <span key={d.weekday} style={{ color: 'var(--color-ink-dim)' }}>
              <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{coreText.weekdaysInText[d.weekday]}</span> {words(d).join(', ')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
