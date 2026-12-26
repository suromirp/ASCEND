// The language is a constant of the page load: main.tsx decides it before any other module is evaluated, so a text in
// a module constant is right too. Switching is a reload. A new language is one line in LANGUAGE_LIST, a file
// `<code>.ts` in every folder of src/text/ and the collector `all.<code>.ts`; no screen names a language
// (ascend-admin/docs/decisions/2026-12-22-app-in-two-languages.md and 2026-12-24-more-languages.md).

/** The page that says the app could not load, which cannot come from a catalog: it shows when nothing loaded. */
export interface RetryText {
  title: string;
  line: string;
  button: string;
}

interface LanguageEntry {
  code: string;
  /** In the language itself, for the setting. */
  name: string;
  /** For Intl and toLocaleString. */
  locale: string;
  /** The sign before the decimals; the other one of comma and point groups thousands. */
  decimal: ',' | '.';
  retry: RetryText;
  /** Part of the app is still in Dutch, and the choice says so. Goes when every text has its translation. */
  incomplete?: true;
}

/** The first entry is the source: its texts are in the start, the others load when they are chosen. */
export const LANGUAGE_LIST = [
  { code: 'nl', name: 'Nederlands', locale: 'nl-NL', decimal: ',', retry: { title: 'ASCEND kon niet laden', line: 'Je gegevens staan veilig op je telefoon. Kijk of je verbinding hebt en probeer het opnieuw.', button: 'Opnieuw proberen' } },
  // British English: 12.5, and the day before the month.
  { code: 'en', name: 'English', locale: 'en-GB', decimal: '.', incomplete: true, retry: { title: 'ASCEND could not load', line: 'Your data is safe on your phone. Check your connection and try again.', button: 'Try again' } },
] as const satisfies readonly LanguageEntry[];

export type Language = (typeof LANGUAGE_LIST)[number]['code'];
export const LANGUAGES: Language[] = LANGUAGE_LIST.map((l) => l.code);
export const DEFAULT_LANGUAGE: Language = LANGUAGE_LIST[0].code;

/** Copy of the setting, because the settings are read only after the start. */
export const LANGUAGE_KEY = 'ascend.language';

/** The texts of one language: per folder of src/text/ what its file exports. */
export type Texts = Record<string, object>;

let loaded: { code: Language; texts: Texts } | undefined;
let dutchDepth = 0;

/** Only for the start, before the app is loaded. Without this call everything is Dutch, whatever the setting says. */
export function setTexts(code: Language, texts: Texts): void {
  loaded = code === DEFAULT_LANGUAGE ? undefined : { code, texts };
}

/** The language on the screen now: another one than Dutch only when its texts are really there. */
export function language(): Language {
  return loaded && dutchDepth === 0 ? loaded.code : DEFAULT_LANGUAGE;
}

const entry = (): LanguageEntry => LANGUAGE_LIST.find((l) => l.code === language()) ?? LANGUAGE_LIST[0];

/** For Intl and toLocaleString. */
export function locale(): string {
  return entry().locale;
}

/** The sign before the decimals in the language on the screen. */
export function decimalSign(): ',' | '.' {
  return entry().decimal;
}

/**
 * Builds a text in Dutch whatever the language is: for what is stored, sent to the watch or Strava, or shown outside
 * the app, as long as those are not translated. Only for work that is done when `build` returns.
 */
export function inDutch<T>(build: () => T): T {
  dutchDepth++;
  try {
    return build();
  } finally {
    dutchDepth--;
  }
}

/**
 * The texts of a domain: `nl` itself, or with another language loaded an object that looks up each text when it is
 * read. `domain` is the name of the folder in src/text/.
 */
export function pick<T extends object>(domain: string, nl: T): T {
  if (!loaded) return nl;
  const { code, texts } = loaded;
  const other = (texts[domain] ?? nl) as T;
  return new Proxy(nl, { get: (target, key) => Reflect.get(language() === code ? other : target, key) as unknown });
}
