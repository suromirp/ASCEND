import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../data/exercises';
import type { InjuryNote, InjurySeverity } from '../../models/injury';
import { afterReportLine, complaintMuscles, forgeComplaintHint } from './painForge';
import { suggestionFor } from './bodyCheck';
import { BODY_SPOTS } from '../../data/bodySpots';

const TODAY = '2026-12-02';
const note = (bodyPart: string, severity: InjurySeverity, extra: Partial<InjuryNote> = {}): InjuryNote => ({ id: 'n1', date: '2026-12-01', bodyPart, severity, ...extra });
const hint = (id: string, notes: InjuryNote[]) => forgeComplaintHint(exerciseById(id), notes, TODAY);

describe('hint in Forge for a complaint on the upper body', () => {
  it('shoulder Matig (5): bench press and overhead press get a hint, a squat does not', () => {
    const n = [note('Schouder rechts', 'matig')];
    expect(hint('bench-press', n)?.text).toBe('Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.');
    expect(hint('overhead-press', n)?.serious).toBe(false);
    expect(hint('back-squat', n)).toBeUndefined();
  });

  it('shoulder Ernstig: another, stricter text', () => {
    const h = hint('overhead-press', [note('Schouder links', 'ernstig')]);
    expect(h).toEqual({ serious: true, text: 'Pijn aan je schouder links, meer dan 5. Sla dit liever over of ruil.' });
  });

  it('Licht (around 3), muscle soreness, resolved or reported later: no hint', () => {
    expect(hint('bench-press', [note('Schouder rechts', 'licht')])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { kind: 'spierpijn' })])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { resolvedDate: '2026-12-02' })])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { date: '2026-12-03' })])).toBeUndefined();
  });

  it('elbow, wrist, neck, upper back, chest and lower back: each their own exercises', () => {
    expect(hint('bench-press', [note('Elleboog rechts', 'matig')])).toBeDefined();
    expect(hint('back-squat', [note('Elleboog rechts', 'matig')])).toBeUndefined();
    expect(hint('deadlift', [note('Onderrug', 'matig')])).toBeDefined();
    expect(hint('bench-press', [note('Onderrug', 'matig')])).toBeUndefined();
    expect(hint('bench-press', [note('Borst', 'ernstig')])?.serious).toBe(true);
    expect(complaintMuscles('Nek')).toEqual(['traps']);
    expect(complaintMuscles('Pols links')).toEqual(['forearms']);
    expect(complaintMuscles('Bovenrug')).toContain('upper_back');
  });

  it('leg and foot give no hint here (they go through the leg index and PAIN-SPOT)', () => {
    expect(hint('back-squat', [note('Knie links', 'ernstig')])).toBeUndefined();
    expect(complaintMuscles('Voet rechts')).toEqual([]);
  });

  it('the worst complaint wins', () => {
    const h = hint('bench-press', [note('Schouder rechts', 'matig', { id: 'a' }), note('Borst', 'ernstig', { id: 'b' })]);
    expect(h?.serious).toBe(true);
  });
});

describe('the sentence after reporting', () => {
  it('says "verandert niet" only when that is true', () => {
    expect(afterReportLine('spierpijn', undefined, 'Schouder rechts')).toBe('Je planning verandert niet.');
    expect(afterReportLine('pijn', 'licht', 'Schouder rechts')).toBe('Je planning verandert niet.');
  });
  it.each(['matig', 'ernstig'] as const)('shoulder %s: names the hint in Forge, no Akkoord promise', (severity) => {
    const line = afterReportLine('pijn', severity, 'Schouder rechts');
    expect(line).toContain('Forge');
    expect(line).toBe('Forge zet een hint bij oefeningen voor deze plek.');
    expect(line).not.toContain('verandert niet.');
  });
  it('leg: a proposal on Vandaag, only after Akkoord', () => {
    expect(afterReportLine('pijn', 'matig', 'Knie links')).toContain('voorstel');
  });
});

describe('Bekijk wat helpt for a shoulder', () => {
  it('is about training, not about a backpack', () => {
    const spot = BODY_SPOTS.find((s) => s.care === 'schouder');
    expect(spot).toBeDefined();
    expect(suggestionFor(spot!, 'pijn').help).not.toMatch(/rugzak/i);
  });
});
