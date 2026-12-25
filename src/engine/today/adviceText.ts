const ABBREVIATIONS = ['ca', 'bijv', 'enz', 'o.a', 'vs', 'nr', 'dr', 'max', 'min'];

// A dot after an abbreviation or between digits does not end the sentence.
export function firstSentence(text: string): string {
  const t = text.trim();
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (c !== '.' && c !== '?' && c !== '!') continue;
    const next = t[i + 1];
    if (next !== undefined && next !== ' ') continue;
    if (c === '.') {
      const word = t.slice(0, i).split(/\s+/).at(-1)?.toLowerCase() ?? '';
      if (ABBREVIATIONS.includes(word)) continue;
    }
    return t.slice(0, i + 1);
  }
  return t;
}

interface AdviceTexts {
  effect: string;
  lead?: string;
  brief?: string;
}

export const adviceLead = (a: AdviceTexts): string => a.lead ?? firstSentence(a.effect);

export const adviceBrief = (a: AdviceTexts): string => a.brief ?? adviceLead(a);
