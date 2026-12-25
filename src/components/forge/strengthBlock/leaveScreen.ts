// The page Krachtblok is a route of its own, so closing it goes one step back. Navigating to Forge instead would add a
// step, and the back button would open the screen again.
import type { NavigateFunction } from 'react-router-dom';

export function leaveScreen(navigate: NavigateFunction, state: unknown = window.history.state): void {
  // react-router keeps the place in its history here; without an earlier step (opened by its address) Forge takes its place.
  const idx = (state as { idx?: unknown } | null)?.idx;
  if (typeof idx === 'number' && idx > 0) void navigate(-1);
  else void navigate('/forge', { replace: true });
}
