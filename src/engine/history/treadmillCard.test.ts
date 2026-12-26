import { describe, it, expect } from 'vitest';
import { treadmillCard } from './treadmillCard';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const date = (week: number) => addDays(addDays(program.startDate, (week - 1) * 7), 5);
const plan = (id: string, week = 1) => buildWorkoutPlan(tpl(id), date(week), program);

describe('treadmillCard', () => {
  it('hill intervals on the treadmill: incline, pace, duration and rest per interval', () => {
    const card = treadmillCard(plan('tpl_hill_intervals'), 'incline_treadmill_intervals', 'Heuvelintervallen')!;
    expect(card.title).toBe('Heuvelintervallen, op de loopband');
    expect(card.lines).toContain('Herhaal 5×');
    expect(card.lines).toContain('   Hard · 1:00 · helling 4 tot 5% · tempo hard, alleen losse woorden');
    expect(card.lines).toContain('   Rust · 2:00 · helling 0 tot 1% · tempo wandelen of heel rustig joggen');
    expect(card.text.split('\n')[0]).toBe(card.title);
  });

  it('the number of repeats follows the week', () => {
    expect(treadmillCard(plan('tpl_hill_intervals', 3), 'incline_treadmill_intervals', 'x')!.lines).toContain('Herhaal 8×');
  });

  it('other intervals on the flat treadmill: no incline in the lines', () => {
    const card = treadmillCard(plan('tpl_intervals'), 'run_treadmill', 'Intervallen')!;
    expect(card.lines.some((l) => l.includes('helling'))).toBe(false);
    expect(card.lines.some((l) => l.includes('4:00'))).toBe(true);
  });

  it('no card outside the treadmill, without a plan or without repeats', () => {
    expect(treadmillCard(plan('tpl_hill_intervals'), 'hill_run', 'x')).toBeUndefined();
    expect(treadmillCard(plan('tpl_hill_intervals'), undefined, 'x')).toBeUndefined();
    expect(treadmillCard(undefined, 'run_treadmill', 'x')).toBeUndefined();
    expect(treadmillCard(plan('tpl_easy_run'), 'run_treadmill', 'x')).toBeUndefined();
  });

  it('no dashes in the text', () => {
    const t = treadmillCard(plan('tpl_hill_intervals'), 'incline_treadmill_intervals', 'Heuvelintervallen')!.text;
    expect(t).not.toMatch(/[–—]/);
  });
});
