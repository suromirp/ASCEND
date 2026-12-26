import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { IndoorProgramme } from './IndoorProgramme';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {} }) }));

const step = { kind: 'run', label: 'Hardlopen', seconds: 2400, intensity: 2 } as const;
const plan = (timeline: number) => ({ items: [{ step }], timeline: Array.from({ length: timeline }, () => step) }) as unknown as WorkoutPlan;
const html = (n: number) => renderToStaticMarkup(createElement(IndoorProgramme, { place: 'run_treadmill', facts: [{ value: '40 min', label: 'totaal' }], plan: plan(n), treadmill: undefined }));

describe('what you do indoors', () => {
  it('leaves the bar out for one block and says the effort in words', () => {
    expect(html(1)).not.toContain('Verloop van de training');
    expect(html(2)).toContain('Verloop van de training');
    expect(html(1)).toContain('Rustig, je kunt blijven praten');
    expect(html(1)).not.toContain('RPE');
  });
});
