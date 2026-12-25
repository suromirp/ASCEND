import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_KEY } from './language';
import { languageNeedsReload, noteLanguageReload, readLanguageCopy, setLanguageCopy } from './languageCopy';

function storage(): Storage {
  const held = new Map<string, string>();
  return { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) } as Storage;
}
const broken = { getItem: () => { throw new Error('refused'); }, setItem: () => { throw new Error('refused'); }, removeItem: () => undefined } as unknown as Storage;

beforeEach(() => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
});
afterEach(() => vi.unstubAllGlobals());

describe('the copy of the language for the start', () => {
  it('does nothing for someone who never chose a language, also after an old backup', () => {
    expect(languageNeedsReload(undefined, undefined)).toBe(false);
    expect(languageNeedsReload(undefined, 'en')).toBe(false);
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
  });

  it('asks for one reload and stores the choice only right before it', () => {
    expect(languageNeedsReload('en', undefined)).toBe(true);
    expect(readLanguageCopy()).toBeUndefined();
    expect(noteLanguageReload('en')).toBe(true);
    expect(readLanguageCopy()).toBe('en');
    expect(languageNeedsReload('en', 'en')).toBe(false);
    expect(languageNeedsReload('nl', 'en')).toBe(true);
  });

  it('comes back after localStorage was emptied, and does not loop when the copy is lost each time', () => {
    expect(languageNeedsReload('en', undefined)).toBe(true);
    noteLanguageReload('en');
    localStorage.removeItem(LANGUAGE_KEY);
    expect(languageNeedsReload('en', undefined)).toBe(false);
  });

  it('follows a copy that an undo put back, when nothing is chosen', () => {
    setLanguageCopy('nl');
    expect(languageNeedsReload(undefined, 'en')).toBe(true);
    expect(noteLanguageReload(undefined)).toBe(true);
    expect(languageNeedsReload(undefined, 'nl')).toBe(false);
  });

  it('puts the copy back when the choice returns before the reload', () => {
    setLanguageCopy('en');
    expect(languageNeedsReload('nl', undefined)).toBe(false);
    expect(readLanguageCopy()).toBe('nl');
  });

  it('never reloads when the browser refuses to store', () => {
    vi.stubGlobal('localStorage', broken);
    expect(readLanguageCopy()).toBeUndefined();
    expect(noteLanguageReload('en')).toBe(false);
    vi.stubGlobal('localStorage', storage());
    vi.stubGlobal('sessionStorage', broken);
    expect(languageNeedsReload('en', undefined)).toBe(false);
  });

  it('ignores a damaged copy', () => {
    localStorage.setItem(LANGUAGE_KEY, 'fr');
    expect(readLanguageCopy()).toBeUndefined();
  });
});
