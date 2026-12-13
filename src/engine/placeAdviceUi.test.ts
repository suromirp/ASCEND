import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../models/route';
import type { PlaceAdvice } from './placeAdvice';
import { proposalNotes } from './routePlanner';
import { routeSheetParts } from './routeSheet';
import { ADVICE_TEXT, adviceLineView, afterBackToAdvice, adviceNote, fellBackLine, loopFailures, usableAdvice, adviceLoopState, advisedPlaceKey, adviceSpot, anotherRows, nearbyAllowed, showsLoop, showsPlanning, spotRowText, splitLoopNotes, type AnotherInput } from './placeAdviceUi';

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
    expect(v.line).toBe('Doe het hier: je lus haalt 280 m, je training vraagt 300.');
    expect(v.reason).toContain('280 van de 300');
  });
  it('doe het hier met een lus die ruim genoeg haalt: dezelfde vorm', () => {
    expect(adviceLineView({ kind: 'none', cause: 'fits', ascentM: 400, askedM: 110 })!.line).toBe('Doe het hier: je lus haalt 400 m, je training vraagt 110.');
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

describe('herstel na de review: thuis, plekken, gemis', () => {
  it('thuisadvies zonder binnenmanier of met één manier loopt dood: dan geen advies', () => {
    expect(usableAdvice(home, ['run_outdoor_hill', 'run_treadmill_incline'])).toBe(home);
    expect(usableAdvice(home, ['run_treadmill_incline'])).toBeUndefined();
    expect(usableAdvice(home, ['run_outdoor_hill', 'x'])).toBeUndefined();
    expect(usableAdvice({ ...home, indoor: { main: 'treadmill', alternative: 'stairmaster' } } as PlaceAdvice, ['a', 'b'])).toBeUndefined();
    expect(usableAdvice(drive, ['a'])).toBe(drive);
  });
  it('de amberregel valt alleen weg als de regel zelf het niet halen noemt', () => {
    expect(adviceLineView(drive)!.coversGoal).toBeFalsy();
    expect(adviceLineView(home)!.coversGoal).toBeFalsy();
    expect(adviceLineView({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })!.coversGoal).toBe(true);
  });
  it('geen startpunt, kaart of hoogte: een stille zin boven de bestaande indeling', () => {
    expect(adviceNote({ kind: 'none', cause: 'start' })).toContain('Kies eerst waar je begint');
    expect(adviceNote({ kind: 'none', cause: 'terrain' })).toContain('geen advies over heuvels');
    expect(adviceNote({ kind: 'none', cause: 'height' })).toContain('Hoogte van de lus onbekend');
    expect(adviceNote({ kind: 'none', cause: 'flat' })).toBeUndefined();
    expect(adviceNote(drive)).toBeUndefined();
  });
  it('meer hoogtemeters dan de training vraagt is gedempt, geen amber', () => {
    const p = loop({ ascentM: 400 });
    const t: RouteTarget = { distanceKm: 10, ascentM: 110 };
    const r = splitLoopNotes(p, t, proposalNotes(p, t));
    expect(r.amber.join(' ')).not.toContain('hoogtemeters');
    expect(r.quiet.join(' ')).toContain('400 hoogtemeters');
  });
  it('één foutregel als de planner niet antwoordde, per lus als er antwoord was zonder lus', () => {
    const lines = loopFailures({ simple: { ok: false, reason: 'nothing' }, adventure: { ok: false, reason: 'timeout' } } as never, ['simple', 'adventure'], false);
    expect(lines).toEqual([{ text: 'De routeplanner antwoordde niet op tijd.' }]);
    const both = loopFailures({ simple: { ok: false, reason: 'nothing' }, adventure: { ok: false, reason: 'nothing' } } as never, ['simple', 'adventure'], true);
    expect(both.map((l) => l.style)).toEqual(['simple', 'adventure']);
    expect(both[0].text).toBe('Geen pad gevonden vanaf je plek.');
  });
  it('een route zonder hoogte is een uitkomst van het zoeken: per lus, met zijn eigen zin (I-183)', () => {
    const lines = loopFailures({ simple: { ok: false, reason: 'noElevation' }, adventure: { ok: false, reason: 'nothing' } } as never, ['simple', 'adventure'], false);
    expect(lines.map((l) => l.style)).toEqual(['simple', 'adventure']);
    expect(lines[0].text).toBe('De route geeft geen hoogte door, dus de app vindt geen helling.');
  });
  it('viel de eerste lus weg, dan zegt de regel het; anders niets', () => {
    const names = { simple: 'Heen en weer', adventure: 'Rondje' };
    expect(fellBackLine('simple', 'adventure', false, names)).toBe('Heen en weer lukte niet, dit is een Rondje.');
    expect(fellBackLine('simple', 'simple', true, names)).toBeUndefined();
    expect(fellBackLine('simple', 'adventure', true, names)).toBeUndefined();
    expect(fellBackLine('simple', undefined, false, names)).toBeUndefined();
  });
});

describe('terug naar het advies in de Briefing (I-196)', () => {
  it('gelukt: niets terug te zetten', () => {
    expect(afterBackToAdvice(true, 'run_treadmill')).toEqual({ failed: false });
  });
  it('mislukt: je keuze komt terug, tenzij je intussen iets anders koos', () => {
    const out = afterBackToAdvice(false, 'run_treadmill');
    expect(out.failed).toBe(true);
    if (!out.failed) return;
    expect(out.restore(undefined)).toBe('run_treadmill');
    expect(out.restore('run_walk')).toBe('run_walk');
  });
});

describe('plekken in de buurt volgen het advies (I-222)', () => {
  it('niet bij advies thuis of een plek die past, wel bij rijden, dichterbij, zoeken of zonder advies', () => {
    expect(nearbyAllowed(home)).toBe(false);
    expect(nearbyAllowed({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })).toBe(false);
    expect(nearbyAllowed(drive)).toBe(true);
    expect(nearbyAllowed({ ...drive, stand: 'nearer' })).toBe(true);
    expect(nearbyAllowed({ kind: 'none', cause: 'searching' })).toBe(true);
    expect(nearbyAllowed(undefined)).toBe(true);
  });
  it('de Briefing geeft het blad Andere plek geen lijst als het advies dat niet toestaat', async () => {
    const src = (await import('../components/TrainingBriefing.tsx?raw')).default as string;
    expect(src).toMatch(/const model = nearbyAllowed\(advice\)[^;]*nearby: undefined/);
  });
});

describe('uitslag zonder planningszinnen (I-412)', () => {
  it('een gedane training toont geen planningszinnen, een geplande wel', () => {
    expect(showsPlanning('done')).toBe(false);
    expect(showsPlanning('watch')).toBe(true);
    expect(showsPlanning('manual')).toBe(true);
  });
  it('de Briefing zet de binnen-zin, Anders kiezen, de adviesregel en de band-tip achter de uitslagstand', async () => {
    const src = (await import('../components/TrainingBriefing.tsx?raw')).default as string;
    expect(src).toContain("const resultMode = !showsPlanning(view.stand.kind);");
    expect(src).toMatch(/const indoorNote = !resultMode &&/);
    expect(src).toMatch(/const canAnother = !resultMode &&/);
    expect(src).toMatch(/\{!resultMode && view\.map\.kind !== 'route' && adviceLine && <PlaceAdviceLine/);
    expect(src).toMatch(/const bandHint = resultMode \? undefined :/);
  });
  it('een geplande training zonder lus buiten houdt de binnen-zin', async () => {
    const src = (await import('../components/TrainingBriefing.tsx?raw')).default as string;
    expect(src).toMatch(/const indoorNote = !resultMode && !ownKey && !advice && !adviceLine && !showSaved && view\.map\.kind !== 'route'/);
    expect(ADVICE_TEXT.indoorDefault).toBe('Je doet dit nu binnen. Wil je buiten, kies dat via Anders kiezen.');
  });
});
