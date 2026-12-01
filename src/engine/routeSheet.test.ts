import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../models/route';
import { proposalNotes } from './routePlanner';
import { offsetPoint } from './routeGeometry';
import { ROUTE_MAP_HEIGHT, loopFallback, loopIsClean, loopMark, loopTooFar, noLoopLine, repeatPercent, loopLines, mapFallbackLine, pickTransition, routeOutcomeLine, routeSheetParts, routeSheetStage, type StageInput } from './routeSheet';
import { SAVE_HINT, SEND_HINT } from './routeSend';

const base: StageInput = { hasPlace: true, consent: true, asked: true, savedKnown: true, search: { kind: 'plans' } };
const target: RouteTarget = { distanceKm: 10, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 10_000, ascentM: 210, repeatedShare: 0, hills: 2, ...over });

describe('het blad Route: de stand', () => {
  it('eerste keer (nog geen keuze voor het startpunt): de bestaande eerste vraag', () => {
    expect(routeSheetStage({ ...base, asked: false })).toBe('first-question');
    // Nog geen ja: ook de eerste vraag, nooit zoeken.
    expect(routeSheetStage({ ...base, consent: false, asked: false })).toBe('first-question');
  });
  it('zolang de toestemming of het startpunt gelezen wordt: lezen, geen zoektocht', () => {
    expect(routeSheetStage({ ...base, consent: undefined, asked: false })).toBe('reading');
    expect(routeSheetStage({ ...base, savedKnown: false })).toBe('reading');
  });
  it('geen plaats: de bestaande regel, voor al het andere', () => {
    expect(routeSheetStage({ ...base, hasPlace: false, consent: undefined })).toBe('no-place');
  });
  it('geen netwerk of een routeplanner die te laat is: een eigen stand', () => {
    expect(routeSheetStage({ ...base, search: { kind: 'offline' } })).toBe('offline');
    expect(routeSheetStage({ ...base, search: { kind: 'timeout' } })).toBe('timeout');
    expect(routeSheetStage({ ...base, search: 'busy' })).toBe('searching');
  });
});

describe('het blad Route: de volgorde', () => {
  it('de kaart bovenaan, dan de lussen als rijen, dan de hoofdknop direct eronder (Pathfinder)', () => {
    const parts = routeSheetParts('plans', { anyOk: true, anyFailed: false });
    expect(parts.slice(0, 3)).toEqual(['map', 'loops', 'chosen']);
    expect(parts).not.toContain('retry');
    expect(parts.at(-1)).toBe('sources');
  });
  it('een lus die mislukte: Opnieuw zoeken, onder de rijen', () => {
    const parts = routeSheetParts('plans', { anyOk: true, anyFailed: true });
    expect(parts.indexOf('retry')).toBeGreaterThan(parts.indexOf('loops'));
  });
  it('geen enkele lus: de kaart met je start en de rijen als tekst, geen gekozen lus', () => {
    expect(routeSheetParts('plans', { anyOk: false, anyFailed: true })).toEqual(['map', 'loops', 'found', 'retry', 'sources']);
  });
  it('geen netwerk of planner te laat: alleen het vak op de plek van de kaart (met Opnieuw zoeken)', () => {
    expect(routeSheetParts('offline')).toEqual(['failure']);
    expect(routeSheetParts('timeout')).toEqual(['failure']);
  });
  it('zoeken: alleen de zoekstand, met dezelfde vaste hoogte als de kaart', () => {
    expect(routeSheetParts('searching')).toEqual(['searching']);
    expect(ROUTE_MAP_HEIGHT).toMatch(/^clamp\(\d+px, \d+vh, 340px\)$/);
  });
  it('eerste keer en lezen: geen kaart', () => {
    expect(routeSheetParts('first-question')).toEqual([]);
    expect(routeSheetParts('reading')).toEqual([]);
  });
});

