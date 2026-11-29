// Je plekken in Instellingen: volgorde, waarde in de rij, de vraag bij Wissen en een nieuwe naam. Nagemaakte plekken.
import { describe, expect, it } from 'vitest';
import { cleanPlaceName, newPlaceCheck, newPlaceFromPin, newPlaceSaved, placesInOrder, routeRunLine, wipeQuestion } from './placesPage';
import type { Place } from '../models/place';

const p = (id: string, createdAt: string, home = false): Place => ({ id, name: `Plek ${id}`, lat: 52, lon: 5, source: 'search', createdAt, ...(home ? { home: true as const } : {}) });

describe('Je plekken', () => {
  it('Thuis bovenaan, daarna de recentste', () => {
    expect(placesInOrder([p('a', '2026-11-01'), p('h', '2026-10-01', true), p('c', '2026-11-09'), p('b', '2026-11-09')]).map((x) => x.id)).toEqual(['h', 'b', 'c', 'a']);
  });
  it('de vraag bij Wissen noemt de routes; bij Thuis waar de lus daarna begint', () => {
    expect(wipeQuestion(p('a', '2026-11-01'), [])).toBe('Plek a wissen? Je trainingen blijven staan.');
    expect(wipeQuestion(p('a', '2026-11-01'), [{ placeId: 'a' }, { placeId: 'b' }])).toBe('Plek a en de route erbij wissen? Je trainingen blijven staan.');
    expect(wipeQuestion({ id: 'h', name: 'Thuis', home: true }, [{ placeId: 'h' }, { placeId: 'h' }])).toBe('Thuis en de 2 routes erbij wissen? Je trainingen blijven staan. Je lus begint daarna waar je nu bent, tot je een nieuw Thuis kiest.');
  });
  it('een nieuwe naam: leeg telt niet, hoogstens 40 tekens', () => {
    expect(cleanPlaceName('   ')).toBeUndefined();
    expect(cleanPlaceName('  Bos   aan de  rand ')).toBe('Bos aan de rand');
    expect(cleanPlaceName('x'.repeat(60))?.length).toBe(40);
  });
  it('geen gedachtestreepjes', () => {
    expect(wipeQuestion({ id: 'h', name: 'Thuis', home: true }, [])).not.toMatch(/[–—]/);
  });
});

describe('Je plekken: routes', () => {
  const dm = (iso: string) => `dag ${iso.slice(8)}`;
  it('zegt wanneer een route gelopen is, uit de logs', () => {
    expect(routeRunLine([], dm)).toBe('Nog niet gelopen');
    expect(routeRunLine(['2026-03-02'], dm)).toBe('Gelopen op dag 02');
    expect(routeRunLine(['2026-03-02', '2026-03-10'], dm)).toBe('2 keer gelopen, laatst op dag 10');
  });
});

describe('Nieuwe plek', () => {
  const bos = { ...p('a', '2026-11-01'), name: 'Bos', lat: 52, lon: 5 };
  it('zonder pin of naam geen Bewaar plek', () => {
    expect(newPlaceCheck(undefined, 'Duin', [])).toEqual({ kind: 'wait' });
    expect(newPlaceCheck({ lat: 51, lon: 4 }, '   ', [])).toEqual({ kind: 'wait' });
    expect(newPlaceCheck({ lat: 51, lon: 4 }, '  Duin  rand ', [])).toEqual({ kind: 'ready', name: 'Duin rand' });
  });
  it('een pin binnen 300 m van een plek is die plek; verder weg mag het', () => {
    expect(newPlaceCheck({ lat: 52.001, lon: 5 }, 'Duin', [bos])).toEqual({ kind: 'near', line: 'Hier ligt al Bos.' });
    expect(newPlaceCheck({ lat: 52.01, lon: 5 }, 'Duin', [bos]).kind).toBe('ready');
  });
  it('de bron is de zoektocht als de pin op de treffer staat, anders de kaart; zonder kenmerken', () => {
    const hit = { lat: 51.123456, lon: 4.654321 };
    const onHit = newPlaceFromPin(hit, 'Duin', hit, '2026-11-29', 'place-1');
    expect(onHit).toEqual({ id: 'place-1', name: 'Duin', lat: 51.12346, lon: 4.65432, source: 'search', createdAt: '2026-11-29' });
    expect(newPlaceFromPin({ lat: 51.2, lon: 4.6 }, 'Duin', hit, '2026-11-29', 'place-1').source).toBe('map');
    expect(newPlaceFromPin({ lat: 51.2, lon: 4.6 }, 'Duin', undefined, '2026-11-29', 'place-1').source).toBe('map');
    expect(onHit.features).toBeUndefined();
  });
  it('de uitkomst op de pagina', () => {
    expect(newPlaceSaved('Duin')).toBe('Bewaard: Duin.');
  });
});
