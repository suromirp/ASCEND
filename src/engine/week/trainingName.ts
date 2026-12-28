/** A name without its block version: "Upper A (3)" and "Upper A" are the same training. */
export function baseName(name: string | undefined): string {
  return (name ?? '').replace(/\s*\(\d+\)\s*$/, '').trim().toLowerCase();
}
