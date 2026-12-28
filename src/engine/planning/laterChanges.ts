// The changes of a proposal past the days it lists one by one, per training. What becomes another training, what goes and
// what comes is named with its days, because you agree to it. Only another day far ahead is a number. Pure.

import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { formatShortDayNL } from '../../utils/dates';
import type { PreviewMove } from './proposalPreview';

// More days than this become a number with the first and the last.
const DAYS_NAMED = 3;

type LaterAction = 'change' | 'remove' | 'add' | 'length';

export interface LaterChange {
  name: string;
  /** What happens to it, in date order. The action is the one of all lines, or 'change'. */
  action: LaterAction;
  lines: string[];
}

interface Group { action: LaterAction; what: string; days: { at: string; from?: string }[] }

// A date never breaks over two lines.
const dayText = (iso: string) => formatShortDayNL(iso).replaceAll(' ', '\u00a0');

/**
 * `restName`: what a rest day is called, which depends on a setting. `lengthsTold`: the proposal names other lengths in a
 * list of its own (lengthChanges.ts), so they are left out here.
 */
export function laterChanges(moves: readonly PreviewMove[], restName: string, lengthsTold = false): { named: LaterChange[]; counts: string } {
  return inDutch(() => {
    // Read inside, because the catalogue follows the language at the moment you read it.
    const text = weekText.later;
    const byName = new Map<string, Map<string, Group>>();
    let [moved, marked] = [0, 0];
    const put = (m: PreviewMove, action: LaterAction, what: string) => {
      const name = m.rest ? restName : m.name;
      const groups = byName.get(name) ?? new Map<string, Group>();
      const group = groups.get(what) ?? { action, what, days: [] };
      group.days.push({ at: m.to ?? m.from ?? '', ...(m.from && m.to && m.from !== m.to ? { from: m.from } : {}) });
      groups.set(what, group);
      byName.set(name, groups);
    };
    for (const m of moves) {
      const becomes = m.newRest ? restName : m.newName;
      if (becomes !== undefined) put(m, 'change', text.becomes(becomes));
      else if (m.action === 'remove') put(m, 'remove', text.goes);
      else if (m.action === 'add') put(m, 'add', text.comes);
      else if (m.action === 'mark') marked++;
      else {
        const length = m.minutes !== undefined ? text.length(m.minutes) : m.usualLength ? text.usualLength : undefined;
        if (length !== undefined && !lengthsTold) put(m, 'length', length);
        // Your rest day has its own line in the first weeks, and is no training.
        else if (m.action === 'move' && !m.rest) moved++;
      }
    }
    const first = (g: Group) => g.days[0].at;
    const named = [...byName].map(([name, map]) => {
      const groups = [...map.values()];
      for (const g of groups) g.days.sort((a, b) => a.at.localeCompare(b.at));
      groups.sort((a, b) => first(a).localeCompare(first(b)));
      const lines = groups.map(({ what, days }) => {
        if (days.length <= DAYS_NAMED) return `${days.map((d) => (d.from ? text.fromTo(dayText(d.from), dayText(d.at)) : dayText(d.at))).join(', ')} · ${what}`;
        moved += days.filter((d) => d.from).length;
        return `${text.span(days.length, dayText(days[0].at), dayText(days[days.length - 1].at))} · ${what}`;
      });
      return { at: first(groups[0]), change: { name, action: groups.every((g) => g.action === groups[0].action) ? groups[0].action : 'change' as const, lines } };
    }).sort((a, b) => a.at.localeCompare(b.at)).map((g) => g.change);
    return { named, counts: [...(moved ? [text.moved(moved)] : []), ...(marked ? [text.marked(marked)] : [])].join(' ') };
  });
}
