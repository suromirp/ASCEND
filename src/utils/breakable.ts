// The second half of the long training names, which are one word in Dutch.
const SECOND_HALF = /(?<=[a-z]{4})(?=(?:intervallen|duurloop|training|wandeling|herhalingen)\b)/gi;

/**
 * A long name with a soft hyphen between its two words. It shows only when the name does not fit, for instance with a
 * large font size on the phone: "Heuvel-" and "intervallen".
 */
export function breakable(name: string): string {
  return name.replace(SECOND_HALF, '\u00AD');
}
