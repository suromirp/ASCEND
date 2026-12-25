import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { buildWorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { layoutWaves } from '../../../engine/planning/programLayout';
import { setStartBuild } from '../../../engine/planning/substitutions';
import type { Program } from '../../../models/program';
import { addDays } from '../../../utils/dates';
import { IntervalProfile } from './DurationParts';

const START = '2026-10-26';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutWaves(START, START, 12, START, 4, { length: 4, light: true }) };
const { templates } = buildDefaultProgramData();
const bar = (id: string, week: number) =>
  renderToStaticMarkup(createElement(IntervalProfile, { plan: buildWorkoutPlan(templates.find((t) => t.id === id)!, addDays(START, (week - 1) * 7 + 2), program)! }));

afterEach(() => setStartBuild('gewoon'));

describe('the bar of walking and jogging in turn', () => {
  it('names walk and jog in their own colour and no zone, because there is no heart rate target', () => {
    setStartBuild('ladder');
    const html = bar('tpl_walk_jog', 1);
    expect(html).toContain('Wandelen');
    expect(html).toContain('Rustig joggen');
    expect(html).toContain('var(--color-effort-walk)');
    expect(html).not.toContain('Z1');
    expect(html).not.toContain('var(--color-track)');
  });

  it('shows the count, also when the turns fit exactly', () => {
    setStartBuild('ladder');
    expect(bar('tpl_walk_jog', 1)).toContain('6×');
    expect(bar('tpl_walk_jog_long', 1)).toContain('10×');
  });

  it('other trainings keep their zones and the names under the blocks', () => {
    const html = bar('tpl_intervals', 1);
    expect(html).toContain('Z4-5');
    expect(html).not.toContain('--color-effort-walk');
  });
});
