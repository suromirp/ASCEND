import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../models/route';
import type { PlaceAdvice } from './placeAdvice';
import { proposalNotes } from './routePlanner';
import { routeSheetParts } from './routeSheet';
import { ADVICE_TEXT, adviceLineView, adviceLoopState, advisedPlaceKey, adviceSpot, anotherRows, showsLoop, spotRowText, splitLoopNotes, type AnotherInput } from './placeAdviceUi';

const target: RouteTarget = { distanceKm: 10, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 10_000, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive: PlaceAdvice = { kind: 'advice', stand: 'drive', rule: '0', spot, reason: 'Reden.' };
const home: PlaceAdvice = { kind: 'advice', stand: 'home', rule: 'A', indoor: { main: 'treadmill', alternative: 'stairmaster', mainKey: 'run_treadmill_incline' }, miss: 'Gemis.', reason: 'Reden.' };

describe('de adviesregel in de Briefing', () => {
  it('rijden waard: de hoofdzin met de plek, het gemis en de reden achter de i', () => {
    const v = adviceLineView(drive)!;
    expect(v.line).toContain('Heuveltop Zandrug');
    expect(v.line).toContain('20 minuten rijden');
    expect(v.reason).toBe('Reden.');
    expect(v.searching).toBe(false);
  });
  it('doe het hier: de getallen staan in de regel en in de reden', () => {
    const v = adviceLineView({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })!;
    expect(v.line).toBe('Doe het hier: je lus haalt 280 van je 300 hoogtemeters.');
    expect(v.reason).toContain('280 van de 300');
  });
  it('zoeken: de zoektekst op een vaste hoogte, zonder i', () => {
    const v = adviceLineView({ kind: 'none', cause: 'searching' })!;
    expect(v.searching).toBe(true);
    expect(v.reason).toBeUndefined();
  });
  it('geen advies bij vlak, zonder start, zonder kaart of zonder hoogte: de bestaande standen', () => {
    for (const cause of ['flat', 'start', 'terrain', 'height'] as const) expect(adviceLineView({ kind: 'none', cause })).toBeUndefined();
    expect(adviceLineView(undefined)).toBeUndefined();
  });
  it('een eigen keuze: de regel zegt dat en volgt het advies niet meer', () => {
    expect(adviceLineView(drive, { label: 'Hardlopen, buiten op een heuvel' })).toEqual({ line: 'Je koos zelf: Hardlopen, buiten op een heuvel.', searching: false });
  });
  it('binnen is de lus niet op de hoofdpagina, tenzij je zelf buiten koos', () => {
    expect(showsLoop(home, false)).toBe(false);
    expect(showsLoop(home, true)).toBe(true);
    expect(showsLoop(drive, false)).toBe(true);
    expect(showsLoop(undefined, false)).toBe(true);
  });
  it('de geadviseerde manier en de plek uit het advies', () => {
    expect(advisedPlaceKey(home, 'run_outdoor_hill')).toBe('run_treadmill_incline');
    expect(advisedPlaceKey(drive, 'run_outdoor_hill')).toBe('run_outdoor_hill');
    expect(advisedPlaceKey({ kind: 'none', cause: 'fits', ascentM: 1, askedM: 1 }, 'x')).toBeUndefined();
    expect(adviceSpot(drive)).toMatchObject({ name: 'Heuveltop Zandrug', lat: 52, lon: 5 });
    expect(spotRowText(adviceSpot(drive)!)).toBe('Heuveltop Zandrug, 20 minuten rijden');
  });
});

describe('de stand van de lus voor de regel', () => {
  it('zoeken, gevonden, kaart ontbrak en geen lus', () => {
    expect(adviceLoopState({ stage: 'searching', okCount: 0 })).toEqual({ status: 'searching' });
    expect(adviceLoopState({ stage: 'plans', okCount: 1, ascentM: 120 })).toEqual({ status: 'found', ascentM: 120 });
    expect(adviceLoopState({ stage: 'plans', okCount: 1, mapMissing: true })).toEqual({ status: 'failed' });
    expect(adviceLoopState({ stage: 'plans', okCount: 0 })).toBeUndefined();
    expect(adviceLoopState({ stage: 'timeout', okCount: 0 })).toBeUndefined();
    expect(adviceLoopState({ stage: 'ask', okCount: 0 })).toBeUndefined();
  });
});

describe('amber blijft voor veiligheid en een niet gehaald doel', () => {
  it('een grote weg staat altijd in amber, een stuk heen en terug is gedempt', () => {
    const p = loop({ bigRoadM: 900, deadEnds: 1 });
    const notes = proposalNotes(p, target);
    const split = splitLoopNotes(p, target, notes);
    expect(split.amber[0]).toMatch(/^Langs een grote weg/);
    expect(split.amber.join(' ')).not.toContain('heen en terug');
    expect(split.quiet.join(' ')).toContain('heen en terug');
  });
  it('een niet gehaald doel staat er niet dubbel als de adviesregel het al zegt', () => {
    const p = loop({ ascentM: 60, notice: 'Deze lus stijgt 60 m; de training vraagt 200 m.' });
    const notes = proposalNotes(p, target);
    expect(splitLoopNotes(p, target, notes).amber).toEqual(['Deze lus stijgt 60 m; de training vraagt 200 m.']);
    expect(splitLoopNotes(p, target, notes, { covered: true }).amber).toEqual([]);
  });
  it('hoogstens twee amberregels, de grote weg valt nooit weg', () => {
    const p = loop({ ascentM: 60, distanceM: 8_000, bigRoadM: 900, notice: 'Deze lus stijgt 60 m; de training vraagt 200 m.' });
    const notes = proposalNotes(p, target);
    expect(splitLoopNotes(p, target, notes).amber).toHaveLength(2);
    const reserved = splitLoopNotes(p, target, notes, { reserved: 1 }).amber;
    expect(reserved).toHaveLength(1);
    expect(reserved[0]).toMatch(/^Langs een grote weg/);
  });
});

describe('Anders kiezen: de rijen in vaste volgorde', () => {
  const all: AnotherInput = { manyPlaces: true, start: true, loopForm: true, priority: true, plus: true, otherLoop: true, adjust: true, gpx: true, deviates: true };
  it('alles wat past, van groot naar klein', () => {
    expect(anotherRows(all)).toEqual(['place', 'start', 'loopForm', 'priority', 'plus', 'otherLoop', 'adjust', 'gpx', 'back']);
  });
  it('een rij die niet past staat er niet', () => {
    expect(anotherRows({ ...all, manyPlaces: false, priority: false, plus: false, gpx: false, deviates: false })).toEqual(['start', 'loopForm', 'otherLoop', 'adjust']);
    expect(anotherRows({ manyPlaces: false, start: false, loopForm: false, priority: false, plus: false, otherLoop: false, adjust: false, gpx: false, deviates: false })).toEqual([]);
  });
  it('de woorden zijn vast', () => {
    expect(ADVICE_TEXT.another).toBe('Anders kiezen');
    expect(ADVICE_TEXT.back).toBe('Terug naar het advies');
  });
});

describe('het routeblad met advies eerst', () => {
  it('de regel, de kaart, de hoofdknop, Anders kiezen en de bronnen; de rijen met lussen zijn weg', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false, priority: true, plus: true, adviceFirst: true })).toEqual(['advice', 'map', 'chosen', 'another', 'sources']);
  });
  it('de kaart van de omgeving ontbrak: de amberregel erbij', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false, mapMissing: true, adviceFirst: true })).toEqual(['advice', 'mapMissing', 'map', 'chosen', 'another', 'sources']);
  });
  it('geen enkele lus: de rijen als tekst met reden en Opnieuw zoeken', () => {
    expect(routeSheetParts('plans', { anyOk: false, anyFailed: true, adviceFirst: true })).toEqual(['advice', 'map', 'loops', 'another', 'retry', 'sources']);
  });
  it('zonder advies eerst blijft alles zoals het was', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false })).toEqual(['map', 'loops', 'chosen', 'adjust', 'found', 'sources']);
  });
});
