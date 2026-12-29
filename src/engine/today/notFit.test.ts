import { describe, expect, it } from 'vitest';
import { bestMove, movePreview, type PlannedName } from './notFit';
import type { MoveSuggestion } from '../week/moveSuggestions';

const change = (sessionId: string, fromDate: string, toDate: string) => ({ sessionId, templateId: `tpl_${sessionId}`, templateName: `naam ${sessionId}`, fromDate, toDate });
const suggestion = (date: string, changes: ReturnType<typeof change>[], extra: Partial<MoveSuggestion> = {}): MoveSuggestion => ({ date, free: true, note: 'Vrije dag', proposal: { changes, reason: '', resolved: true }, ...extra });

const planned: PlannedName[] = [
  { id: 'a', date: '2026-03-03', name: 'Upper A' },
  { id: 'b', date: '2026-03-05', name: 'Rustige duurloop' },
];

describe('bestMove', () => {
  it('takes the nearest day that asks nothing more', () => {
    const twice = suggestion('2026-03-04', [change('a', '2026-03-03', '2026-03-04')], { twice: 'Twee keer Upper A in die week?' });
    const free = suggestion('2026-03-06', [change('a', '2026-03-03', '2026-03-06')]);
    expect(bestMove([twice, free])).toBe(free);
    expect(bestMove([free, twice])).toBe(free);
  });

  it('gives nothing when every day asks a question or nothing would move', () => {
    const ask = suggestion('2026-03-04', [change('a', '2026-03-03', '2026-03-04')]);
    ask.proposal.confirm = { yes: 'Toch', no: 'Liever niet' };
    expect(bestMove([ask, suggestion('2026-03-05', [])])).toBeUndefined();
    expect(bestMove([])).toBeUndefined();
  });
});

describe('movePreview', () => {
  it('shows the day it leaves and the day it lands, and leaves other days out', () => {
    expect(movePreview(suggestion('2026-03-04', [change('a', '2026-03-03', '2026-03-04')]), planned)).toEqual([
      { date: '2026-03-03', now: ['Upper A'], later: [] },
      { date: '2026-03-04', now: [], later: ['Upper A'] },
    ]);
  });

  it('keeps what already stands on the day it lands on', () => {
    expect(movePreview(suggestion('2026-03-05', [change('a', '2026-03-03', '2026-03-05')]), planned)[1]).toEqual({ date: '2026-03-05', now: ['Rustige duurloop'], later: ['Rustige duurloop', 'Upper A'] });
  });

  it('shows a second training that has to move too', () => {
    const days = movePreview(suggestion('2026-03-05', [change('a', '2026-03-03', '2026-03-05'), change('b', '2026-03-05', '2026-03-06')]), planned);
    expect(days.map((d) => d.date)).toEqual(['2026-03-03', '2026-03-05', '2026-03-06']);
    expect(days[1]).toEqual({ date: '2026-03-05', now: ['Rustige duurloop'], later: ['Upper A'] });
    expect(days[2]).toEqual({ date: '2026-03-06', now: [], later: ['Rustige duurloop'] });
  });

  it('says every training it takes off a day somewhere again', () => {
    const days = movePreview(suggestion('2026-03-05', [change('a', '2026-03-03', '2026-03-05'), change('b', '2026-03-05', '2026-03-06')]), planned);
    expect(days.flatMap((d) => d.later).sort()).toEqual(days.flatMap((d) => d.now).sort());
  });

  it('uses the name of the change for a training that is not in the list', () => {
    expect(movePreview(suggestion('2026-03-04', [change('x', '2026-03-03', '2026-03-04')]), [])[1].later).toEqual(['naam x']);
  });
});
