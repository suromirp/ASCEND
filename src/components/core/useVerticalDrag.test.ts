import { describe, it, expect } from 'vitest';
import { BOX_EDGES, edgeScroll } from './useVerticalDrag';

// The page scrolls 10 px per frame within 90 px of the top and 130 px of the bottom.
describe('edgeScroll', () => {
  const top = 56;
  const height = 800;
  it('upward within 90 px of the top of the page', () => {
    expect(edgeScroll(top, top, height)).toBe(-10);
    expect(edgeScroll(top + 89, top, height)).toBe(-10);
  });
  it('not in the middle', () => {
    expect(edgeScroll(top + 90, top, height)).toBe(0);
    expect(edgeScroll(400, top, height)).toBe(0);
    expect(edgeScroll(height - 130, top, height)).toBe(0);
  });
  it('downward within 130 px of the bottom of the screen', () => {
    expect(edgeScroll(height - 129, top, height)).toBe(10);
    expect(edgeScroll(height, top, height)).toBe(10);
  });
});

// In an own box (a sheet) the edges of the box count: 40 px.
describe('edgeScroll in a container', () => {
  const top = 200;
  const bottom = 500;
  it('upward and downward within 40 px of the edges of the container', () => {
    expect(edgeScroll(top + 39, top, bottom, BOX_EDGES)).toBe(-10);
    expect(edgeScroll(bottom - 39, top, bottom, BOX_EDGES)).toBe(10);
  });
  it('not inside those', () => {
    expect(edgeScroll(top + 40, top, bottom, BOX_EDGES)).toBe(0);
    expect(edgeScroll(350, top, bottom, BOX_EDGES)).toBe(0);
    expect(edgeScroll(bottom - 40, top, bottom, BOX_EDGES)).toBe(0);
  });
  it('the page keeps its own edges when there is no container', () => {
    expect(edgeScroll(top + 80, top, 800)).toBe(-10);
  });
});
