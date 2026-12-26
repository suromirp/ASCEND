import { describe, expect, it } from 'vitest';
import { cardToGoBack, handedBack, type LastShown } from './lastShown';

const A = { lat: 50, lon: 5 };
const B = { lat: 50.05, lon: 5 };
const loop = { distanceM: 5000, ascentM: 0, points: [A, A] };
const last: LastShown = { scope: 'easy', at: A, style: 'adventure', points: loop.points, route: loop };

describe('the loop that comes back after a failed search', () => {
  it('only when it was asked from the marked start', () => {
    expect(handedBack(last, { scope: 'easy', at: { lat: 50.0005, lon: 5 } })).toBe(last);
    expect(handedBack(last, { scope: 'easy', at: B })).toBeUndefined();
    expect(handedBack(last, { scope: 'easy', at: undefined })).toBeUndefined();
  });
  it('only for the same training and way', () => {
    expect(handedBack(last, { scope: 'hills', at: A })).toBeUndefined();
  });
  it('offers the card it came from, and only then', () => {
    const cards = [{ name: 'here', point: A, chosen: false }, { name: 'there', point: B, chosen: true }];
    expect(cardToGoBack(cards, last, { scope: 'easy', at: B })?.name).toBe('here');
    expect(cardToGoBack(cards, last, { scope: 'easy', at: A })).toBeUndefined();
    expect(cardToGoBack(cards, last, { scope: 'hills', at: B })).toBeUndefined();
    expect(cardToGoBack([{ point: A, chosen: false, locate: true }], last, { scope: 'easy', at: B })).toBeUndefined();
  });
});
