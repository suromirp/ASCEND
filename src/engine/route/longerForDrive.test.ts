// "Maak hem langer en rijd". Everything is made up.
import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { PlaceAdvice } from './placeAdvice';
import type { KeyHike } from '../goals/keyHike';
import { applyPlanChangeItems, staleItems } from '../planning/proposalEngine';
import { deriveSessionStatus } from '../history/sessionStatus';
import { LONGER_DECLINES_MAX, longerForDriveOffer, longerForDriveProposal, longerForDriveText, longerOfferId, parseLongerDeclines, resolveLongerForDrive, withLongerDecline, type LongerForDriveInput } from './longerForDrive';

const SPOT = { name: 'Nepberg ver', minutes: 30 } as NonNullable<Extract<PlaceAdvice, { kind: 'advice' }>['pays']>['spot'];
const ADVICE = { kind: 'advice', state: 'home', rule: '0', reason: 'x', pays: { minutes: 90, spot: SPOT } } as unknown as PlaceAdvice;
const SESSION = { id: 'ps_1', templateId: 'tpl_mountain_hike', scheduledDate: '2026-12-05', weekStartDate: '2026-11-30', status: 'planned' } as PlannedSession;

function input(over: Partial<LongerForDriveInput> = {}): LongerForDriveInput {
  return { advice: ADVICE, session: SESSION, minutes: 60, today: '2026-12-01', logs: [], setting: undefined, driveFactor: undefined, declined: undefined, ...over };
}

describe('longerForDriveOffer', () => {
  it('rule 0 with a length that pays off: the proposal, with the numbers', () => {
    expect(longerForDriveOffer(input())).toEqual({ id: longerOfferId('ps_1'), sessionId: 'ps_1', date: '2026-12-05', fromMinutes: 60, toMinutes: 90, spot: SPOT, factor: 3 });
  });
  it('not for another rule, without a number, without a session or with Uit', () => {
    expect(longerForDriveOffer(input({ advice: { ...ADVICE, rule: 'D' } as PlaceAdvice }))).toBeUndefined();
    expect(longerForDriveOffer(input({ advice: { ...ADVICE, pays: undefined } as PlaceAdvice }))).toBeUndefined();
    expect(longerForDriveOffer(input({ advice: { kind: 'none', cause: 'flat' } }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: undefined }))).toBeUndefined();
    expect(longerForDriveOffer(input({ setting: 'off' }))).toBeUndefined();
    expect(longerForDriveOffer(input({ driveFactor: 'never' }))).toBeUndefined();
  });
  it('not when the training is already done, skipped, past or set to a length by you', () => {
    expect(longerForDriveOffer(input({ logs: [{ id: 'l', plannedSessionId: 'ps_1' } as SessionLog] }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: { ...SESSION, status: 'skipped' } }))).toBeUndefined();
    expect(longerForDriveOffer(input({ today: '2026-12-06' }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: { ...SESSION, plannedMinutes: 60, lock: { by: 'user' } } as PlannedSession }))).toBeUndefined();
    // A row you moved yourself without a length: Akkoord would replace your lock.
    expect(longerForDriveOffer(input({ session: { ...SESSION, status: 'moved', movedFromDate: '2026-12-04', lock: { by: 'user', at: 'x' } } as PlannedSession }))).toBeUndefined();
    // A lock from an earlier proposal does not block it.
    expect(longerForDriveOffer(input({ session: { ...SESSION, plannedMinutes: 60, lock: { by: 'proposal' } } as PlannedSession }))).toBeDefined();
  });
  it('Liever niet stays for that training', () => {
    expect(longerForDriveOffer(input({ declined: ['ps_1'] }))).toBeUndefined();
    expect(longerForDriveOffer(input({ declined: ['ps_2'] }))).toBeDefined();
  });
  it('never more than twice as long', () => {
    expect(longerForDriveOffer(input({ minutes: 45 }))).toMatchObject({ toMinutes: 90 });
    expect(longerForDriveOffer(input({ minutes: 44 }))).toBeUndefined();
    expect(longerForDriveOffer(input({ minutes: 90 }))).toBeUndefined();
  });
  it('the factor comes from the setting', () => {
    expect(longerForDriveOffer(input({ driveFactor: 2 }))).toMatchObject({ factor: 2 });
  });
});

