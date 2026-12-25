import { LANGUAGES, language, type Language } from '../../text/language';

/** A damaged value counts as absent. Undefined: nothing was chosen, for example after an old backup. */
export function chosenLanguage(raw: { language?: unknown } | undefined): Language | undefined {
  return LANGUAGES.find((l) => l === raw?.language);
}

/** What the setting shows. Without a choice that is the language the app runs in. */
export function resolveLanguage(raw: { language?: unknown } | undefined): Language {
  return chosenLanguage(raw) ?? language();
}
