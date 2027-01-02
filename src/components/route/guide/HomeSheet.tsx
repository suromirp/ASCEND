// The two ways back to your start, each gone with one tap. The colour is that of its line on the map.

import { minutesHome } from '../../../engine/route/turns/wayHome';
import type { GuidedState } from '../../../integrations/routeCues';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import { RunButton } from './GuideParts';
import type { HomeWay, useFreeRun } from './useFreeRun';

const text = guideText.free;
const dim = { color: 'var(--color-ink-dim)' };

function Way({ name, m, minutes, color, first, busy, onTake }: { name: string; m: number; minutes: number; color: string; first: boolean; busy: boolean; onTake: () => void }) {
  const km = formatNumberNL(m / 1000, 1);
  return (
    <button type="button" aria-label={text.way(name, km, minutes)} aria-busy={busy} onClick={onTake} className={`flex min-h-[72px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left active:opacity-80 ${busy ? 'opacity-60' : ''}`} style={{ background: first ? 'var(--color-raised)' : 'var(--color-card)', borderColor: first ? 'var(--color-control-border)' : 'var(--color-card-border)' }}>
      <span className="h-2 w-7 shrink-0 rounded-full" style={{ background: color }} />
      <span className="min-w-0 flex-1 text-[17px] font-semibold leading-6">{name}</span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block text-2xl font-semibold leading-7 tracking-tight">{km}<span className="ml-[3px] text-sm font-medium tracking-normal" style={dim}>km</span></span>
        <span className="block text-sm leading-5" style={dim}>{minutes} {text.min}</span>
      </span>
    </button>
  );
}

export function HomeSheet({ free, state }: { free: ReturnType<typeof useFreeRun>; state: GuidedState }) {
  const { ways, lengths, busy, failed } = free;
  if (!ways || !lengths) return null;
  const row = (which: HomeWay, name: string, m: number, first: boolean) => (
    <Way name={name} m={m} minutes={minutesHome(m, state.alongM ?? 0, state.goneSec)} color={first ? 'var(--color-nav-line)' : 'var(--color-nav-way)'} first={first} busy={busy === which} onTake={() => void free.go(which)} />
  );
  return (
    <div className="pointer-events-auto flex flex-col gap-2 rounded-t-3xl border-t px-4 pt-5" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', paddingBottom: 'max(var(--edge-bottom), 16px)' }}>
      <h2 className="mb-1 text-xl font-bold leading-7">{text.title}</h2>
      {lengths.short !== undefined ? row('short', text.short, lengths.short, true) : (
        // As high as the row that comes here, so that nothing moves under your finger.
        <p role="status" className="flex min-h-[72px] items-center rounded-2xl border border-dashed px-4 text-[15px] leading-snug" style={{ borderColor: 'var(--color-card-border)', ...dim }}>{ways.searching ? text.searching : text.noShort}</p>
      )}
      {row('came', text.came, lengths.came, lengths.short === undefined)}
      {failed && <p role="alert" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{text.failed}</p>}
      <span className="mt-1 grid"><RunButton onClick={free.close}>{text.onward}</RunButton></span>
    </div>
  );
}
