import { useState, type CSSProperties } from 'react';
import type { Quote } from '../../data/quoteLibrary';
import { QUOTE_NL } from '../../data/quoteTranslations';
import { QuoteWords } from '../today/QuoteWords';

// The quote in the language of "Citaat op Vandaag" with its source; a tap shows the other language, as on Vandaag.
// Without a translation the original words and the author.
export function CompletionQuote({ quote, dutchFirst, at }: { quote: Quote; dutchFirst: boolean; at: number }) {
  const nl = QUOTE_NL[quote.id];
  const [flipped, setFlipped] = useState(false);
  const showDutch = !!nl && (dutchFirst ? !flipped : flipped);
  const dutchSource = nl ? [nl.author, nl.source].filter(Boolean).join(', ') : undefined;
  return (
    <figure className="completion-rise mx-3 mt-6 text-center" style={{ '--d': `${at}ms` } as CSSProperties}>
      {nl ? (
        <QuoteWords quote={quote} translation={nl} showDutch={showDutch} onFlip={() => setFlipped((v) => !v)} className="font-display text-[17px] leading-relaxed" color="var(--color-ink)" />
      ) : (
        <blockquote className="font-display text-[17px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>“{quote.quote}”</blockquote>
      )}
      {/* Both source lines in one cell, like the words: a longer Dutch source may wrap and must not move the screen. */}
      <figcaption className="mt-1.5 grid place-items-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {dutchSource && <span className={`col-start-1 row-start-1 ${showDutch ? '' : 'invisible'}`} aria-hidden={!showDutch}>{dutchSource}</span>}
        <span className={`col-start-1 row-start-1 ${showDutch ? 'invisible' : ''}`} aria-hidden={showDutch}>{quote.author}</span>
      </figcaption>
    </figure>
  );
}
