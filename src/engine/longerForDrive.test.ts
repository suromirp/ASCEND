// Het voorstel Maak hem langer en rijd (I-185). Alles is nagemaakt.
import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog } from '../models/training';
import type { PlaceAdvice } from './placeAdvice';
import { applyPlanChangeItems, staleItems } from './proposalEngine';
import { deriveSessionStatus } from './sessionStatus';
import { LONGER_DECLINES_MAX, longerForDriveOffer, longerForDriveProposal, longerForDriveText, longerOfferId, parseLongerDeclines, resolveLongerForDrive, withLongerDecline, type LongerForDriveInput } from './longerForDrive';

const SPOT = { name: 'Nepberg ver', minutes: 30 } as NonNullable<Extract<PlaceAdvice, { kind: 'advice' }>['pays']>['spot'];
const ADVICE = { kind: 'advice', stand: 'home', rule: '0', reason: 'x', pays: { minutes: 90, spot: SPOT } } as unknown as PlaceAdvice;
const SESSION = { id: 'ps_1', templateId: 'tpl_mountain_hike', scheduledDate: '2026-12-05', weekStartDate: '2026-11-30', status: 'planned' } as PlannedSession;

function input(over: Partial<LongerForDriveInput> = {}): LongerForDriveInput {
  return { advice: ADVICE, session: SESSION, minutes: 60, today: '2026-12-01', logs: [], setting: undefined, driveFactor: undefined, declined: undefined, ...over };
}

describe('longerForDriveOffer', () => {
  it('regel 0 met een lengte die loont: het voorstel, met de getallen', () => {
    expect(longerForDriveOffer(input())).toEqual({ id: longerOfferId('ps_1'), sessionId: 'ps_1', date: '2026-12-05', fromMinutes: 60, toMinutes: 90, spot: SPOT, factor: 3 });
  });
  it('niet bij een andere regel, zonder getal, zonder sessie of bij Uit', () => {
    expect(longerForDriveOffer(input({ advice: { ...ADVICE, rule: 'D' } as PlaceAdvice }))).toBeUndefined();
    expect(longerForDriveOffer(input({ advice: { ...ADVICE, pays: undefined } as PlaceAdvice }))).toBeUndefined();
    expect(longerForDriveOffer(input({ advice: { kind: 'none', cause: 'flat' } }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: undefined }))).toBeUndefined();
    expect(longerForDriveOffer(input({ setting: 'off' }))).toBeUndefined();
    expect(longerForDriveOffer(input({ driveFactor: 'never' }))).toBeUndefined();
  });
  it('niet als de training al gedaan, overgeslagen, voorbij of door jou op lengte gezet is', () => {
    expect(longerForDriveOffer(input({ logs: [{ id: 'l', plannedSessionId: 'ps_1' } as SessionLog] }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: { ...SESSION, status: 'skipped' } }))).toBeUndefined();
    expect(longerForDriveOffer(input({ today: '2026-12-06' }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: { ...SESSION, plannedMinutes: 60, lock: { by: 'user' } } as PlannedSession }))).toBeUndefined();
    // Ook een rij die je zelf verplaatste zonder lengte: Akkoord zou jouw slot vervangen (Warden).
    expect(longerForDriveOffer(input({ session: { ...SESSION, status: 'moved', movedFromDate: '2026-12-04', lock: { by: 'user', at: 'x' } } as PlannedSession }))).toBeUndefined();
    // Een slot van een eerder voorstel houdt het niet tegen.
    expect(longerForDriveOffer(input({ session: { ...SESSION, plannedMinutes: 60, lock: { by: 'proposal' } } as PlannedSession }))).toBeDefined();
  });
  it('Liever niet blijft voor die training', () => {
    expect(longerForDriveOffer(input({ declined: ['ps_1'] }))).toBeUndefined();
    expect(longerForDriveOffer(input({ declined: ['ps_2'] }))).toBeDefined();
  });
  it('nooit meer dan twee keer zo lang', () => {
    expect(longerForDriveOffer(input({ minutes: 45 }))).toMatchObject({ toMinutes: 90 });
    expect(longerForDriveOffer(input({ minutes: 44 }))).toBeUndefined();
    expect(longerForDriveOffer(input({ minutes: 90 }))).toBeUndefined();
  });
  it('de factor komt uit de instelling', () => {
    expect(longerForDriveOffer(input({ driveFactor: 2 }))).toMatchObject({ factor: 2 });
  });
});

