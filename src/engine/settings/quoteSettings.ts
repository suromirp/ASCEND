import { language } from '../../text/language';

// The language of the quotes: at the bottom of Vandaag and after a training. The advice is the language of the app, so
// a Dutch app shows our own translation first and the original one tap further
// (ascend-admin/docs/decisions/2026-12-23-quotes-in-the-language-of-the-app.md). A missing or damaged value means the advice.
// "Uit" only removes the quote on Vandaag: the quote after a training has a switch of its own.
export type QuoteLanguage = 'en' | 'nl' | 'off';

const QUOTE_LANGUAGES: QuoteLanguage[] = ['en', 'nl', 'off'];

/** The advice: the language the app is shown in. A language without quotes of its own gets the original, English. */
export function defaultQuoteLanguage(): Exclude<QuoteLanguage, 'off'> {
  const app: string = language();
  return app === 'nl' ? 'nl' : 'en';
}

export function resolveQuoteLanguage(raw: { quoteLanguage?: unknown } | undefined): QuoteLanguage {
  return QUOTE_LANGUAGES.find((q) => q === raw?.quoteLanguage) ?? defaultQuoteLanguage();
}

/** Which language comes first where a quote is always shown: "Uit" falls back on the advice. */
export function quoteFirstLanguage(raw: { quoteLanguage?: unknown } | undefined): Exclude<QuoteLanguage, 'off'> {
  const chosen = resolveQuoteLanguage(raw);
  return chosen === 'off' ? defaultQuoteLanguage() : chosen;
}
