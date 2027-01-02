// Your places in settings: order, row value, delete question and rename. Made-up places.
import { describe, expect, it } from 'vitest';
import { cleanPlaceName, newPlaceSaved, placesInOrder, routeRunLine, wipeQuestion } from './placesPage';
import type { Place } from '../../models/place';

const p = (id: string, createdAt: string, home = false): Place => ({ id, name: `Plek ${id}`, lat: 52, lon: 5, source: 'search', createdAt, ...(home ? { home: true as const } : {}) });

describe('Je plekken', () => {
  it('Thuis at the top, then the most recent', () => {
    expect(placesInOrder([p('a', '2026-11-01'), p('h', '2026-10-01', true), p('c', '2026-11-09'), p('b', '2026-11-09')]).map((x) => x.id)).toEqual(['h', 'b', 'c', 'a']);
  });
  it('the question at Wissen names the routes; for Thuis where the loop then begins', () => {
    expect(wipeQuestion(p('a', '2026-11-01'), [])).toBe('Plek a wissen? Je trainingen blijven staan.');
    expect(wipeQuestion(p('a', '2026-11-01'), [{ placeId: 'a' }, { placeId: 'b' }])).toBe('Plek a en de route erbij wissen? Je trainingen blijven staan.');
    expect(wipeQuestion({ id: 'h', name: 'Thuis', home: true }, [{ placeId: 'h' }, { placeId: 'h' }])).toBe('Thuis en de 2 routes erbij wissen? Je trainingen blijven staan. Je route begint daarna waar je nu bent, tot je een nieuw Thuis kiest.');
  });
  it('a new name: empty does not count, at most 40 characters', () => {
    expect(cleanPlaceName('   ')).toBeUndefined();
    expect(cleanPlaceName('  Bos   aan de  rand ')).toBe('Bos aan de rand');
    expect(cleanPlaceName('x'.repeat(60))?.length).toBe(40);
  });
  it('no em dashes', () => {
    expect(wipeQuestion({ id: 'h', name: 'Thuis', home: true }, [])).not.toMatch(/[–—]/);
  });
});

describe('Je plekken: routes', () => {
  const dm = (iso: string) => `dag ${iso.slice(8)}`;
  it('says when a route was walked, from the logs', () => {
    expect(routeRunLine([], dm)).toBe('Nog niet gelopen');
    expect(routeRunLine(['2026-03-02'], dm)).toBe('Gelopen op dag 02');
    expect(routeRunLine(['2026-03-02', '2026-03-10'], dm)).toBe('2 keer gelopen, laatst op dag 10');
  });
});

describe('Nieuwe plek', () => {
  it('the outcome on the page', () => {
    expect(newPlaceSaved('Duin')).toBe('Bewaard: Duin.');
  });
});
