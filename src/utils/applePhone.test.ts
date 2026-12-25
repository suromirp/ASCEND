import { describe, expect, it } from 'vitest';
import { isAppleMobile, isHomeScreenApp } from './applePhone';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';

describe('an iPhone or iPad', () => {
  it('knows an iPhone, and an iPad that says it is a Mac', () => {
    expect(isAppleMobile({ userAgent: IPHONE })).toBe(true);
    expect(isAppleMobile({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
  });
  it('is no Android phone, no Mac and no missing browser', () => {
    expect(isAppleMobile({ userAgent: ANDROID, platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
    expect(isAppleMobile({ userAgent: MAC, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
  });
  it('knows the home screen icon from a tab', () => {
    expect(isHomeScreenApp({ userAgent: IPHONE, standalone: true })).toBe(true);
    expect(isHomeScreenApp({ userAgent: IPHONE, standalone: false })).toBe(false);
  });
});
