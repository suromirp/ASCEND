import { describe, expect, it } from 'vitest';
import { mapAbove, panelRest, raisedScroll } from './panelRest';

describe('the panel of the Briefing at rest', () => {
  it('ends between two tiles, with the edge of the next one in sight', () => {
    expect(panelRest(700, [80, 200, 320, 520], 600)).toBe(346);
  });
  it('takes the largest number of whole tiles that fits', () => {
    expect(panelRest(700, [80, 300, 378, 410], 900)).toBe(404);
  });
  it('is as high as its content when all of it fits', () => {
    expect(panelRest(700, [80, 200], 216)).toBe(216);
  });
  it('one tall tile is cut rather than hide the map or show nothing but the numbers', () => {
    expect(panelRest(700, [80, 700], 716)).toBe(406);
  });
  it('always leaves the map more than two fifths of the screen', () => {
    for (const room of [420, 500, 700, 840]) expect(panelRest(room, [90, 210, 330, 480], 700)).toBeLessThanOrEqual(room * 0.58 + 1);
  });
});

describe('a block above the numbers', () => {
  it('takes its room from the map, so the numbers stay where they are', () => {
    for (const lead of [0, 60, 121]) expect(mapAbove(340, lead) + lead).toBe(340);
  });
  it('never takes the whole map', () => {
    expect(mapAbove(240, 300)).toBe(120);
  });
});

describe('a tap on the grip', () => {
  it('keeps a strip of map, and goes no further than the content', () => {
    expect(raisedScroll(400, 700, 900)).toBe(228);
    expect(raisedScroll(400, 700, 100)).toBe(100);
  });
  it('does nothing when there is nothing more to see', () => {
    expect(raisedScroll(300, 700, 0)).toBe(0);
  });
});
