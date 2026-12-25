/** Dutch and English share the rule: one for exactly 1, many for the rest, 0 and decimals included. */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
