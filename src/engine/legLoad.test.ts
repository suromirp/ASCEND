import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { legHeavyEnduranceDays, otherOfTemplate } from './legLoad';

// K1 (Forge slim ontwerp, paragraaf 5): de beenzware duurdagen in de engine. Nagemaakte data uit het standaardprogramma.

const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
// Week van maandag 2026-11-30 tot en met zondag 2026-12-06.
const TODAY = '2026-12-02';
const plan = (id: string, templateId: string, scheduledDate: string, status: PlannedSession['status'] = 'planned') => ({ id, templateId, scheduledDate, status });
const log = (id: string, templateId: string, date: string, plannedSessionId?: string): SessionLog => ({
  id, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T08:00:00Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  ...(plannedSessionId ? { plannedSessionId } : {}),
});
const count = (planned: ReturnType<typeof plan>[], logs: SessionLog[] = []) => legHeavyEnduranceDays({ date: TODAY, today: TODAY, planned, logs, templates });

describe('otherOfTemplate', () => {
  it('heuvels en een bergtocht zijn beenzwaar, een rustige loop en een wandeling niet, kracht is geen andere sport', () => {
    expect(otherOfTemplate(tpl('tpl_hill_intervals'), false)).toMatchObject({ kind: 'loop', legLoad: 1 });
    expect(otherOfTemplate(tpl('tpl_mountain_hike'), false)).toMatchObject({ kind: 'tocht', legLoad: 1 });
    expect(otherOfTemplate(tpl('tpl_easy_run'), false)).toMatchObject({ kind: 'loop', legLoad: 0 });
    expect(otherOfTemplate(tpl('tpl_walk'), false)).toMatchObject({ kind: 'wandeling', legLoad: 0 });
    expect(otherOfTemplate(tpl('tpl_upper_a'), false)).toBeUndefined();
  });
});

describe('legHeavyEnduranceDays', () => {
  it('telt geplande beenzware dagen vanaf vandaag in deze week', () => {
    expect(count([plan('a', 'tpl_hill_intervals', '2026-12-03'), plan('b', 'tpl_mountain_hike', '2026-12-05'), plan('c', 'tpl_easy_run', '2026-12-04')])).toBe(2);
  });
  it('een andere week, overgeslagen, optioneel of een gemiste dag in het verleden telt niet', () => {
    expect(count([
      plan('a', 'tpl_hill_intervals', '2026-12-07'),
      plan('b', 'tpl_hill_intervals', '2026-12-03', 'skipped'),
      plan('c', 'tpl_hill_intervals', '2026-12-04', 'optional'),
      plan('d', 'tpl_hill_intervals', '2026-12-01'),
    ])).toBe(0);
  });
  it('gelogd telt, ook in het verleden; een gelogde geplande sessie telt één keer', () => {
    const logs = [log('l1', 'tpl_hills_descent', '2026-11-30'), log('l2', 'tpl_hill_intervals', '2026-12-03', 'a')];
    expect(count([plan('a', 'tpl_hill_intervals', '2026-12-03')], logs)).toBe(2);
  });
  it('twee beenzware trainingen op één dag zijn één dag', () => {
    expect(count([plan('a', 'tpl_hill_intervals', '2026-12-03'), plan('b', 'tpl_mountain_hike', '2026-12-03')])).toBe(1);
  });
});
