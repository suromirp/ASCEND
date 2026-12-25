import { describe, expect, it } from 'vitest';
import { capitalize } from './capitalize';
import { r1, r2 } from './round';

const old1 = (n: number) => Math.round(n * 10) / 10;
const old2 = (n: number) => Math.round(n * 100) / 100;

describe('r1 and r2', () => {
  it('rounds the way Math.round does', () => {
    expect(r1(0.25)).toBe(0.3);
    expect(r1(-0.25)).toBe(-0.2);
    expect(r1(1.04)).toBe(1);
    expect(r2(0.125)).toBe(0.13);
    expect(r2(-0.125)).toBe(-0.12);
    expect(r2(1.005)).toBe(old2(1.005));
    expect(r1(2.675)).toBe(old1(2.675));
  });
  it('keeps zero and whole numbers equal', () => {
    expect(r1(0)).toBe(0);
    expect(r2(3)).toBe(3);
  });
});

describe('capitalize', () => {
  it('capitalises the first letter and leaves the rest', () => {
    expect(capitalize('zaterdag in mei')).toBe('Zaterdag in mei');
    expect(capitalize('iPhone')).toBe('IPhone');
    expect(capitalize('')).toBe('');
  });
});
