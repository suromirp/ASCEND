import type { Texts } from './language';

/** From the files a glob found (`./week/en.ts` with one export) to the texts per domain. */
export function collect(found: Record<string, Record<string, object>>): Texts {
  return Object.fromEntries(Object.entries(found).map(([path, exports]) => [path.split('/')[1], Object.values(exports)[0]]));
}
