import { describe, expect, it } from 'vitest';
import { STANDING_BLOCKS, blockIndexAtY, cleanCardOrder, defaultOrder, handleLabel, isDefaultOrder, moveBlock, orderAnnouncement, resolveCardOrder } from './cardOrder';

const STD = defaultOrder('stand');
const allOnce = (order: string[]) => expect([...order].sort()).toEqual([...STD].sort());

describe('resolveCardOrder', () => {
  it('without a setting the order is as the page always was', () => {
    expect(resolveCardOrder('stand', undefined)).toEqual(['benen', 'belasting', 'kracht', 'ritme', 'lopen', 'invloed']);
  });
  it('gives the default for nothing', () => {
    for (const raw of [undefined, null, {}, [], 'x', 5]) expect(resolveCardOrder('stand', raw)).toEqual(STD);
  });
  it('gives the default for damaged input', () => {
    expect(resolveCardOrder('stand', { stand: 'kracht' })).toEqual(STD);
    expect(resolveCardOrder('stand', { stand: [1, 2, null, {}] })).toEqual(STD);
  });
  it('reads a valid order', () => {
    const order = ['kracht', 'benen', 'belasting', 'ritme', 'lopen', 'invloed'];
    expect(resolveCardOrder('stand', { stand: order })).toEqual(order);
  });
  it('lets unknown and double ids drop', () => {
    const r = resolveCardOrder('stand', { stand: ['kracht', 'bestaat-niet', 'kracht', 'benen'] });
    expect(r[0]).toBe('kracht');
    expect(r.indexOf('benen')).toBeGreaterThan(0);
    allOnce(r);
    expect(r).toHaveLength(STD.length);
  });
  it('puts a missing block back right after its predecessor from the default', () => {
    const saved = ['benen', 'belasting', 'ritme', 'lopen', 'invloed'];
    const r = resolveCardOrder('stand', { stand: saved });
    expect(r).toEqual(STD);
    const saved2 = ['invloed', 'benen', 'belasting', 'ritme', 'lopen'];
    const r2 = resolveCardOrder('stand', { stand: saved2 });
    expect(r2.indexOf('kracht')).toBe(r2.indexOf('belasting') + 1);
    allOnce(r2);
  });
  it('puts a missing first block at the front', () => {
    const r = resolveCardOrder('stand', { stand: ['invloed'] });
    allOnce(r);
    expect(r[0]).toBe('benen');
  });
  it('converts a saved order from before the redesign: four lines becomes Ritme, goal drops out', () => {
    const r = resolveCardOrder('stand', { stand: ['vier-regels', 'doel', 'benen'] });
    expect(r[0]).toBe('ritme');
    expect(r).not.toContain('doel');
    expect(r).not.toContain('vier-regels');
    allOnce(r);
  });
});

describe('moveBlock', () => {
  it('moves to a place', () => {
    const r = moveBlock('stand', STD, 'kracht', 0);
    expect(r[0]).toBe('kracht');
    allOnce(r);
  });
  it('moves to the same place without change', () => {
    expect(moveBlock('stand', STD, 'belasting', 1)).toEqual(STD);
  });
  it('start and end, also outside the range', () => {
    expect(moveBlock('stand', STD, 'benen', 99).at(-1)).toBe('benen');
    expect(moveBlock('stand', STD, 'invloed', -5)[0]).toBe('invloed');
  });
  it('leaves an unknown block alone', () => {
    expect(moveBlock('stand', STD, 'nee', 2)).toEqual(STD);
  });
  it('always contains every block exactly once', () => {
    let order = STD;
    for (let i = 0; i < 40; i += 1) order = moveBlock('stand', order, STD[(i * 3) % STD.length], (i * 5) % 9);
    allOnce(order);
    expect(STANDING_BLOCKS.find((b) => b.id === order[0])?.canBeFirst).toBe(true);
  });
});

describe('blockIndexAtY', () => {
  const rects = [0, 1, 2].map((i) => ({ top: i * 52, bottom: i * 52 + 52 }));
  it('finds the row under the finger', () => {
    expect(blockIndexAtY(rects, 60)).toBe(1);
    expect(blockIndexAtY(rects, 155)).toBe(2);
  });
  it('clamps at top and bottom', () => {
    expect(blockIndexAtY(rects, -30)).toBe(0);
    expect(blockIndexAtY(rects, 900)).toBe(2);
    expect(blockIndexAtY([], 5)).toBe(0);
  });
});

describe('isDefaultOrder and cleanCardOrder', () => {
  it('recognises the default', () => {
    expect(isDefaultOrder('stand', STD)).toBe(true);
    expect(isDefaultOrder('stand', moveBlock('stand', STD, 'invloed', 0))).toBe(false);
  });
  it('keeps only a valid record', () => {
    expect(cleanCardOrder({ stand: ['a', 'b'] })).toEqual({ stand: ['a', 'b'] });
    expect(cleanCardOrder({ stand: [1] })).toBeUndefined();
    expect(cleanCardOrder([])).toBeUndefined();
    expect(cleanCardOrder('x')).toBeUndefined();
    expect(cleanCardOrder({ vandaag: ['a'] })).toBeUndefined();
  });
});

describe('sentences for the screen reader', () => {
  it('says place and name, without dashes', () => {
    const order = moveBlock('stand', STD, 'kracht', 1);
    expect(orderAnnouncement('stand', order, 'kracht', 'moving')).toBe('Plek 2 van 6, Kracht.');
    expect(orderAnnouncement('stand', order, 'kracht', 'dropped')).toBe('Kracht staat nu tweede.');
    expect(orderAnnouncement('stand', order, 'kracht', 'cancelled')).toBe('Kracht blijft op zijn plek.');
    expect(handleLabel('stand', order, 'kracht')).toBe('Verplaats Kracht, nu op plek 2. Spatie pakt op, pijltjes verplaatsen, spatie laat los, Escape annuleert.');
    for (const b of STANDING_BLOCKS) expect(`${b.name}${b.line}`).not.toMatch(/[–—]/);
  });
});
