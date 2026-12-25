import { describe, expect, it, vi } from 'vitest';
import { loadInDutch, loadInEnglish } from '../test/english';

const load = async () => ({ ...(await import('./language')), ...(await import('../utils/dates')), ...(await import('../utils/number')), ...(await import('../utils/joinNL')), ...(await import('../utils/kg')) });

describe('the language of the page', () => {
  it('is Dutch until the English texts are there', async () => {
    const app = await loadInDutch(load);
    expect(app.language()).toBe('nl');
    expect(app.locale()).toBe('nl-NL');
    expect(app.formatWeekdayDateNL('2020-10-24')).toBe('za 24 oktober 2020');
    expect(app.kgLabel(12.5)).toBe('12,5 kg');
    expect(app.joinNL(['a', 'b', 'c'])).toBe('a, b en c');
  });

  it('gives English dates, numbers and lists', async () => {
    const app = await loadInEnglish(load);
    expect(app.language()).toBe('en');
    expect(app.weekdayShortNL('2020-10-24')).toBe('SAT');
    expect(app.formatWeekdayDateNL('2020-10-24')).toBe('Sat 24 October 2020');
    expect(app.formatDayMonthNL('2020-10-24')).toBe('24 Oct');
    expect(app.formatHoursMinutesNL(385)).toBe('6 h 25 min');
    expect(app.kgLabel(1234.5)).toBe('1,234.5 kg');
    expect(app.joinNL(['a', 'b', 'c'])).toBe('a, b and c');
  });

  it('builds everything in Dutch inside inDutch, also after an error', async () => {
    const app = await loadInEnglish(load);
    expect(app.inDutch(() => `${app.formatWeekdayDayMonthNL('2020-10-24')}, ${app.inDutch(() => app.kgLabel(2.5))}, ${app.joinNL(['a', 'b'])}`)).toBe('za 24 okt, 2,5 kg, a en b');
    expect(() => app.inDutch(() => { throw new Error('x'); })).toThrow('x');
    expect(app.kgLabel(2.5)).toBe('2.5 kg');
  });

  it('shows the texts of a language it gets, also one that is not in the list, and Dutch where that language has none', async () => {
    vi.resetModules();
    const { setTexts, language, pick, inDutch } = await import('./language');
    type Code = Parameters<typeof setTexts>[0];
    const { loadTexts } = await import('./loadTexts');
    // A made-up language: one text of one domain differs, the rest is Dutch.
    const dutch = await import('./core/nl');
    const made = { core: { ...dutch.nl, listEnd: (start: string, last: string) => `${start} UND ${last}` } };
    setTexts('xx' as Code, made);
    expect(language()).toBe('xx');
    const { joinNL } = await import('../utils/joinNL');
    expect(joinNL(['a', 'b', 'c'])).toBe('a, b UND c');
    expect(inDutch(() => joinNL(['a', 'b']))).toBe('a en b');
    // A domain the language does not have yet shows Dutch, never an empty text.
    expect(pick('week', { title: 'Week' }).title).toBe('Week');
    await expect(loadTexts('xx' as Code)).rejects.toThrow('No texts for xx');
  });
});
