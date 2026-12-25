/** The text with the most letters, the first of two with as many; the widest of a column, near enough. */
export const longestText = (texts: readonly string[]): string => texts.reduce((a, b) => (b.length > a.length ? b : a), '');
