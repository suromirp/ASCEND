import { describe, it, expect } from 'vitest';
import { dutchBlockFocus, dutchBlockName, renameGeneratedTemplate } from './krachtblokNames';
import type { SessionTemplate } from '../models/training';

const tpl = (over: Partial<SessionTemplate>): SessionTemplate => ({ id: 'tpl_kb_x_1_1', name: 'Upper A', type: 'strength', durationVariants: { full: 60 }, ...over });

describe('Nederlandse bloknamen van een Krachtblok', () => {
  it('zet de oude Engelse namen om en laat al Nederlandse staan', () => {
    expect(dutchBlockName('Upper A')).toBe('Bovenlichaam A');
    expect(dutchBlockName('Lower B')).toBe('Benen B');
    expect(dutchBlockName('Full body C')).toBe('Hele lichaam C');
    expect(dutchBlockName('Zonder benen A')).toBe('Zonder benen A');
    expect(dutchBlockName('Bovenlichaam A')).toBe('Bovenlichaam A');
    expect(dutchBlockName('Mijn eigen naam')).toBe('Mijn eigen naam');
    expect(dutchBlockName('Upper A plus')).toBe('Upper A plus');
  });

  it('zet de oude dagomschrijving om', () => {
    expect(dutchBlockFocus('Full body, zware benen')).toBe('Hele lichaam, zware benen');
    expect(dutchBlockFocus('Full body, lichte benen')).toBe('Hele lichaam, lichte benen');
    expect(dutchBlockFocus('Full body zonder zware benen')).toBe('Hele lichaam zonder zware benen');
    expect(dutchBlockFocus('Upper')).toBe('Bovenlichaam');
    expect(dutchBlockFocus('Lower')).toBe('Benen');
    expect(dutchBlockFocus('Lower licht')).toBe('Benen licht');
    expect(dutchBlockFocus('Iets anders')).toBe('Iets anders');
    expect(dutchBlockFocus(undefined)).toBeUndefined();
  });

  it('wijzigt alleen een gemaakte training (tpl_kb_) en alleen naam en omschrijving', () => {
    const old = tpl({ focus: 'Lower licht', name: 'Lower A' });
    const next = renameGeneratedTemplate(old);
    expect(next).toEqual({ ...old, name: 'Benen A', focus: 'Benen licht' });
    expect(next?.id).toBe(old.id);
    expect(renameGeneratedTemplate(tpl({ id: 'tpl_lower_a', name: 'Lower A' }))).toBeUndefined();
    expect(renameGeneratedTemplate(tpl({ name: 'Bovenlichaam A' }))).toBeUndefined();
  });
});