describe('longerForDriveProposal and the texts', () => {
  const offer = longerForDriveOffer(input())!;
  it('one change on the same day with the new length', () => {
    const p = longerForDriveProposal(offer, '2026-12-01T08:00:00.000Z', 'pc_1');
    expect(p).toMatchObject({ id: 'pc_1', trigger: 'place_longer', consequences: 'Hij duurt nu 90 minuten.' });
    expect(p.changes).toEqual([expect.objectContaining({ plannedSessionId: 'ps_1', action: 'keep', fromDate: '2026-12-05', toDate: '2026-12-05', plannedMinutes: 90 })]);
  });
  it('after Akkoord: same day, new length, lock of the proposal, not moved; the rest untouched', () => {
    const p = longerForDriveProposal(offer, '2026-12-01T08:00:00.000Z', 'pc_1');
    const other = { ...SESSION, id: 'ps_2', scheduledDate: '2026-12-06' } as PlannedSession;
    const lock = { by: 'proposal' as const, proposalId: 'pc_1', at: '2026-12-01T08:00:00.000Z' };
    const { sessions, unsupported } = applyPlanChangeItems(p.changes, [SESSION, other], undefined, lock);
    expect(unsupported).toEqual([]);
    expect(sessions[0]).toEqual({ ...SESSION, plannedMinutes: 90, lock });
    expect(sessions[1]).toBe(other);
    expect(deriveSessionStatus(sessions[0], [], false).wasMoved).toBe(false);
    expect(staleItems(p.changes, [SESSION, other])).toEqual([]);
    // After Akkoord the proposal is gone: the length covers the drive.
    expect(longerForDriveOffer(input({ session: sessions[0], minutes: 90 }))).toBeUndefined();
  });
  it('the sentences name the numbers, without an em dash', () => {
    const t = longerForDriveText(offer, ADVICE);
    expect(t.line).toBe('Maak hem 90 minuten en rijd naar Nepberg ver, dan loont de rit.');
    expect(t.sub).toBe('Nu duurt hij 60 minuten. Zonder Akkoord blijft hij zo en train je thuis.');
    expect(t.why).toBe('Je stelde in dat de rit loont vanaf 3 keer de rijtijd. Akkoord maakt alleen deze training langer, en Ongedaan maken zet hem terug.');
    expect(t.key).toBeUndefined();
    const nearer = longerForDriveText(offer, { ...ADVICE, state: 'nearer', spot: { name: 'Nepdijk' } } as unknown as PlaceAdvice);
    expect(nearer.sub).toContain('train je bij Nepdijk.');
    for (const s of Object.values(t)) expect(s).not.toMatch(/[–—]/);
  });
});

