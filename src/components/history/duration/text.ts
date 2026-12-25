// The training screen shows the first sentence of a help text; the rest opens with Meer.
export function firstSentence(text: string): string {
  const m = /^.*?[.!?](\s|$)/.exec(text);
  return (m ? m[0] : text).trim();
}

export function restAfterFirstSentence(text: string): string {
  return text.slice(firstSentence(text).length).trim();
}