describe('het blad Route: kaart kan niet tekenen', () => {
  it('zegt het en wijst naar de lussen als tekst', () => {
    expect(mapFallbackLine('unsupported', true)).toBe('Deze telefoon kan de kaart niet tekenen. De lussen staan hieronder.');
    expect(mapFallbackLine('failed', true)).toBe('De kaart kon niet laden. De lussen staan hieronder.');
    expect(mapFallbackLine('failed', false)).toBe('De kaart kon niet laden.');
  });
});

describe('het blad Route: meldingen in amber', () => {
  it('een Rondje buiten de band zegt het als getal, niet als regel', () => {
    const p = loop({ distanceM: 8_500 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual([]);
    expect(info).toEqual([]);
    expect(loopMark(p, target)).toEqual({ kind: 'length', text: '\u22121,5 km' });
  });
  it('een te korte lus zegt dat in een eigen regel als melding (Heen en weer)', () => {
    const p = loop({ style: 'simple', distanceM: 8_500 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual(['8,5 km, korter dan de 10 km van je training.']);
    expect(info).toEqual([]);
  });
  it('te weinig hoogtemeters: de melding van de lus zelf', () => {
    const p = loop({ ascentM: 60, notice: 'Deze lus stijgt 60 m; de training vraagt 200 m.' });
    const { warn } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual(['Deze lus stijgt 60 m; de training vraagt 200 m.']);
  });
  it('dubbel lopen is bij Rondje geen zin meer: een getal naast de afstand', () => {
    const p = loop({ repeatedShare: 0.3, distanceM: 9_600 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual([]);
    expect(info).not.toContain('Een deel loop je twee keer.');
  });
});

// I-261 stap 5: bij een Rondje één getal naast de afstand, en Heen en weer als er geen schone lus is.
describe('het getal bij een Rondje', () => {
  // Een lijn langs punten, elke 20 m een punt (nagemaakt, nergens in het echt).
  const S = { lat: 50, lon: 5 };
  const walk = (legs: [number, number][]) => {
    const pts = [S];
    for (const [deg, m] of legs) {
      const from = pts[pts.length - 1];
      for (let d = 20; d <= m; d += 20) pts.push(offsetPoint(from, deg, d));
    }
    return pts;
  };
  // Een vierkant van 4 km met halverwege een stuk van 600 m heen en terug: de tweede keer, 600 van 5200 m, is dubbel.
  const square = walk([[0, 1000], [270, 600], [90, 600], [90, 1000], [180, 1000], [270, 1000]]);
  const ring = (over: Partial<RouteProposal>) => loop({ points: square, distanceM: 5_200, ...over });
  const near = { distanceKm: 5.2, ascentM: 0 };

  it('dubbel buiten de aanloop: het aandeel als getal, en het gaat voor de lengte', () => {
    const p = ring({});
    expect(repeatPercent(p)).toBeGreaterThanOrEqual(10);
    expect(repeatPercent(p)).toBeLessThanOrEqual(16);
    expect(loopMark(p, near)).toEqual({ kind: 'repeat', text: `${repeatPercent(p)}% dubbel` });
    expect(loopMark(p, { ...near, distanceKm: 6 })?.kind).toBe('repeat');
    // Geen zin erbij.
    expect(proposalNotes(p, near)).toEqual([]);
  });

  it('niet schoon bij 10 procent, wel bij de instelling 20: de knop Heen en weer volgt de instelling', () => {
    const p = ring({});
    expect(loopIsClean(p, near)).toBe(false);
    expect(loopFallback(p, near, true)).toEqual({});
    expect(loopFallback(p, near, false)).toBeUndefined();
    expect(loopIsClean(p, { ...near, loopRepeat: 0.2 })).toBe(true);
    expect(loopFallback(p, { ...near, loopRepeat: 0.2 }, true)).toBeUndefined();
    // Een tak telt ook als niet schoon.
    expect(loopIsClean(loop({ deadEnds: 1 }), target)).toBe(false);
  });

  it('schoon maar 18 procent te lang, niets beters: "+1,0 km" bij 5,5 km, geen zin, geen knop', () => {
    const p = loop({ distanceM: 6_490 });
    const t = { distanceKm: 5.5, ascentM: 0 };
    expect(loopMark(p, t)).toEqual({ kind: 'length', text: '+1,0 km' });
    expect(proposalNotes(p, t)).toEqual([]);
    expect(loopFallback(p, t, true)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 4_600 }), t)?.text).toBe('\u22120,9 km');
  });

  it('binnen de band geen getal; de band volgt de instelling', () => {
    const t = { distanceKm: 10, ascentM: 0 };
    expect(loopMark(loop({ distanceM: 9_200 }), t)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 9_200 }), { ...t, loopBand: 0.05 })?.text).toBe('\u22120,8 km');
    expect(loopMark(loop({ distanceM: 8_700 }), { ...t, loopBand: 0.15 })).toBeUndefined();
  });

  it('meer dan 25 procent naast de afstand: de regel en Heen en weer', () => {
    const t = { distanceKm: 10, ascentM: 0 };
    const p = loop({ distanceM: 7_000 });
    expect(loopTooFar(p, t)).toBe(true);
    expect(loopFallback(p, t, true)).toEqual({ line: 'Hier ligt geen rondje van 10 km.' });
    expect(noLoopLine({ distanceKm: 7.5 })).toBe('Hier ligt geen rondje van 7,5 km.');
  });

  it('één weg (dijk): een lijn die voor de helft of meer heen en terug is geeft de regel en Heen en weer', () => {
    const dike = walk([[0, 2000], [180, 2000]]);
    const p = loop({ points: dike, distanceM: 4_000 });
    const t = { distanceKm: 4, ascentM: 0 };
    // De tweede keer telt: heen en terug is bijna de helft.
    expect(repeatPercent(p)).toBeGreaterThan(40);
    expect(loopFallback(p, t, true)).toEqual({ line: 'Hier ligt geen rondje van 4 km.' });
  });

  it('Heen en weer en een wandeling: geen lengtegetal (de wandeling zegt het in tijd)', () => {
    expect(loopMark(loop({ style: 'simple', distanceM: 6_000 }), target)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 6_000 }), { ...target, minutes: 90 })).toBeUndefined();
    expect(loopFallback(loop({ style: 'simple', distanceM: 6_000 }), target, true)).toBeUndefined();
  });
});

