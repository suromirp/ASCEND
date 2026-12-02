import { describe, expect, it } from 'vitest';
import { WARMUPS } from '../data/strengthWarmup';
import { warmupArt } from './warmupArt';

const moves = WARMUPS.flatMap((w) => w.blocks.flatMap((b) => b.slots.flatMap((s) => s.moves)));

describe('videolinks bij het blad Opwarmen', () => {
  it('elke videoUrl is een geldige youtube.com/watch- of youtu.be-link', () => {
    const withVideo = moves.filter((m) => m.videoUrl);
    expect(withVideo.length).toBeGreaterThan(0);
    for (const m of withVideo) expect(m.videoUrl, m.id).toMatch(/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[A-Za-z0-9_-]{11}$/);
  });
});

describe('plaatjes bij het blad Opwarmen', () => {
  it('elke opwarmbeweging heeft een tekening of een spierkaart', () => {
    expect(moves.length).toBeGreaterThanOrEqual(18);
    for (const m of moves) expect(warmupArt(m), m.id).toBeDefined();
  });

  it('een beweging die naar een oefening wijst, wijst naar een bestaande oefening met tekening', () => {
    const linked = moves.filter((m) => m.art);
    expect(linked.length).toBeGreaterThan(0);
    for (const m of linked) {
      const a = warmupArt(m);
      expect(a?.kind, m.id).toBe('oefening');
      expect(a && a.kind === 'oefening' && a.drawing, m.id).toBe(true);
    }
  });

  it('een beweging heeft er maar een van de twee, en een eigen spierkaart heeft een hoofdspier', () => {
    for (const m of moves) {
      expect(!!m.art !== !!m.muscles, m.id).toBe(true);
      if (m.muscles) expect(m.muscles.primary.length, m.id).toBeGreaterThan(0);
    }
  });
});
