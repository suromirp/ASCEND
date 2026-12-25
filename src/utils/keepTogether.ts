const NBSP = '\u00a0';
// A name longer than this may break, or it runs out of its tile on a narrow phone.
const NAME_MAX = 22;

/** A number stays on one line with the word after it: "8 weken", "52,5 kg", "voor 8", "4 januari 2027". */
export const keepNumbers = (text: string): string => text.replace(/(\d) (?=\p{L})/gu, `$1${NBSP}`).replace(/\b(voor|for) (?=\d)/g, `$1${NBSP}`).replace(/(\p{L}) (?=20\d\d\b)/gu, `$1${NBSP}`);

/** The name of an exercise stays on one line. */
export const keepName = (name: string): string => (name.length <= NAME_MAX ? name.replaceAll(' ', NBSP) : name);
