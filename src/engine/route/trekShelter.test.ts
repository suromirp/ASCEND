// Huts, tent or both. Made-up goals.
import { describe, it, expect } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { goalKindName, journeyShelter, kindForShelter, packListNote, readShelter, SHELTER_ADVICE, shelterForKind, shelterOfGoal, withShelter } from './trekShelter';
import { resolvePackItems } from '../goals/packList';
import { readGoalDetails } from '../../storage/core/migrations';

const trek = (extra: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'g1', name: 'Mijn lange tocht', requirements: [], status: 'active', targetDate: '2027-03-15', createdAt: '2026-11-16T07:30:00Z', updatedAt: '2026-11-16T07:30:00Z', ...extra,
} as TrainingGoal);

describe('where you sleep', () => {
  it('the advice is a tent', () => {
    expect(SHELTER_ADVICE).toBe('tent');
    // A main goal without kind or choice gets the advice, not silently huts.
    expect(shelterOfGoal(trek(), true)).toBe('tent');
  });

  it('follows the choice on the goal, otherwise the kind', () => {
    expect(shelterOfGoal(trek({ details: { shelter: 'both' }, kind: 'trek_tent' }))).toBe('both');
    expect(shelterOfGoal(trek({ kind: 'trek_hut' }))).toBe('hut');
    expect(shelterOfGoal(trek({ kind: 'trek_tent' }))).toBe('tent');
  });

  it('beide counts as tent, and a kind keeps both', () => {
    expect(kindForShelter('both')).toBe('trek_tent');
    expect(kindForShelter('hut')).toBe('trek_hut');
    expect(shelterForKind('trek_tent', 'both')).toBe('both');
    expect(shelterForKind('trek_tent', 'hut')).toBe('tent');
    expect(shelterForKind('trek_hut', 'both')).toBe('hut');
  });

  it('reads only the three values, and storage keeps both', () => {
    expect(readShelter('both')).toBe('both');
    expect(readShelter('bivak')).toBeUndefined();
    expect(readGoalDetails({ shelter: 'both' })?.shelter).toBe('both');
    // An old goal stays as it was.
    expect(readGoalDetails({ shelter: 'hut' })?.shelter).toBe('hut');
  });
});

describe('the goal heading follows the choice', () => {
  it('huts, tent and both', () => {
    expect(goalKindName(trek({ kind: 'trek_hut', details: { shelter: 'hut' } }), true)).toBe('Meerdaagse tocht met hutten');
    expect(goalKindName(trek({ kind: 'trek_tent', details: { shelter: 'tent' } }), true)).toBe('Meerdaagse tocht met tent');
    expect(goalKindName(trek({ kind: 'trek_tent', details: { shelter: 'both' } }), true)).toBe('Meerdaagse tocht met hutten en tent');
  });

  it('another goal keeps the name of its kind', () => {
    expect(goalKindName(trek({ kind: 'run_race' }), false)).toBe('Hardloopwedstrijd');
  });

  it('another choice sets kind and choice together', () => {
    const next = withShelter(trek({ kind: 'trek_hut', details: { shelter: 'hut', packKg: 12 } }), 'both', '2026-11-17T08:00:00Z');
    expect(next.kind).toBe('trek_tent');
    expect(next.details).toEqual({ shelter: 'both', packKg: 12, shelterChosen: true });
  });
});

describe('the trek screens read the same choice as the goal heading', () => {
  it('the main goal with the ladder', () => {
    const goal = trek({ kind: 'trek_hut', details: { shelter: 'hut' } });
    expect(journeyShelter([goal], new Set(['g1']), '2026-11-16')).toBe('hut');
  });

  it('without a trek the advice', () => {
    expect(journeyShelter([], new Set(), '2026-11-16')).toBe('tent');
  });
});

describe('the packing list', () => {
  it('from hut to hut without tent, mat and cooking gear, with a sleeping bag liner', () => {
    const ids = resolvePackItems(undefined, 'hut').map((i) => i.id);
    for (const id of ['tent', 'matje', 'kookset', 'gas', 'slaapzak']) expect(ids).not.toContain(id);
    expect(ids).toContain('lakenzak');
    expect(ids).toContain('filter');
  });

  it('with tent and with both the setup with a tent', () => {
    for (const s of ['tent', 'both'] as const) expect(resolvePackItems(undefined, s).map((i) => i.id)).toContain('tent');
  });

  it('a list of your own stays your own list', () => {
    const own = { v: 1 as const, items: [{ id: 'x', group: 'overig' as const, name: 'Iets', grams: 10, have: true }] };
    expect(resolvePackItems(own, 'hut')).toEqual(own.items);
  });

  it('the line fits the choice and the month of departure', () => {
    expect(packListNote('tent', '2027-08-01')).toContain('zomer');
    expect(packListNote('tent', '2027-03-15')).toContain('Je vertrekt in maart');
    expect(packListNote('tent', '2027-03-15')).not.toContain('augustus');
    expect(packListNote('hut', '2027-08-01')).toContain('van hut naar hut');
    expect(packListNote('both', undefined)).toContain('ook op de dagen dat je in een hut slaapt');
    for (const s of ['tent', 'hut', 'both'] as const) expect(packListNote(s, '2027-03-15')).not.toMatch(/[\u2013\u2014]/);
  });
});
