import { describe, expect, it } from 'vitest';
import { weekdayPattern } from './weekdayPattern';
import type { PlannedSession } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';

// Eight weeks with a training on Tuesday and on Thursday.
// A Saturday.
const today = '2026-10-31';
const firstMonday = addDays(mondayOfWeek(today), -7 * 7);
function plan(): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (let w = 0; w < 8; w++) {
    for (const [offset, name] of [[1, 'di'], [3, 'do']] as const) {
      const date = addDays(firstMonday, w * 7 + offset);
      out.push({ id: `${name}${w}`, templateId: 'tpl_run', scheduledDate: date, weekStartDate: addDays(firstMonday, w * 7), status: 'planned' } as PlannedSession);
    }
  }
  return out;
}
const logsFor = (ids: string[]) => ids.map((id) => ({ plannedSessionId: id }));
const allDone = (except: string[] = []) => logsFor(plan().map((s) => s.id).filter((id) => !except.includes(id)));

describe('patterns per weekday', () => {
  it('says nothing when everything just goes ahead', () => {
    expect(weekdayPattern({ today, planned: plan(), logs: allDone() })).toBeUndefined();
  });

  it('sees a weekday on which the session clearly drops more often', () => {
    const p = weekdayPattern({ today, planned: plan(), logs: allDone(['do0', 'do2', 'do3', 'do5', 'do6']) });
    expect(p?.weekday).toBe(4);
    expect(p?.missed).toBe(5);
    expect(p?.text).toBe('Op donderdag viel je training de laatste acht weken vijf van de acht keer weg. Misschien past een andere dag beter in je week.');
  });

  it('three times is too few, and when both days drop equally often it is no pattern', () => {
    expect(weekdayPattern({ today, planned: plan(), logs: allDone(['do0', 'do2', 'do3']) })).toBeUndefined();
    expect(weekdayPattern({ today, planned: plan(), logs: allDone(['do0', 'do2', 'do3', 'do5', 'di0', 'di2', 'di3', 'di5']) })).toBeUndefined();
  });

  it('free days do not count, and a session you moved counts on the old day', () => {
    const missing = ['do0', 'do2', 'do3', 'do5'];
    const excludedDays = new Set(missing.map((id) => plan().find((s) => s.id === id)!.scheduledDate));
    expect(weekdayPattern({ today, planned: plan(), logs: allDone(missing), excludedDays })).toBeUndefined();
    const moved = plan().map((s) => (missing.includes(s.id) ? { ...s, status: 'moved' as const, movedFromDate: s.scheduledDate, scheduledDate: addDays(s.scheduledDate, 1) } : s));
    expect(weekdayPattern({ today, planned: moved, logs: allDone() })?.weekday).toBe(4);
  });

  it('a merged guest did not drop and does not count', () => {
    const missing = ['do0', 'do2', 'do3', 'do5'];
    expect(weekdayPattern({ today, planned: plan(), logs: allDone(missing) })?.weekday).toBe(4);
    expect(weekdayPattern({ today, planned: plan(), logs: allDone(missing), merged: new Set(missing) })).toBeUndefined();
  });
});
