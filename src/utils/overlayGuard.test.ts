import { afterEach, describe, expect, it } from 'vitest';
import { noteOverlayClosed, OVERLAY_TAP_GUARD_MS, resetOverlayGuard, tapFollowsOverlayClose } from './overlayGuard';

describe('overlayGuard', () => {
  afterEach(() => resetOverlayGuard());

  it('lets taps through if a sheet was never closed', () => {
    expect(tapFollowsOverlayClose(1_000_000)).toBe(false);
  });

  it('ignores a tap right after closing a sheet', () => {
    noteOverlayClosed(10_000);
    expect(tapFollowsOverlayClose(10_050)).toBe(true);
    expect(tapFollowsOverlayClose(10_000 + OVERLAY_TAP_GUARD_MS - 1)).toBe(true);
  });

  it('lets a deliberate tap after that through again', () => {
    noteOverlayClosed(10_000);
    expect(tapFollowsOverlayClose(10_000 + OVERLAY_TAP_GUARD_MS)).toBe(false);
    expect(tapFollowsOverlayClose(20_000)).toBe(false);
  });
});
