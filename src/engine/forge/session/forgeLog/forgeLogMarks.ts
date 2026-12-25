import type { ForgeEvent, ForgeEventKind } from '../../../../models/forgeLog';
import type { SetMarkKind, SetMark, SetLine, ExerciseLines } from './forgeLogShape';

const MARK_OF: Record<ForgeEventKind, SetMarkKind> = {
  eigen: 'eigen',
  doorgevoerd: 'doorgevoerd',
  meegerekend: 'forge',
  bijgestuurd: 'forge',
  onder: 'let-op',
  'past-niet': 'let-op',
  spotter: 'spotter',
  toegevoegd: 'toegevoegd',
  weggehaald: 'weggehaald',
};
const MARK_ORDER: SetMarkKind[] = ['eigen', 'doorgevoerd', 'forge', 'let-op', 'spotter', 'toegevoegd', 'weggehaald'];

/** Without doubles, in a fixed order. A set that was removed and came back only gets `toegevoegd`. */
export function marksFor(events: ForgeEvent[], readded: boolean): SetMark[] {
  const found = new Map<SetMarkKind, SetMark>();
  for (const e of events) {
    const kind = MARK_OF[e.kind];
    if (!kind || (readded && kind === 'weggehaald')) continue;
    const had = found.get(kind);
    if (!had) found.set(kind, kind === 'doorgevoerd' && e.via ? { kind, via: e.via } : { kind });
    else if (kind === 'doorgevoerd' && !had.via && e.via) had.via = e.via;
  }
  if (readded && !found.has('toegevoegd')) found.set('toegevoegd', { kind: 'toegevoegd' });
  return MARK_ORDER.flatMap((k) => (found.has(k) ? [found.get(k)!] : []));
}

// What is on a line, from left to right. `zwaarste` and `niet-gedaan` come from the line itself, not from the events.
type LineMarkId = 'zwaarste' | 'let-op' | 'forge' | 'eigen' | 'doorgevoerd' | 'toegevoegd' | 'weggehaald' | 'spotter' | 'niet-gedaan';
export interface LineMark {
  id: LineMarkId;
  via?: string;
}
export type LegendId = LineMarkId | 'rir';
export const LEGEND_ORDER: LegendId[] = ['zwaarste', 'let-op', 'forge', 'eigen', 'doorgevoerd', 'toegevoegd', 'weggehaald', 'spotter', 'niet-gedaan', 'rir'];

export function lineMarks(l: Pick<SetLine, 'marks' | 'heaviest' | 'removed' | 'done'>): LineMark[] {
  const out: LineMark[] = [];
  if (l.heaviest) out.push({ id: 'zwaarste' });
  for (const id of ['let-op', 'forge', 'eigen', 'doorgevoerd', 'toegevoegd', 'weggehaald', 'spotter'] as const) {
    const m = l.marks.find((x) => x.kind === id);
    if (m) out.push(m.via ? { id, via: m.via } : { id });
  }
  if (!l.removed && l.done === false) out.push({ id: 'niet-gedaan' });
  return out;
}

/** The marks that occur here, for the legend; `rir` when a line shows a RIR circle. */
export function legendIds(groups: ExerciseLines[]): LegendId[] {
  const seen = new Set<LegendId>();
  for (const g of groups) {
    for (const l of g.lines) {
      for (const m of lineMarks(l)) seen.add(m.id);
      if (!l.removed && l.rir !== undefined) seen.add('rir');
    }
  }
  return LEGEND_ORDER.filter((id) => seen.has(id));
}
