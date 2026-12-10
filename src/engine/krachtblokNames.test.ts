import { describe, it, expect } from 'vitest';
import { gymBlockFocus, gymBlockName, restoreGeneratedTemplate } from './krachtblokNames';
import type { SessionTemplate } from '../models/training';

const tpl = (over: Partial<SessionTemplate>): SessionTemplate => ({ id: 'tpl_kb_x_1_1', name: 'Bovenlichaam A', type: 'strength', durationVariants: { full: 60 }, ...over });

describe('gymtermen in de bloknamen van een Krachtblok (I-373)', () => {
  it('zet de namen van I-352 terug en laat gymtermen en eigen namen staan', () => {
    expect(gymBlockName('Bovenlichaam A')).toBe('Upper A');
    expect(gymBlockName('Benen B')).toBe('Lower B');
    expect(gymBlockName('Hele lichaam C')).toBe('Full body C');
    expect(gymBlockName('Zonder benen A')).toBe('Zonder benen A');
    expect(gymBlockName('Upper A')).toBe('Upper A');
    expect(gymBlockName('Mijn eigen naam')).toBe('Mijn eigen naam');
    expect(gymBlockName('Benen A zwaar')).toBe('Benen A zwaar');
  });

  it('zet de dagomschrijving van I-352 terug', () => {
    expect(gymBlockFocus('Hele lichaam, zware benen')).toBe('Full body, zware benen');
    expect(gymBlockFocus('Hele lichaam, lichte benen')).toBe('Full body, lichte benen');
    expect(gymBlockFocus('Hele lichaam zonder zware benen')).toBe('Full body zonder zware benen');
    expect(gymBlockFocus('Bovenlichaam')).toBe('Upper');
    expect(gymBlockFocus('Benen')).toBe('Lower');
    expect(gymBlockFocus('Benen licht')).toBe('Lower licht');
    expect(gymBlockFocus('Upper')).toBe('Upper');
    expect(gymBlockFocus('Iets anders')).toBe('Iets anders');
    expect(gymBlockFocus(undefined)).toBeUndefined();
  });

  it('wijzigt alleen een gemaakte training (tpl_kb_) en alleen naam en omschrijving', () => {
    const dutch = tpl({ focus: 'Benen licht', name: 'Benen A' });
    const next = restoreGeneratedTemplate(dutch);
    expect(next).toEqual({ ...dutch, name: 'Lower A', focus: 'Lower licht' });
    expect(next?.id).toBe(dutch.id);
    expect(restoreGeneratedTemplate(tpl({ id: 'tpl_upper_a', name: 'Bovenlichaam A' }))).toBeUndefined();
    expect(restoreGeneratedTemplate(tpl({ name: 'Upper A', focus: 'Upper' }))).toBeUndefined();
    expect(restoreGeneratedTemplate(tpl({ name: 'Mijn maandag' }))).toBeUndefined();
  });
});
