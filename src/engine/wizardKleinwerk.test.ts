// I-370: de kleine punten van de bundel. Eén test per punt dat zich laat toetsen zonder scherm.
import { describe, expect, it } from 'vitest';
import modalitiesRaw from '../data/modalities.ts?raw';
import blockWriteRaw from '../storage/strengthBlockWrite.ts?raw';
import replanRaw from '../state/strengthAndReplan.ts?raw';
import coachRaw from '../components/CoachCard.tsx?raw';
import adviceRaw from '../components/FirstAdviceHost.tsx?raw';
import focusRaw from '../components/krachtblok/FocusStep.tsx?raw';
import goalCardRaw from '../components/ascend/GoalCard.tsx?raw';
import { draftPreview, draftTemplates } from './krachtblokDraft';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('I-370 kleinwerk', () => {
  it('modalities.ts heeft geen gedachtestreepje in de tekst', () => {
    expect(code(modalitiesRaw)).not.toMatch(/[–—]/);
  });

  it('de knop Bekijk noemt zijn onderwerp', () => {
    expect(code(coachRaw)).not.toMatch(/'Bekijk'/);
    expect(code(adviceRaw)).not.toMatch(/>Bekijk</);
  });

  it('een groep die "meer past niet" zegt toont nooit meer sets dan gevraagd (geen "11 van 10")', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          const { lines } = draftPreview({ aim: aim as never, days, layout: 'auto', minutes, weeks: 8, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } });
          for (const l of lines) if (l.short) expect(l.sets).toBeLessThanOrEqual(l.asked);
        }
      }
    }
  });

  it('een gelekt ticket schrijft niets: check() staat vóór elke schrijfactie', () => {
    // Zonder deze aanroepen schrijft een losgelaten ticket toch in StrengthProgramStrategiesRepo of SettingsRepo.
    expect((code(blockWriteRaw).match(/ticket\?\.check\(\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((code(replanRaw).match(/ticket\.check\(\)/g) ?? []).length).toBeGreaterThanOrEqual(5);
  });

  it('een aangepast blok krijgt andere namen dan de oude trainingen (nextRevision)', () => {
    const draft = { aim: 'hypertrofie' as const, days: 3, layout: 'auto' as const, minutes: 60, weeks: 8, levels: {} };
    const week = draftPreview(draft).week;
    const first = draftTemplates({ draft, week, blockId: 'strength_a', existingIds: [] });
    const second = draftTemplates({ draft, week, blockId: 'strength_a', existingIds: first.map((t) => t.id) });
    const names = [...first, ...second].map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(first[0].name).toMatch(/ A$/);
  });

  it('I-370: de uitleg van Nadruk staat boven de knoppen, de naam van een doel kapt niet stil af', () => {
    const body = code(focusRaw);
    expect(body.indexOf('{NADRUK_EXPLAIN}')).toBeGreaterThan(-1);
    expect(body.indexOf('{NADRUK_EXPLAIN}')).toBeLessThan(body.indexOf('quiet-form'));
    expect(code(goalCardRaw)).not.toMatch(/block truncate text-base/);
  });
});
