import { describe, expect, it } from 'vitest';
import { importDiffLine, skippedLines } from './importPreview';

describe('importDiffLine', () => {
  it('says in the future tense what will happen', () => {
    expect(importDiffLine({ toAdd: 3, toReplace: 2, toSkipDuplicate: 1 })).toBe('3 komen erbij · 2 worden bijgewerkt · 1 staat er al');
  });
  it('uses the singular for one', () => {
    expect(importDiffLine({ toAdd: 1, toReplace: 1, toSkipDuplicate: 4 })).toBe('1 komt erbij · 1 wordt bijgewerkt · 4 staan er al');
  });
  it('says nothing changes', () => {
    expect(importDiffLine({ toAdd: 0, toReplace: 0, toSkipDuplicate: 0 })).toBe('Geen wijzigingen');
  });
});

describe('skippedLines', () => {
  it('names damaged watch series apart, because the training itself comes back', () => {
    expect(skippedLines(0)).toEqual([]);
    expect(skippedLines(2)).toEqual(['2 onderdelen zijn onvolledig of beschadigd en worden overgeslagen.']);
    expect(skippedLines(1, 1)).toEqual(['Bij 1 training is de meetreeks beschadigd. Alleen die reeks ontbreekt straks.']);
    expect(skippedLines(3, 2)).toEqual(['1 onderdeel is onvolledig of beschadigd en wordt overgeslagen.', 'Bij 2 trainingen is de meetreeks beschadigd. Alleen die reeks ontbreekt straks.']);
  });
});
