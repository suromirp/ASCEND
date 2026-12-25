import type { Quote } from '../../data/quoteLibrary';
import type { QuoteNl } from '../../data/quoteTranslations';
import { coreText } from '../../text/core';
import { isEnglishQuote } from '../../utils/quotes';

// The words of a quote as one button: a tap shows the other language. Both texts lie in the same cell, the other one
// unseen, so the button is as high as the longer one and nothing below it moves at a tap. The name that is read out is
// the quote itself and then what a tap does.
export function QuoteWords({ quote, translation, showDutch, onFlip, className, color }: { quote: Quote; translation: QuoteNl; showDutch: boolean; onFlip: () => void; className: string; color: string }) {
  const original = `“${quote.quote}”`;
  const dutch = `“${translation.text}”`;
  const originalLang = isEnglishQuote(quote) ? 'en' : undefined;
  return (
    <button
      type="button"
      onClick={onFlip}
      className={`grid min-h-[44px] w-full place-items-center ${className}`}
      style={{ color }}
      aria-label={`${showDutch ? dutch : original} ${showDutch ? coreText.quoteShowOriginal : coreText.quoteShowDutch}`}
    >
      <span lang="nl" className={`col-start-1 row-start-1 ${showDutch ? '' : 'invisible'}`} aria-hidden={!showDutch}>{dutch}</span>
      <span lang={originalLang} className={`col-start-1 row-start-1 ${showDutch ? 'invisible' : ''}`} aria-hidden={showDutch}>{original}</span>
    </button>
  );
}
