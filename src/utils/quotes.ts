import { QUOTE_LIBRARY, type Quote } from '../data/quoteLibrary';
import { AUTHOR_WIKIPEDIA } from '../data/quoteAuthors';
import { QUOTE_NL } from '../data/quoteTranslations';
import { stringHash } from './stringHash';

// Cleared milestones draw from these categories only.
const VICTORY_CATEGORIES = ['victory', 'completion', 'celebration', 'achievement'];
const VICTORY_POOL = QUOTE_LIBRARY.filter((q) => q.categories.some((c) => VICTORY_CATEGORIES.includes(c)));
const DAILY_POOL = QUOTE_LIBRARY.filter((q) => q.recommended);

function pickRandom(pool: Quote[]): Quote {
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Latin and Greek quotes have no English text in the library. */
export function isEnglishQuote(q: Quote): boolean {
  return !QUOTE_NL[q.id]?.latin && !/[\u0370-\u03FF]/.test(q.quote);
}

// With 'en' only quotes with an English text take part, so an English first screen never opens on Latin or Greek.
function inLanguage(pool: Quote[], language?: 'en' | 'nl'): Quote[] {
  const english = language === 'en' ? pool.filter(isEnglishQuote) : pool;
  return english.length > 0 ? english : pool;
}

/** For a cleared milestone. */
export function pickVictoryQuote(language?: 'en' | 'nl'): Quote {
  return pickRandom(inLanguage(VICTORY_POOL.length > 0 ? VICTORY_POOL : QUOTE_LIBRARY, language));
}

/** For any logged session: the whole library. */
export function pickCompletionQuote(language?: 'en' | 'nl'): Quote {
  return pickRandom(inLanguage(QUOTE_LIBRARY, language));
}

/** The same date gives the same quote. With 'en' only quotes in English take part, so the setting "Engels" holds. */
export function dailyQuote(dateIso: string, language?: 'en' | 'nl'): Quote {
  const pool = inLanguage(DAILY_POOL.length > 0 ? DAILY_POOL : QUOTE_LIBRARY, language);
  const hash = stringHash(dateIso);
  return pool[hash % pool.length];
}

export function authorWikipediaUrl(author: string): string | undefined {
  return AUTHOR_WIKIPEDIA[author];
}

/**
 * The source line in Dutch: "Havamal stanza 77, Bellows translation" reads "Hávamál, strofe 77, vertaling Bellows".
 * Titles of works stay as they are.
 */
export function quoteSourceLabel(label: string | undefined): string {
  if (!label) return 'Bron';
  return label
    .replace(/^Havamal stanza (\d+)/, 'Hávamál, strofe $1')
    .replace(/, public-domain translation$/, ', vertaling uit het publieke domein')
    .replace(/, ([A-Z][\w. ]+?) translation$/, ', vertaling $1');
}
