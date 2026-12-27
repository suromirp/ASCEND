import { describe, expect, it } from 'vitest';
import { brouterTurns, mapTurnHints, turnsUrl } from './brouter';

// Made up, in the sea; the shape is the one BRouter gives with turnInstructionMode=2.
const answer = (voicehints: unknown) => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: { voicehints }, geometry: { type: 'LineString', coordinates: [[4, 54, 1], [4.001, 54, 1], [4.001, 54.001, 1], [4, 54.001, 1]] } }],
});

describe('mapTurnHints', () => {
  it('reads place, kind, side and angle', () => {
    expect(mapTurnHints(answer([[1, 2, 0, 111, -90], [2, 9, 0, 65, 20]]), 4)).toEqual([
      { at: 1, kind: 'turn', side: 'left', angle: -90 },
      { at: 2, kind: 'keep', side: 'right', angle: 20 },
    ]);
  });
  it('reads how far you go round a roundabout as the way you leave it', () => {
    const angles = [-85, -175, -270, -355, 90].map((round) => mapTurnHints(answer([[1, 13, 1, 50, round]]), 4)![0].angle);
    expect(angles).toEqual([95, 5, -90, -175, -90]);
  });
  it('stays silent for a kind it does not know', () => {
    expect(mapTurnHints(answer([[1, 99, 0, 1, 0]]), 4)).toEqual([]);
  });
  it('refuses an answer without hints or with a place outside the line', () => {
    expect(mapTurnHints(answer(undefined), 4)).toBeUndefined();
    expect(mapTurnHints(answer([[4, 2, 0, 1, -90]]), 4)).toBeUndefined();
    expect(mapTurnHints(answer(['x']), 4)).toBeUndefined();
    expect(mapTurnHints(null, 4)).toBeUndefined();
  });
});

const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('brouterTurns', () => {
  const vias = [{ lat: 54, lon: 4 }, { lat: 54.001, lon: 4 }];
  it('asks for the turns, keeps avoided places, and follows the points exactly', () => {
    const url = turnsUrl(vias, [{ lat: 54, lon: 4.5, radiusM: 50 }]);
    expect(url).toContain('profile:turnInstructionMode=2');
    expect(url).toContain('nogos=');
    expect(url).not.toContain('correctMisplacedViaPoints');
  });
  it('gives the line with its turns', async () => {
    const found = await brouterTurns(vias, { fetchImpl: reply(JSON.stringify(answer([[1, 5, 0, 1, 90]]))) });
    expect(found.ok && found.line.hints).toHaveLength(1);
  });
  it('tells a crowded service from one that has no turns', async () => {
    const refusals: [string, number][] = [['operation killed by thread-priority-watchdog after 1 seconds', 400], ['no', 500]];
    for (const [body, status] of refusals) expect(await brouterTurns(vias, { fetchImpl: reply(body, status) })).toEqual({ ok: false, reason: 'busy' });
    expect(await brouterTurns(vias, { fetchImpl: reply('Forbidden', 403) })).toEqual({ ok: false, reason: 'busy', shut: true });
    expect(await brouterTurns(vias, { fetchImpl: (async () => { throw new TypeError('no answer'); }) as unknown as typeof fetch })).toEqual({ ok: false, reason: 'busy' });
    const none = { ok: false, reason: 'none' };
    expect(await brouterTurns(vias, { fetchImpl: reply('via1-position not mapped in existing datafile', 400) })).toEqual(none);
    expect(await brouterTurns(vias, { fetchImpl: reply('no') })).toEqual(none);
    expect(await brouterTurns([vias[0]])).toEqual(none);
  });
});
