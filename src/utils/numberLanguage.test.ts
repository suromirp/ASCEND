import { describe, expect, it } from 'vitest';
import { loadInDutch, loadInEnglish } from '../test/english';

const load = async () => ({ ...(await import('./number')), ...(await import('../engine/forge/session/forgeInput')) });
const both = [
  ['Dutch', loadInDutch],
  ['English', loadInEnglish],
] as const;

describe('typing a number', () => {
  it.each(both)('reads "1,5" and "1.5" as the same weight in %s', async (_name, inLanguage) => {
    const n = await inLanguage(load);
    for (const typed of ['1,5', '1.5']) expect(n.parseNumberNL(typed, 2).value).toBe(1.5);
    for (const typed of ['102,5', '102.5']) expect(n.textToNumber(typed, 2)).toBe(102.5);
  });

  it.each(both)('reads back every weight it shows in %s', async (_name, inLanguage) => {
    const n = await inLanguage(load);
    for (let kg = 0; kg <= 1500; kg += 1.25) {
      expect(n.textToNumber(n.numberToText(kg, 2), 2)).toBe(kg);
      expect(n.parseNumberNL(n.formatWhileTypingNL(n.formatNumberNL(kg, 2), 2), 2)).toEqual({ value: kg });
    }
  });

  it.each(both)('gives the same weight for the same keys in %s', async (_name, inLanguage) => {
    const n = await inLanguage(load);
    const text = (['1', '2', ',', ',', '2', '5', '9'] as const).reduce((t, key) => n.pressKey(t, key, { decimals: 2, fresh: false }), '');
    expect(n.textToNumber(text, 2)).toBe(12.25);
    expect(n.pressKey('', ',', { decimals: 2, fresh: true })).toBe(`0${n.decimalSign()}`);
  });

  it('keeps "30.000" as thirty thousand in Dutch and reads "30,000" so in English', async () => {
    expect((await loadInDutch(load)).parseNumberNL('30.000').value).toBe(30000);
    const en = await loadInEnglish(load);
    expect(en.parseNumberNL('30,000').value).toBe(30000);
    expect(en.parseNumberNL('30.000', 2).value).toBe(30);
    expect(en.formatWhileTypingNL('30000')).toBe('30,000');
  });

  it('never reads "7,5" as seventy-five in an English field for whole numbers', async () => {
    const en = await loadInEnglish(load);
    const whole = 'This field works in whole numbers.';
    for (const typed of ['7,5', '7.5']) expect(en.parseNumberNL(typed)).toEqual({ value: 8, warning: whole });
    expect(en.parseNumberNL('30,0000')).toEqual({ value: 30, warning: whole });
    expect(en.parseNumberNL('1,234,5')).toEqual({ value: 1235, warning: whole });
    expect(en.parseNumberNL('7,5,000')).toEqual({ value: undefined, warning: whole });
    expect(en.parseNumberNL('1234,567')).toEqual({ value: 1234567 });
    expect(en.parseNumberNL('7,')).toEqual({ value: 7 });
    expect(en.parseNumberNL('1,234,567')).toEqual({ value: 1234567 });
    expect((await loadInDutch(load)).parseNumberNL('7.500').value).toBe(7500);
  });

  it('keeps a comma you type in an English field for whole numbers, and still groups while you type and delete', async () => {
    const en = await loadInEnglish(load);
    const keys = (from: string, typed: string) => [...typed].reduce((text, key) => en.formatWhileTypingNL(text + key, 0, text), from);
    const back = (text: string) => en.formatWhileTypingNL(text.slice(0, -1), 0, text);
    expect(keys('', '7,5')).toBe('7,5');
    expect(back(keys('', '7,55'))).toBe('7,5');
    expect(keys('', '1234,5')).toBe('1,234,5');
    expect(keys('', '30000')).toBe('30,000');
    expect(keys('', '1,234,567')).toBe('1,234,567');
    expect(back('30,000')).toBe('3,000');
    // Two digits deleted at once from a grouped number stay a whole number; typed or pasted into an empty field stays.
    expect(en.formatWhileTypingNL('12,3', 0, '12,345')).toBe('123');
    expect(en.formatWhileTypingNL('7,5', 0, '7,500')).toBe('75');
    expect(en.formatWhileTypingNL('7,5', 0, '')).toBe('7,5');
    expect(en.parseNumberNL(',5').warning).toBe('This field works in whole numbers.');
  });

  it('never reads "7.5" as seventy-five in a Dutch field for whole numbers', async () => {
    const nl = await loadInDutch(load);
    const keys = (from: string, typed: string) => [...typed].reduce((text, key) => nl.formatWhileTypingNL(text + key, 0, text), from);
    const whole = 'Dit veld rekent in hele getallen.';
    expect(keys('', '7.5')).toBe('7.5');
    for (const typed of ['7.5', '7,5', ',5', '.5']) expect(nl.parseNumberNL(typed).warning).toBe(whole);
    expect(nl.parseNumberNL('7.5').value).toBe(8);
    expect(keys('', '30.000')).toBe('30.000');
    expect(keys('', '30000')).toBe('30.000');
    expect(nl.parseNumberNL('30.000')).toEqual({ value: 30000 });
    expect(nl.formatWhileTypingNL('12.3', 0, '12.345')).toBe('123');
    // A key over a selection, and a paste into an empty field.
    expect(nl.formatWhileTypingNL('1.27', 0, '1.234')).toBe('127');
    for (const pasted of ['1.2345', '30.0000', '.500']) expect(nl.formatWhileTypingNL(pasted, 0, '')).toBe(pasted);
    expect(nl.parseNumberNL('.500')).toEqual({ value: 1, warning: whole });
  });

  it('says in the language how to write a decimal', async () => {
    expect((await loadInDutch(load)).parseNumberNL('1.5', 1).warning).toBe('Bedoel je 1,5? Gebruik een komma voor decimalen.');
    expect((await loadInEnglish(load)).parseNumberNL('1,5', 1).warning).toBe('Do you mean 1.5? Use a point for decimals.');
  });
});
