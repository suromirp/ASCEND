import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import type { InjuryNote, InjurySeverity } from '../models/injury';
import { afterReportLine, complaintMuscles, forgeComplaintHint } from './painForge';
import { suggestionFor } from './bodyCheck';
import { BODY_SPOTS } from '../data/bodySpots';

const TODAY = '2026-12-02';
const note = (bodyPart: string, severity: InjurySeverity, extra: Partial<InjuryNote> = {}): InjuryNote => ({ id: 'n1', date: '2026-12-01', bodyPart, severity, ...extra });
const hint = (id: string, notes: InjuryNote[]) => forgeComplaintHint(exerciseById(id), notes, TODAY);

describe('hint in Forge bij een klacht op het bovenlichaam (I-258, I-265)', () => {
  it('schouder Matig (5): bankdrukken en overhead press krijgen een hint, een squat niet', () => {
    const n = [note('Schouder rechts', 'matig')];
    expect(hint('bench-press', n)?.text).toBe('Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.');
    expect(hint('overhead-press', n)?.serious).toBe(false);
    expect(hint('back-squat', n)).toBeUndefined();
  });

  it('schouder Ernstig: een andere, strengere tekst', () => {
    const h = hint('overhead-press', [note('Schouder links', 'ernstig')]);
    expect(h).toEqual({ serious: true, text: 'Pijn aan je schouder links, meer dan 5. Sla dit liever over of ruil.' });
  });

  it('Licht (rond 3), spierpijn, opgelost of later gemeld: geen hint', () => {
    expect(hint('bench-press', [note('Schouder rechts', 'licht')])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { kind: 'spierpijn' })])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { resolvedDate: '2026-12-02' })])).toBeUndefined();
    expect(hint('bench-press', [note('Schouder rechts', 'matig', { date: '2026-12-03' })])).toBeUndefined();
  });

  it('elleboog, pols, nek, bovenrug, borst en onderrug: elk hun eigen oefeningen', () => {
    expect(hint('bench-press', [note('Elleboog rechts', 'matig')])).toBeDefined();
    expect(hint('back-squat', [note('Elleboog rechts', 'matig')])).toBeUndefined();
    expect(hint('deadlift', [note('Onderrug', 'matig')])).toBeDefined();
    expect(hint('bench-press', [note('Onderrug', 'matig')])).toBeUndefined();
    expect(hint('bench-press', [note('Borst', 'ernstig')])?.serious).toBe(true);
    expect(complaintMuscles('Nek')).toEqual(['traps']);
    expect(complaintMuscles('Pols links')).toEqual(['forearms']);
    expect(complaintMuscles('Bovenrug')).toContain('upper_back');
  });

  it('been en voet geven hier geen hint (die lopen via de beenindex en PAIN-SPOT)', () => {
    expect(hint('back-squat', [note('Knie links', 'ernstig')])).toBeUndefined();
    expect(complaintMuscles('Voet rechts')).toEqual([]);
  });

  it('de ergste klacht wint', () => {
    const h = hint('bench-press', [note('Schouder rechts', 'matig', { id: 'a' }), note('Borst', 'ernstig', { id: 'b' })]);
    expect(h?.serious).toBe(true);
  });
});

describe('de zin na het melden', () => {
  it('zegt alleen "verandert niet" als dat klopt', () => {
    expect(afterReportLine('spierpijn', undefined, 'Schouder rechts')).toBe('Je planning verandert niet.');
    expect(afterReportLine('pijn', 'licht', 'Schouder rechts')).toBe('Je planning verandert niet.');
  });
  it.each(['matig', 'ernstig'] as const)('schouder %s: noemt de hint in Forge, geen Akkoord-belofte', (severity) => {
    const line = afterReportLine('pijn', severity, 'Schouder rechts');
    expect(line).toContain('Forge');
    expect(line).toBe('Forge zet een hint bij oefeningen voor deze plek.');
    expect(line).not.toContain('verandert niet.');
  });
  it('been: een voorstel op Vandaag, pas na Akkoord', () => {
    expect(afterReportLine('pijn', 'matig', 'Knie links')).toContain('voorstel');
  });
});

describe('Bekijk wat helpt bij een schouder', () => {
  it('gaat over training, niet over een rugzak', () => {
    const spot = BODY_SPOTS.find((s) => s.care === 'schouder');
    expect(spot).toBeDefined();
    expect(suggestionFor(spot!, 'pijn').help).not.toMatch(/rugzak/i);
  });
});
