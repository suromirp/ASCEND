// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored: { settings: { language?: unknown } | undefined } = { settings: undefined };
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => stored }));
vi.mock('../../storage/core/lifecycle', () => ({ storageIsBusy: () => false }));

const reload = vi.fn();
let root: Root;

/** Starts a fresh page that reads the copy, the way a real load does. */
async function openPage(settings: { language?: unknown } | undefined, ready = true) {
  vi.resetModules();
  stored.settings = settings;
  const { useLanguageSetting } = await import('./useLanguageSetting');
  const Page = () => {
    useLanguageSetting(ready);
    return null;
  };
  root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Page)));
  vi.advanceTimersByTime(1000);
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '';
  reload.mockClear();
  vi.spyOn(window.location, 'reload').mockImplementation(reload);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the language setting on a running page', () => {
  it('loads the page once more when the setting says another language, and not a second time', async () => {
    await openPage({ language: 'en' });
    expect(reload).toHaveBeenCalledOnce();
    expect(localStorage.getItem('ascend.language')).toBe('en');
    await openPage({ language: 'en' });
    expect(reload).toHaveBeenCalledOnce();
  });

  it('keeps English after restoring a backup without a language', async () => {
    localStorage.setItem('ascend.language', 'en');
    await openPage({});
    expect(reload).not.toHaveBeenCalled();
    expect(localStorage.getItem('ascend.language')).toBe('en');
  });

  it('keeps the language when the settings could not be read', async () => {
    localStorage.setItem('ascend.language', 'en');
    await openPage({ language: 'nl' }, false);
    await openPage(undefined);
    expect(reload).not.toHaveBeenCalled();
    expect(localStorage.getItem('ascend.language')).toBe('en');
  });

  it('treats a damaged value as no choice', async () => {
    localStorage.setItem('ascend.language', 'en');
    await openPage({ language: 'xx' });
    expect(reload).not.toHaveBeenCalled();
  });

  it('waits while a sheet is open', async () => {
    const { OVERLAY_SELECTOR } = await import('../../utils/appBusy');
    document.body.innerHTML = '<div class="fixed inset-0"></div>';
    expect(document.querySelector(OVERLAY_SELECTOR)).not.toBeNull();
    await openPage({ language: 'en' });
    expect(reload).not.toHaveBeenCalled();
    expect(localStorage.getItem('ascend.language')).toBeNull();
    document.body.innerHTML = '';
    vi.advanceTimersByTime(1000);
    expect(reload).toHaveBeenCalledOnce();
  });
});