describe('longerForDriveProposal en de teksten', () => {
  const offer = longerForDriveOffer(input())!;
  it('één wijziging op dezelfde dag met de nieuwe lengte', () => {
    const p = longerForDriveProposal(offer, '2026-12-01T08:00:00.000Z', 'pc_1');
    expect(p).toMatchObject({ id: 'pc_1', trigger: 'place_longer', consequences: 'Hij duurt nu 90 minuten.' });
    expect(p.changes).toEqual([expect.objectContaining({ plannedSessionId: 'ps_1', action: 'keep', fromDate: '2026-12-05', toDate: '2026-12-05', plannedMinutes: 90 })]);
  });
  it('na Akkoord: zelfde dag, nieuwe lengte, slot van het voorstel, niet verplaatst; de rest onaangeroerd', () => {
    const p = longerForDriveProposal(offer, '2026-12-01T08:00:00.000Z', 'pc_1');
    const other = { ...SESSION, id: 'ps_2', scheduledDate: '2026-12-06' } as PlannedSession;
    const lock = { by: 'proposal' as const, proposalId: 'pc_1', at: '2026-12-01T08:00:00.000Z' };
    const { sessions, unsupported } = applyPlanChangeItems(p.changes, [SESSION, other], undefined, lock);
    expect(unsupported).toEqual([]);
    expect(sessions[0]).toEqual({ ...SESSION, plannedMinutes: 90, lock });
    expect(sessions[1]).toBe(other);
    expect(deriveSessionStatus(sessions[0], [], false).wasMoved).toBe(false);
    expect(staleItems(p.changes, [SESSION, other])).toEqual([]);
    // Na Akkoord staat het voorstel er niet meer: de lengte haalt de rit.
    expect(longerForDriveOffer(input({ session: sessions[0], minutes: 90 }))).toBeUndefined();
  });
  it('de zinnen noemen de getallen, zonder gedachtestreepje', () => {
    const t = longerForDriveText(offer, ADVICE);
    expect(t.line).toBe('Maak hem 90 minuten en rijd naar Nepberg ver, dan loont de rit.');
    expect(t.sub).toBe('Nu duurt hij 60 minuten. Zonder Akkoord blijft hij zo en train je thuis.');
    expect(t.why).toBe('De rit naar Nepberg ver is 30 minuten enkele reis. Je stelde in dat de rit loont vanaf 3 keer de rijtijd, dat is 90 minuten. Deze training duurt 60.');
    const nearer = longerForDriveText(offer, { ...ADVICE, stand: 'nearer', spot: { name: 'Nepdijk' } } as unknown as PlaceAdvice);
    expect(nearer.sub).toContain('train je bij Nepdijk.');
    for (const s of Object.values(t)) expect(s).not.toMatch(/[–—]/);
  });
});

describe('de instelling en de lijst Liever niet', () => {
  it('advies aan; rommel leest als het advies', () => {
    expect(resolveLongerForDrive('off')).toBe('off');
    for (const v of [undefined, 'uit', false, 1]) expect(resolveLongerForDrive(v)).toBe('on');
  });
  it('de lijst schoont op en houdt de nieuwste', () => {
    expect(parseLongerDeclines(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(parseLongerDeclines('x')).toEqual({ list: undefined, skipped: 1 });
    expect(parseLongerDeclines(['a', 'a', 3, '', 'b'])).toEqual({ list: ['a', 'b'], skipped: 2 });
    const many = Array.from({ length: LONGER_DECLINES_MAX + 5 }, (_, i) => `ps_${i}`);
    expect(parseLongerDeclines(many).list).toHaveLength(LONGER_DECLINES_MAX);
    expect(withLongerDecline(['a', 'b'], 'a')).toEqual(['b', 'a']);
    expect(withLongerDecline(many, 'nieuw').at(-1)).toBe('nieuw');
    expect(withLongerDecline(many, 'nieuw')).toHaveLength(LONGER_DECLINES_MAX);
  });
});
