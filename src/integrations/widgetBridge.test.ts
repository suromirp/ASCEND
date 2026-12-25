import { describe, it, expect, vi } from 'vitest';

const registerPlugin = vi.fn();
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
  registerPlugin: (...a: unknown[]) => registerPlugin(...a),
}));

import { writeWidgetSummary } from './widgetBridge';

describe('widgetBridge on the web', () => {
  it('does nothing and gives no error', () => {
    expect(() => writeWidgetSummary({ date: '2026-11-04', title: 'Rustdag', kind: 'rest' })).not.toThrow();
    expect(registerPlugin).not.toHaveBeenCalled();
  });
});
