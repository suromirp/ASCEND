// The day view, Week and the week strip have to say the same about one day. The tests read the strip as it renders
// (its aria-labels), the words of a row in Week and the order of the day view. The invariant over random states is in
// engine/week/dayPlan.test.ts.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WeekStrip } from './WeekStrip';
import { weekPlan } from '../../../engine/week/dayPlan';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { doneOnOtherDay } from '../../../engine/week/weekRow';
import { dayOrder, orderDay } from '../../../engine/week/dayOrder';
import { resolveEffectiveFullDuration } from '../../../engine/planning/substitutions';
import type { PlannedSession, SessionLog } from '../../../models/training';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const nameOf = (id: string) => templateById.get(id)!.name;

const MONDAY = '2026-11-16';
const WEDNESDAY = '2026-11-18';
const THURSDAY = '2026-11-19';
const row = (id: string, templateId: string, scheduledDate: string, order = 0): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order });
const logFor = (s: PlannedSession, completedDate: string): SessionLog => ({
  id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templateById.get(s.templateId)!.type, completedDate, completedAt: `${completedDate}T07:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// The aria-label of every day in the strip, in the order of the week (0 = Monday).
function stripLabels(sessions: PlannedSession[], logs: SessionLog[], today: string): string[] {
  const html = renderToStaticMarkup(createElement(WeekStrip, { plan: weekPlan({ weekStart: MONDAY, sessions, logs, templateById, today }), today, emptyKind: () => 'rest' as const }));
  return [...html.matchAll(/<li[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
}

describe('symptom B: a training of tomorrow that you did today', () => {
  const tempo = row('tempo', 'tpl_tempo_run', THURSDAY);
  const sessions = [row('upper', 'tpl_upper_a', '2026-11-17'), tempo, row('long', 'tpl_long_run', '2026-11-22')];
  const logs = [logFor(tempo, WEDNESDAY)];

  it('Week keeps it on Thursday with the word "wo 18"; the bar puts it on Wednesday', () => {
    // Week keeps the row on its planned day and names the day it was done.
    expect(doneOnOtherDay(tempo, logs[0])).toBe('wo 18');
    const labels = stripLabels(sessions, logs, WEDNESDAY);
    // The strip puts it on the day it was done and names the planned day.
    expect(labels[2]).toBe(`Woensdag (vandaag): ${nameOf('tpl_tempo_run')} van do 19, gedaan`);
    expect(labels[3]).toBe('Donderdag: rustdag');
  });

  it('symptom B: the bar names the difference with Week in one word, as Week says "wo 18"', () => {
    // The strip shows the same rows as Week, except for what the day of doing moves, and both say that difference in
    // words.
    const labels = stripLabels(sessions, logs, WEDNESDAY);
    const wednesdayNamesThursday = /\bdo\b|donderdag/i.test(labels[2]);
    const thursdayNotEmpty = labels[3] !== 'Donderdag: rustdag';
    expect(wednesdayNamesThursday || thursdayNotEmpty).toBe(true);
  });
});

describe('symptom B: two trainings on one day', () => {
  // A tempo run and "Benen A" on one day: the run comes first, and strength 6 hours later.
  const tempo = row('tempo', 'tpl_tempo_run', WEDNESDAY, 0);
  const legs = row('legs', 'tpl_lower_a', WEDNESDAY, 1);
  const sessions = [legs, tempo];

  it('Vandaag advises the tempo run first, and Benen A takes longer', () => {
    const order = orderDay(sessions, dayOrder(sessions, [], templateById)).map((s) => s.templateId);
    expect(order).toEqual(['tpl_tempo_run', 'tpl_lower_a']);
    expect(resolveEffectiveFullDuration(templateById.get('tpl_lower_a')!, WEDNESDAY, null)).toBeGreaterThan(resolveEffectiveFullDuration(templateById.get('tpl_tempo_run')!, WEDNESDAY, null));
  });

  it('symptom B: the bar names the two trainings in the same order as Vandaag', () => {
    // The strip and the day view read the same order from the day plan.
    const today = orderDay(sessions, dayOrder(sessions, [], templateById)).map((s) => nameOf(s.templateId));
    const label = stripLabels(sessions, [], WEDNESDAY)[2];
    expect(label).toBe(`Woensdag (vandaag): ${today.map((n) => `${n}, gepland`).join(' en ')}`);
  });
});
