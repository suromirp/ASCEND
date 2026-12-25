// Only to see whether something changed, never for security. By default h * 31 + character from 0; with multiplier 33
// and seed 5381 it is djb2. Results are stored as ids and fingerprints, so they must never change.

export interface StringHashOptions {
  multiplier?: number;
  seed?: number;
}

export function stringHash(text: string, { multiplier = 31, seed = 0 }: StringHashOptions = {}): number {
  let h = seed | 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, multiplier) + text.charCodeAt(i)) | 0;
  return h >>> 0;
}

/** The same as a short text in base 36, for an id or a key. */
export function stringHashKey(text: string, options?: StringHashOptions): string {
  return stringHash(text, options).toString(36);
}
