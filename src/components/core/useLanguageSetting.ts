import { useEffect } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { chosenLanguage } from '../../engine/settings/languageSettings';
import { storageIsBusy } from '../../storage/core/lifecycle';
import { isAppBusy, OVERLAY_SELECTOR } from '../../utils/appBusy';
import { LANGUAGE_KEY } from '../../text/language';
import { languageNeedsReload, noteLanguageReload } from '../../text/languageCopy';

const LOOK_AGAIN_MS = 200;

// The texts are fixed for the life of a page, so another language is a reload on the same address. It waits until no
// sheet is open and nothing is being stored.
function reloadWhen(quiet: () => boolean, before: () => boolean): () => void {
  const timer = window.setInterval(() => {
    if (!quiet() || storageIsBusy()) return;
    window.clearInterval(timer);
    if (before()) window.location.reload();
  }, LOOK_AGAIN_MS);
  return () => window.clearInterval(timer);
}

/** `ready` only when the settings were really read: a failed start never changes the language. */
export function useLanguageSetting(ready: boolean): void {
  const { settings } = useAppData();
  const wanted = chosenLanguage(settings);
  useEffect(() => {
    if (!ready || !languageNeedsReload(wanted)) return;
    return reloadWhen(() => !document.querySelector(OVERLAY_SELECTOR), () => noteLanguageReload(wanted));
  }, [ready, wanted]);

  // Another window chose another language: this one follows at a moment when you are not busy in it.
  useEffect(() => {
    let stop: (() => void) | undefined;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LANGUAGE_KEY || !e.newValue || e.newValue === e.oldValue) return;
      stop?.();
      stop = reloadWhen(() => !isAppBusy(), () => true);
    };
    window.addEventListener('storage', onStorage);
    return () => {
      stop?.();
      window.removeEventListener('storage', onStorage);
    };
  }, []);
}
