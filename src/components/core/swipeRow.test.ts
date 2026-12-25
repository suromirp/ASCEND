import { describe, expect, it } from 'vitest';
import { OPEN_PX, decideAxis, followOffset, restOffset, swipeEnd, zoneAt } from './swipeRow';

describe('decideAxis', () => {
  it('waits until there is about 8 pixels of movement', () => {
    expect(decideAxis(5, 3)).toBe('undecided');
    expect(decideAxis(-7, 2)).toBe('undecided');
  });
  it('picks the largest side', () => {
    expect(decideAxis(-12, 4)).toBe('horizontal');
    expect(decideAxis(4, 12)).toBe('vertical');
    expect(decideAxis(10, 10)).toBe('vertical');
  });
});

describe('followOffset', () => {
  it('follows the finger 1 to 1 to the left', () => {
    expect(followOffset(-40, 0, 340)).toBe(-40);
  });
  it('never goes right past the resting place', () => {
    expect(followOffset(30, 0, 340)).toBe(0);
    expect(followOffset(80, -OPEN_PX, 340)).toBe(0);
  });
  it('never goes past the width', () => {
    expect(followOffset(-900, 0, 340)).toBe(-340);
  });
  it('starts from the open position', () => {
    expect(followOffset(-10, -OPEN_PX, 340)).toBe(-OPEN_PX - 10);
  });
});

describe('swipeEnd', () => {
  const width = 340;
  it('a short swipe past 25% leaves the row open', () => {
    expect(swipeEnd(-90, width, 0, false)).toBe('open');
  });
  it('less than 54 px springs back, above that it stays open', () => {
    expect(swipeEnd(-50, width, 0, false)).toBe('close');
    expect(swipeEnd(-60, width, 0, false)).toBe('open');
  });
  it('deletes when your finger almost reaches the edge, also before 60% (a swipe starts on the left)', () => {
    // Started at x = 150: the row can go 150 px, and the line is 24 px before the edge.
    expect(swipeEnd(-130, 400, 0, false, 150)).toBe('delete');
    expect(swipeEnd(-120, 400, 0, false, 150)).toBe('open');
    // Never closer than the button plus 24 px, so that open and delete stay apart.
    expect(swipeEnd(-90, 400, 0, false, 60)).toBe('open');
    expect(swipeEnd(-96, 400, 0, false, 60)).toBe('delete');
  });
  it('past 60% deletes immediately', () => {
    expect(swipeEnd(-210, width, 0, false)).toBe('delete');
  });
  it('a fast swipe that went far enough deletes', () => {
    expect(swipeEnd(-120, width, -1.4, false)).toBe('delete');
    expect(swipeEnd(-40, width, -1.4, false)).toBe('close');
  });
  it('an open row that you release without moving stays open', () => {
    expect(swipeEnd(-OPEN_PX, width, 0, true)).toBe('open');
  });
  it('an open row that you swipe halfway back or flick back quickly closes', () => {
    expect(swipeEnd(-20, width, 0, true)).toBe('close');
    expect(swipeEnd(-OPEN_PX, width, 1.5, true)).toBe('close');
  });
});

describe('restOffset and zoneAt', () => {
  it('gives the resting place per outcome', () => {
    expect(restOffset('open', 340)).toBe(-OPEN_PX);
    expect(restOffset('close', 340)).toBe(0);
    expect(restOffset('delete', 340)).toBe(-340);
  });
  it('gives the zone for the tick at a threshold', () => {
    expect(zoneAt(-10, 340, false)).toBe('closed');
    expect(zoneAt(-100, 340, false)).toBe('open');
    expect(zoneAt(-250, 340, false)).toBe('delete');
  });
});
