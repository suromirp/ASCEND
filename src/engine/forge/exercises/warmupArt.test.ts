import { describe, expect, it } from 'vitest';
import { WARMUPS } from '../../../data/strengthWarmup';
import { warmupArt } from './warmupArt';

const moves = WARMUPS.flatMap((w) => w.blocks.flatMap((b) => b.slots.flatMap((s) => s.moves)));

describe('video links at the sheet Opwarmen', () => {
  it('every videoUrl is a valid youtube.com/watch or youtu.be link', () => {
    const withVideo = moves.filter((m) => m.videoUrl);
    expect(withVideo.length).toBeGreaterThan(0);
    for (const m of withVideo) expect(m.videoUrl, m.id).toMatch(/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[A-Za-z0-9_-]{11}$/);
  });
});

describe('pictures at the sheet Opwarmen', () => {
  it('every warm-up movement has a drawing or a muscle map', () => {
    expect(moves.length).toBeGreaterThanOrEqual(18);
    for (const m of moves) expect(warmupArt(m), m.id).toBeDefined();
  });

  it('a movement that points to an exercise points to an existing exercise with a drawing', () => {
    const linked = moves.filter((m) => m.art);
    expect(linked.length).toBeGreaterThan(0);
    for (const m of linked) {
      const a = warmupArt(m);
      expect(a?.kind, m.id).toBe('oefening');
      expect(a && a.kind === 'oefening' && a.drawing, m.id).toBe(true);
    }
  });

  it('a movement has only one of the two, and an own muscle map has a main muscle', () => {
    for (const m of moves) {
      expect(!!m.art !== !!m.muscles, m.id).toBe(true);
      if (m.muscles) expect(m.muscles.primary.length, m.id).toBeGreaterThan(0);
    }
  });
});
