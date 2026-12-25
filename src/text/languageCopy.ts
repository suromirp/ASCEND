// The setting is the truth and localStorage holds a copy, because the start has to know the language before the
// settings can be read. This file keeps the two equal; a difference costs one reload and never a loop.

import { DEFAULT_LANGUAGE, LANGUAGE_KEY, LANGUAGES, type Language } from './language';

const RELOADED_KEY = 'ascend.languageReloaded';

export function readLanguageCopy(): Language | undefined {
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    return LANGUAGES.find((l) => l === stored);
  } catch {
    return undefined;
  }
}

/** The copy this page started with. The language on screen can still be Dutch when the English texts did not load. */
const COPY_AT_START = readLanguageCopy();

/** True when the copy holds the language afterwards. */
export function setLanguageCopy(language: Language): boolean {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    return false;
  }
  return readLanguageCopy() === language;
}

/**
 * Whether the page has to load again for the language of the setting. Without a setting the running language stays, so
 * an old backup or a failed read never switches the app; only a copy that was put back by an undo is followed. This
 * writes no new choice: until the reload the import can still be undone.
 */
export function languageNeedsReload(setting: Language | undefined, atStart: Language | undefined = COPY_AT_START): boolean {
  const running = atStart ?? DEFAULT_LANGUAGE;
  try {
    if (!setting) return (readLanguageCopy() ?? running) !== running;
    if (setting === running) {
      sessionStorage.removeItem(RELOADED_KEY);
      if ((readLanguageCopy() ?? DEFAULT_LANGUAGE) !== setting) setLanguageCopy(setting);
      return false;
    }
    return sessionStorage.getItem(RELOADED_KEY) !== setting;
  } catch {
    return false;
  }
}

/**
 * Call right before the reload: writes the copy the next start reads, and remembers the reload so that a copy that is
 * lost again gives no second one. False when the browser refuses to store; then a reload would change nothing.
 */
export function noteLanguageReload(setting: Language | undefined): boolean {
  if (!setting) return true;
  try {
    sessionStorage.setItem(RELOADED_KEY, setting);
  } catch {
    return false;
  }
  return setLanguageCopy(setting);
}