describe('the setting and the Liever niet list', () => {
  it('advice on; junk reads as the advice', () => {
    expect(resolveLongerForDrive('off')).toBe('off');
    for (const v of [undefined, 'uit', false, 1]) expect(resolveLongerForDrive(v)).toBe('on');
  });
  it('the list cleans up and keeps the newest', () => {
    expect(parseLongerDeclines(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(parseLongerDeclines('x')).toEqual({ list: undefined, skipped: 1 });
    expect(parseLongerDeclines(['a', 'a', 3, '', 'b'])).toEqual({ list: ['a', 'b'], skipped: 2 });
    const many = Array.from({ length: LONGER_DECLINES_MAX + 5 }, (_, i) => `ps_${i}`);
    expect(parseLongerDeclines(many).list).toHaveLength(LONGER_DECLINES_MAX);
    expect(withLongerDecline(['a', 'b'], 'a')).toEqual(['b', 'a']);
    expect(withLongerDecline(many, 'nieuw').at(-1)).toBe('nieuw');
    expect(withLongerDecline(many, 'nieuw')).toHaveLength(LONGER_DECLINES_MAX);
  });
  it('the paragraph in Waarom dit advies does not name the numbers of rule 0 again', () => {
    const offer = longerForDriveOffer(input())!;
    // The first sentence of rule 0 as placeAdvice writes it.
    const rule0 = '60 minuten training is te kort voor 30 minuten rijden: de rit loont vanaf 90 minuten.';
    const { why } = longerForDriveText(offer, ADVICE);
    for (const n of ['60', '30', '90']) {
      expect(rule0).toContain(n);
      expect(why).not.toContain(n);
    }
    // No other number than the factor.
    expect(why.match(/\d+/g)).toEqual(['3']);
  });
  it('a key trek names in one sentence in the block why this one is worth the drive', () => {
    const offer = longerForDriveOffer(input())!;
    const rehearsal = longerForDriveText(offer, { ...ADVICE, key: { kind: 'rehearsal' } as KeyHike } as PlaceAdvice);
    expect(rehearsal.key).toBe('Dit is je generale repetitie: je test je spullen, je eten en je tempo op een echt pad.');
    const pack = longerForDriveText(offer, { ...ADVICE, key: { kind: 'firstPack', tripPackKg: 12.5 } as KeyHike } as PlaceAdvice);
    expect(pack.key).toBe('Dit is je eerste tocht met je tochtgewicht van 12,5 kg: test je rugzak op een echt pad.');
    for (const s of [rehearsal.key, pack.key]) expect(s!.split('. ').length).toBe(1);
  });
});

// Another Akkoord on the same training after "Langer en rijd": length and lock follow the last
// one, and undoing the first cannot silently overwrite it.
describe('another Akkoord after Langer en rijd', () => {
  const offer = longerForDriveOffer(input())!;
  const longer = longerForDriveProposal(offer, '2026-12-01T08:00:00.000Z', 'pc_1');
  const lock1 = { by: 'proposal' as const, proposalId: 'pc_1', at: '2026-12-01T08:00:00.000Z' };
  const lock2 = { by: 'proposal' as const, proposalId: 'pc_2', at: '2026-12-02T08:00:00.000Z' };
  const after = applyPlanChangeItems(longer.changes, [SESSION], undefined, lock1).sessions;
  const base = { plannedSessionId: 'ps_1', fromDate: '2026-12-05', reason: 'x', generatedBy: ['test'] };

  it('moving: the new day keeps the 90 minutes, the lock of the new proposal, no new offer', () => {
    const moved = applyPlanChangeItems([{ ...base, action: 'move', toDate: '2026-12-06' }], after, undefined, lock2).sessions[0];
    expect(moved).toMatchObject({ scheduledDate: '2026-12-06', status: 'moved', movedFromDate: '2026-12-05', plannedMinutes: 90, lock: lock2 });
    expect(longerForDriveOffer(input({ session: moved, minutes: 90 }))).toBeUndefined();
    expect(staleItems(longer.changes, [moved])).toHaveLength(1);
  });
  it('shorter: the shorter length and the new lock; the offer may come back until Liever niet', () => {
    const shorter = applyPlanChangeItems([{ ...base, action: 'keep', toDate: '2026-12-05', plannedMinutes: 45 }], after, undefined, lock2).sessions[0];
    expect(shorter).toMatchObject({ scheduledDate: '2026-12-05', status: 'planned', plannedMinutes: 45, lock: lock2 });
    expect(longerForDriveOffer(input({ session: shorter, minutes: 45 }))).toMatchObject({ fromMinutes: 45, toMinutes: 90 });
    expect(longerForDriveOffer(input({ session: shorter, minutes: 45, declined: ['ps_1'] }))).toBeUndefined();
  });
  it('skipping: skipped, the length stays, no more offer', () => {
    const skipped = applyPlanChangeItems([{ ...base, action: 'remove' }], after, undefined, lock2).sessions[0];
    expect(skipped).toMatchObject({ status: 'skipped', plannedMinutes: 90, lock: lock2 });
    expect(longerForDriveOffer(input({ session: skipped, minutes: 90 }))).toBeUndefined();
    expect(longerForDriveOffer(input({ session: { ...skipped, plannedMinutes: 60 }, minutes: 60 }))).toBeUndefined();
  });
});
