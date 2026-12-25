import { coreText } from '../text/core';

/** "a, b en c". */
export function joinNL(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : coreText.listEnd(items.slice(0, -1).join(', '), items[items.length - 1]);
}
