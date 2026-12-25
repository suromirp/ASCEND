// The app in English, for a test. Texts take the language when their module is evaluated, so the modules under test
// are loaded again after this.
import { vi } from 'vitest';

export async function loadInEnglish<T>(load: () => Promise<T>): Promise<T> {
  vi.resetModules();
  const { setTexts } = await import('../text/language');
  const { loadTexts } = await import('../text/loadTexts');
  setTexts('en', await loadTexts('en'));
  return load();
}

export async function loadInDutch<T>(load: () => Promise<T>): Promise<T> {
  vi.resetModules();
  return load();
}
