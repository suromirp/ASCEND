import { describe, expect, it } from 'vitest';
import { canStartInContent, dragIntent, sheetFollow, sheetRelease, velocityOf } from './sheetDrag';

describe('sheetFollow', () => {
  it('follows 1 to 1 downward and does not give upward', () => {
    expect(sheetFollow(120)).toBe(120);
    expect(sheetFollow(0)).toBe(0);
    expect(sheetFollow(-40)).toBe(0);
  });
});

describe('sheetRelease', () => {
  it('just under and just over 30 percent of the height', () => {
    expect(sheetRelease({ dy: 300, velocity: 0, height: 1000 })).toBe('back');
    expect(sheetRelease({ dy: 301, velocity: 0, height: 1000 })).toBe('close');
  });
  it('a fast short swipe closes, provided it is at least 24 px', () => {
    expect(sheetRelease({ dy: 40, velocity: 0.8, height: 1000 })).toBe('close');
    expect(sheetRelease({ dy: 23, velocity: 0.8, height: 1000 })).toBe('back');
  });
  it('a slow long swipe under the threshold springs back', () => {
    expect(sheetRelease({ dy: 200, velocity: 0.1, height: 1000 })).toBe('back');
  });
  it('exactly on the speed limit does not count yet', () => {
    expect(sheetRelease({ dy: 100, velocity: 0.5, height: 1000 })).toBe('back');
  });
  it('dragging up never closes', () => {
    expect(sheetRelease({ dy: -200, velocity: 2, height: 1000 })).toBe('back');
    expect(sheetRelease({ dy: 0, velocity: 2, height: 1000 })).toBe('back');
  });
  it('a sheet without height falls back on the speed', () => {
    expect(sheetRelease({ dy: 100, velocity: 0, height: 0 })).toBe('back');
  });
});

describe('velocityOf', () => {
  it('calculates px per ms from the latest measurements', () => {
    expect(velocityOf([{ t: 0, y: 0 }, { t: 50, y: 25 }, { t: 100, y: 75 }])).toBeCloseTo(0.75);
  });
  it('ignores old measurements', () => {
    expect(velocityOf([{ t: 0, y: 0 }, { t: 500, y: 400 }, { t: 550, y: 405 }, { t: 600, y: 410 }])).toBeCloseTo(0.1);
  });
  it('is tolerant of a single measuring point and of equal times', () => {
    expect(velocityOf([])).toBe(0);
    expect(velocityOf([{ t: 10, y: 10 }])).toBe(0);
    expect(velocityOf([{ t: 10, y: 10 }, { t: 10, y: 50 }])).toBe(0);
  });
  it('two measurements with a long pause between them still give a speed', () => {
    expect(velocityOf([{ t: 0, y: 0 }, { t: 400, y: 40 }])).toBeCloseTo(0.1);
  });
});

describe('canStartInContent', () => {
  it('only when everything is at the top', () => {
    expect(canStartInContent([{ scrollTop: 0 }, { scrollTop: 0 }])).toBe(true);
    expect(canStartInContent([])).toBe(true);
  });
  it('a scroll position of 1 px is no takeover', () => {
    expect(canStartInContent([{ scrollTop: 0 }, { scrollTop: 1 }])).toBe(false);
  });
});

describe('dragIntent', () => {
  it('downward and vertical enough', () => {
    expect(dragIntent(2, 9)).toBe(true);
    expect(dragIntent(0, 8)).toBe(true);
  });
  it('too little movement', () => {
    expect(dragIntent(0, 7)).toBe(false);
  });
  it('horizontal or slanted is never taken over', () => {
    expect(dragIntent(30, 10)).toBe(false);
    expect(dragIntent(10, 10)).toBe(false);
  });
  it('upward is never for the sheet', () => {
    expect(dragIntent(0, -40)).toBe(false);
  });
});
