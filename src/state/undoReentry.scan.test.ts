import { describe, expect, it } from 'vitest';
import goalActions from './goalActions.ts?raw';
import weekAdjustments from '../components/week/WeekAdjustments.tsx?raw';

// After undoing an easier restart, Week and Vandaag showed the old duration until reload and the notice vanished
// with the sheet. undoReentry refreshes like Akkoord and puts the outcome in the notice bar.
const src = goalActions;
const body = src.slice(src.indexOf('const undoReentry'), src.indexOf('return { clearMilestoneManually'));

describe('Ongedaan maken of the gentler return', () => {
  it('refreshes the planning and the registers, and leaves a notice', () => {
    expect(body).toContain('bumpPlanRevision()');
    expect(body).toContain('await refresh()');
    expect(body).toContain('setRecentChange(');
    expect(body).toContain('title: REENTRY_UNDONE_TITLE');
    // Undoing is itself in the log; the notice carries that row's id.
    expect(body).toContain('await undoReentryNow(from)');
    expect(body).toContain('id: record.id');
    // Already gone (double tap): no notice with a loose id.
    expect(body).toContain('if (!record) return;');
    expect(body.indexOf('if (!record) return;')).toBeLessThan(body.indexOf('setRecentChange('));
    expect(body).not.toContain("makeId('reentry-undo')");
  });
  it('the sheet uses that action, not a loose setting', () => {
    const sheet = weekAdjustments;
    expect(sheet).toContain('undoReentry(from)');
    expect(sheet).not.toContain('updateSettings');
  });
});
