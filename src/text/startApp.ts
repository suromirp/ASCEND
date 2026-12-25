// The first thing that runs. It sets the language and only then loads the app, so that no text is evaluated too early.
// In Dutch it adds nothing to wait for. Nothing here may import a text of the app.

import { DEFAULT_LANGUAGE, LANGUAGE_LIST, language, setTexts, type Language, type Texts } from './language';
import { readLanguageCopy } from './languageCopy';

/** After this the app opens in Dutch: today's training matters more than the language. */
export const TEXTS_LIMIT_MS = 3000;
/** After this the page says that it takes long. The app still appears when it arrives. */
export const APP_LIMIT_MS = 15_000;

function retryScreen(root: HTMLElement): void {
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText = 'display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px;text-align:center;color:var(--color-ink)';
  const add = (tag: 'p' | 'button', text: string, css: string) => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    box.append(el);
    return el;
  };
  for (const { code, retry } of LANGUAGE_LIST) {
    add('p', retry.title, 'font-size:18px;font-weight:600').lang = code;
    add('p', retry.line, 'font-size:14px;line-height:1.5;color:var(--color-ink-dim)').lang = code;
  }
  add('button', LANGUAGE_LIST.map((l) => l.retry.button).join(' / '), 'min-height:44px;padding:0 20px;border-radius:12px;border:1px solid var(--color-control-border);font-size:14px;font-weight:600').onclick = () => location.reload();
  root.replaceChildren(box);
}

async function loadInTime(load: () => Promise<Texts>): Promise<Texts | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), TEXTS_LIMIT_MS);
  });
  try {
    return await Promise.race([load(), late]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export async function startApp({ loadTexts, loadApp }: { loadTexts: (code: Language) => Promise<Texts>; loadApp: () => Promise<unknown> }): Promise<void> {
  const chosen = readLanguageCopy();
  if (chosen && chosen !== DEFAULT_LANGUAGE) {
    const texts = await loadInTime(() => loadTexts(chosen));
    if (texts) setTexts(chosen, texts);
  }
  document.documentElement.lang = language();
  const root = document.getElementById('root') ?? document.body;
  const slow = setTimeout(() => retryScreen(root), APP_LIMIT_MS);
  try {
    await loadApp();
  } catch (error) {
    console.error('ASCEND did not start:', error);
    retryScreen(root);
  } finally {
    clearTimeout(slow);
  }
}
