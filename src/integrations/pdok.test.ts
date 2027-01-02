import { describe, expect, it, vi } from 'vitest';
import { mapPdok, pdokReverseUrl, pdokSuggestUrl, searchPdok, streetAt } from './pdok';

const doc = (weergavenaam: unknown, type: unknown, centroide_ll: unknown = 'POINT(5.1234567 52.1234567)') => ({ weergavenaam, type, centroide_ll });
const answer = (docs: unknown[], collations: unknown[] = []) => ({ response: { numFound: docs.length, docs }, spellcheck: { suggestions: [], collations } });
const fetchOf = (...answers: unknown[]) => {
  const f = vi.fn<(url: string) => Promise<unknown>>();
  for (const a of answers) f.mockResolvedValueOnce({ ok: true, json: async () => a });
  return f;
};

describe('the addresses', () => {
  it('sends what you typed and nothing about you', () => {
    const url = new URL(pdokSuggestUrl(' Bergweg 1, Fopdorp '));
    expect(url.origin + url.pathname).toBe('https://api.pdok.nl/bzk/locatieserver/search/v3_1/suggest');
    expect([...url.searchParams.keys()].sort()).toEqual(['fl', 'fq', 'q', 'rows']);
    expect(url.searchParams.get('q')).toBe('Bergweg 1, Fopdorp');
  });
  it('a number asks for addresses, a name for towns and streets', () => {
    expect(new URL(pdokSuggestUrl('Bergweg 1')).searchParams.get('fq')).toBe('type:(adres OR postcode OR weg)');
    expect(new URL(pdokSuggestUrl('Bergweg')).searchParams.get('fq')).toBe('type:(woonplaats OR weg)');
  });
  it('the name of a tapped point: only that point', () => {
    expect([...new URL(pdokReverseUrl({ lat: 52.1, lon: 5.1 })).searchParams.keys()].sort()).toEqual(['distance', 'fl', 'lat', 'lon', 'rows', 'type']);
  });
});

describe('mapPdok', () => {
  it('an address, a street and a town, each with its own second line', () => {
    expect(mapPdok(answer([doc('Bergweg 1, 1234AB Fopdorp', 'adres'), doc('Bergweg, Fopdorp', 'weg'), doc('Fopdorp, Nepveen, Verzinstreek', 'woonplaats')])).found).toEqual([
      { name: 'Bergweg 1', lat: 52.12346, lon: 5.12346, kind: 'address', region: '1234 AB Fopdorp' },
      { name: 'Bergweg', lat: 52.12346, lon: 5.12346, kind: 'street', region: 'Fopdorp' },
      { name: 'Fopdorp', lat: 52.12346, lon: 5.12346, kind: 'place', region: 'Verzinstreek' },
    ]);
  });
  it('an odd row drops out, an odd answer throws', () => {
    expect(mapPdok(answer([null, doc(1, 'adres'), doc('Perceel', 'perceel'), doc('Bergweg', 'weg', 'nergens'), doc('', 'weg')])).found).toEqual([]);
    expect(() => mapPdok({})).toThrow();
    expect(() => mapPdok(null)).toThrow();
  });
});

describe('searchPdok', () => {
  const wrong = answer([], ['collation', { collationQuery: 'bergweg 1 fopdorp', hits: 1 }, 'collation', { collationQuery: 'berkweg 1 fopdorp', hits: 1 }]);
  it('a typing mistake: asks once more with the first correction', async () => {
    const f = fetchOf(wrong, answer([doc('Bergweg 1, 1234AB Fopdorp', 'adres')]));
    expect((await searchPdok('Bergwegg 1 fopdorp', { fetchImpl: f as unknown as typeof fetch }))[0].name).toBe('Bergweg 1');
    expect(new URL(f.mock.calls[1][0]).searchParams.get('q')).toBe('bergweg 1 fopdorp');
  });
  it('never a third time, and no second without a correction', async () => {
    const f = fetchOf(wrong, wrong);
    expect(await searchPdok('Xyzzy', { fetchImpl: f as unknown as typeof fetch })).toEqual([]);
    expect(f).toHaveBeenCalledTimes(2);
    const g = fetchOf(answer([]));
    expect(await searchPdok('Xyzzy', { fetchImpl: g as unknown as typeof fetch })).toEqual([]);
    expect(g).toHaveBeenCalledTimes(1);
  });
  it('an error is an error, not nothing found', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 503 }));
    await expect(searchPdok('Fopdorp', { fetchImpl: f as unknown as typeof fetch })).rejects.toThrow('503');
  });
  it('the street at a point, or nothing', async () => {
    expect((await streetAt({ lat: 52, lon: 5 }, { fetchImpl: fetchOf(answer([doc('Bergweg, Fopdorp', 'weg')])) as unknown as typeof fetch }))?.name).toBe('Bergweg');
    expect(await streetAt({ lat: 52, lon: 5 }, { fetchImpl: fetchOf(answer([])) as unknown as typeof fetch })).toBeUndefined();
  });
});
