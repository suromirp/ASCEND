// Only an explicit `false` turns the tap off; a missing or damaged value means on. The rest signal of Forge has a
// choice of its own and does not follow this one.
export function resolveHaptics(raw: { haptics?: unknown } | undefined): boolean {
  return raw?.haptics !== false;
}