describe('het blad Route: Beweging', () => {
  it('een andere lus kiezen beweegt 150 ms in Vol en staat in Rustig en Uit meteen goed', () => {
    expect(pickTransition('full')).toContain('150ms ease-out');
    expect(pickTransition('calm')).toBe('none');
    expect(pickTransition('off')).toBe('none');
  });
});

describe('het blad Route: onder de hoofdknop alleen de uitkomst', () => {
  it('voor een tik niets; de uitleg staat achter de i', () => {
    expect(routeOutcomeLine(true)).toBeUndefined();
    expect(routeOutcomeLine(false)).toBeUndefined();
  });
  it('na downloaden of opslaan alleen waar het bestand staat', () => {
    expect(routeOutcomeLine(false, { file: { ok: true, where: 'download', name: 'lus.gpx' } })).toEqual({ text: 'Gedownload als lus.gpx.', warn: false });
    expect(routeOutcomeLine(false, { file: { ok: true, where: 'folder', name: 'lus.gpx', label: 'Downloads' } })?.text).toBe('Opgeslagen als lus.gpx in Downloads.');
    for (const out of [routeOutcomeLine(false, { file: { ok: true, where: 'download', name: 'x.gpx' } }), routeOutcomeLine(true, { send: { kind: 'shared' } })]) {
      expect(out?.text).not.toContain(SAVE_HINT);
      expect(out?.text).not.toContain(SEND_HINT);
    }
  });
  it('een fout blijft een fout, in amber', () => {
    expect(routeOutcomeLine(false, { file: { ok: false } })).toEqual({ text: 'Opslaan lukte niet. Probeer het nog eens.', warn: true });
    expect(routeOutcomeLine(true, { send: { kind: 'unavailable' } })?.warn).toBe(true);
  });
});
