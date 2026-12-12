import { describe, it, expect } from 'vitest';
import { treadmillCard, treadmillHint, TREADMILL_HINT } from './treadmillCard';
import { buildWorkoutPlan } from './workoutPlan';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { addDays } from '../utils/dates';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const date = (week: number) => addDays(addDays(program.startDate, (week - 1) * 7), 5);
const plan = (id: string, week = 1) => buildWorkoutPlan(tpl(id), date(week), program);

describe('treadmillCard', () => {
  it('heuvelintervallen op de band: helling, tempo, duur en rust per interval', () => {
    const card = treadmillCard(plan('tpl_hill_intervals'), 'incline_treadmill_intervals', 'Heuvelintervallen')!;
    expect(card.title).toBe('Heuvelintervallen, op de loopband');
    expect(card.lines).toContain('Herhaal 5×');
    expect(card.lines).toContain('   Hard · 1:00 · helling 4 tot 5% · tempo hard, RPE 8-9');
    expect(card.lines).toContain('   Rust · 2:00 · helling 0 tot 1% · tempo wandelen of heel rustig joggen');
    expect(card.text.split('\n')[0]).toBe(card.title);
  });

  it('het aantal herhalingen volgt de week', () => {
    expect(treadmillCard(plan('tpl_hill_intervals', 3), 'incline_treadmill_intervals', 'x')!.lines).toContain('Herhaal 8×');
  });

  it('andere intervallen op de vlakke band: geen helling in de regels', () => {
    const card = treadmillCard(plan('tpl_intervals'), 'run_treadmill', 'Intervallen')!;
    expect(card.lines.some((l) => l.includes('helling'))).toBe(false);
    expect(card.lines.some((l) => l.includes('4:00'))).toBe(true);
  });

  it('geen kaartje buiten de band, zonder plan of zonder herhalingen', () => {
    expect(treadmillCard(plan('tpl_hill_intervals'), 'hill_run', 'x')).toBeUndefined();
    expect(treadmillCard(plan('tpl_hill_intervals'), undefined, 'x')).toBeUndefined();
    expect(treadmillCard(undefined, 'run_treadmill', 'x')).toBeUndefined();
    expect(treadmillCard(plan('tpl_easy_run'), 'run_treadmill', 'x')).toBeUndefined();
  });

  it('geen gedachtestreepjes in de tekst', () => {
    const t = treadmillCard(plan('tpl_hill_intervals'), 'incline_treadmill_intervals', 'Heuvelintervallen')!.text;
    expect(t).not.toMatch(/[–—]/);
  });
});

describe('treadmillHint (I-394)', () => {
  const hill = () => plan('tpl_hill_intervals');
  it('buiten of onbepaald, met herhalingen en Anders kiezen: de regel', () => {
    expect(treadmillHint(hill(), 'run_outdoor', true, false)).toBe(TREADMILL_HINT);
    expect(treadmillHint(hill(), undefined, true, false)).toBe(TREADMILL_HINT);
  });
  it('een band is al gekozen: geen regel', () => {
    expect(treadmillHint(hill(), 'incline_treadmill_intervals', true, false)).toBeUndefined();
    expect(treadmillHint(plan('tpl_intervals'), 'run_treadmill', true, false)).toBeUndefined();
  });
  it('niet als kiezen niet kan, of je al een route kiest', () => {
    expect(treadmillHint(hill(), 'run_outdoor', false, false)).toBeUndefined();
    expect(treadmillHint(hill(), 'run_outdoor', true, true)).toBeUndefined();
  });
  it('geen herhalingen of geen plan: geen regel', () => {
    expect(treadmillHint(undefined, 'run_outdoor', true, false)).toBeUndefined();
  });
});
