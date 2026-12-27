import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PlannedSession } from '../../models/training';
import { calmDays, isHeavySession } from '../../engine/body/illness';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { hasRole } from '../../engine/planning/templateRoles';
import { facts } from '../../test/goalReplayRows';
import { replay, type Route } from '../../test/goalReplayKit';
import { addDays, todayISO } from '../../utils/dates';
import { previewProgramHorizon } from '../core/databaseHorizon';

// While somebody is ill, or just better, no change of the plan makes a training of those days heavier than it stood.
// Made-up people and dates.

const START = '2027-01-04';
const GOAL_IN = 76;
const race = (variant: string): Route => ({ kind: 'form', goals: [{ tile: 'run_race', details: { variant }, date: addDays(START, GOAL_IN) }] }) as Route;
const trek: Route = { kind: 'form', goals: [{ tile: 'trek', details: { shelter: 'hut', days: 4, distanceKm: 56, gainM: 3000, lossM: 3000 }, date: addDays(START, GOAL_IN) }] } as Route;

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
afterAll(() => { vi.useRealTimers(); });

const CASES = [
  ['10 km', race('10k'), 24], ['10 km', race('10k'), 38], ['10 km', race('10k'), 46], ['10 km', race('10k'), 68],
  ['half marathon', race('half'), 47], ['trek', trek, 61], ['trek', trek, 66],
] as const;

describe('a change of the plan while you are ill', () => {
  it.each(CASES)('%s, case %#: goal moved, goal gone or another rest day brings nothing heavier to those days', async (name, route, day) => {
    await replay({ name, level: day % 2 ? 'average' : 'trained', route, life: { ill: [{ from: day, days: 30, kind: 'above_neck' }], calm: true }, after: day + 1 - GOAL_IN });
    const now = await facts();
    const calm = calmDays(now.settings.illnessEpisodes, todayISO());
    if (!calm) throw new Error('nobody is ill');
    const templates = new Map(now.templates.map((t) => [t.id, t]));
    const heavy = (rows: readonly PlannedSession[]) => rows.filter((s) => {
      const t = templates.get(s.templateId);
      return s.status !== 'skipped' && s.scheduledDate >= calm.from && s.scheduledDate < calm.heavyFrom && !!t && isHeavySession(t) && !hasRole(t, 'race') && !now.logs.some((l) => l.plannedSessionId === s.id);
    }).map((s) => ({ id: s.id, kind: s.templateId, minutes: plannedMinutesOf(s, templates.get(s.templateId)!, now.program) }));
    const stood = new Map(heavy(now.planned).map((s) => [s.id, s]));
    const changes = [
      ...[-7, 7, 14].map((by) => ({ goals: now.goals.map((g) => ({ ...g, targetDate: addDays(g.targetDate!, by) })) })),
      { goals: now.goals.map((g) => ({ ...g, status: 'archived' as const })) },
      ...[1, 3, 6].map((restDay) => ({ settings: { restDay } })),
    ];
    for (const change of changes) {
      const { after } = await previewProgramHorizon(change as Parameters<typeof previewProgramHorizon>[0]);
      expect(heavy(after).filter((s) => { const was = stood.get(s.id); return !was || was.kind !== s.kind || s.minutes > was.minutes; }), JSON.stringify(change).slice(0, 120)).toEqual([]);
    }
  }, 60_000);
});
