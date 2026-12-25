// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Texts } from './language';

const texts = { core: {}, weather: {} } as unknown as Texts;
const load = async () => {
  vi.resetModules();
  return { ...(await import('./startApp')), ...(await import('./language')) };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  document.body.innerHTML = '<div id="root"></div>';
  document.documentElement.lang = 'nl';
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('the start', () => {
  it('loads the app at once in Dutch and never asks for English', async () => {
    const app = await load();
    const loadTexts = vi.fn();
    const loadApp = vi.fn(async () => undefined);
    const done = app.startApp({ loadTexts, loadApp });
    expect(loadApp).toHaveBeenCalledOnce();
    await done;
    expect(loadTexts).not.toHaveBeenCalled();
    expect(document.documentElement.lang).toBe('nl');
  });

  it('knows English before the app is loaded', async () => {
    localStorage.setItem('ascend.language', 'en');
    const app = await load();
    let seen: string | undefined;
    await app.startApp({ loadTexts: async () => texts, loadApp: async () => void (seen = app.language()) });
    expect(seen).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('opens in Dutch when the English texts are missing or too late, and stays Dutch', async () => {
    localStorage.setItem('ascend.language', 'en');
    const missing = await load();
    const loadApp = vi.fn(async () => undefined);
    await missing.startApp({ loadTexts: () => Promise.reject(new Error('404')), loadApp });
    expect(missing.language()).toBe('nl');

    const late = await load();
    let arrive: (t: Texts) => void = () => undefined;
    const done = late.startApp({ loadTexts: () => new Promise((r) => (arrive = r)), loadApp });
    await vi.advanceTimersByTimeAsync(late.TEXTS_LIMIT_MS);
    await done;
    arrive(texts);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.language()).toBe('nl');
    expect(loadApp).toHaveBeenCalledTimes(2);
    expect(document.documentElement.lang).toBe('nl');
  });

  it('says in both languages that it could not load, with a way to try again', async () => {
    const app = await load();
    await app.startApp({ loadTexts: vi.fn(), loadApp: () => Promise.reject(new Error('offline')) });
    const text = document.getElementById('root')?.textContent ?? '';
    expect(text).toContain('ASCEND kon niet laden');
    expect(text).toContain('ASCEND could not load');
    expect(document.querySelector('button')?.textContent).toBe(app.LANGUAGE_LIST.map((l) => l.retry.button).join(' / '));
    expect(document.querySelector('button')?.textContent).toContain('Opnieuw proberen');
  });

  it('is no empty screen when the app never arrives', async () => {
    const app = await load();
    void app.startApp({ loadTexts: vi.fn(), loadApp: () => new Promise(() => undefined) });
    expect(document.getElementById('root')?.textContent).toBe('');
    await vi.advanceTimersByTimeAsync(app.APP_LIMIT_MS);
    expect(document.getElementById('root')?.textContent).toContain('ASCEND could not load');
  });
});
