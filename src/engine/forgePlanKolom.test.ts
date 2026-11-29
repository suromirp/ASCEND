import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { overFace, targetParts, targetText, type WorkoutRow } from './forgeWorkout';

// Het plan per set en het rondje Over (docs/beslissingen/2026-11-29-forge-voorschrift-in-de-rij.md). Nagemaakte sets.
const row = (target: WorkoutRow['target'], over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'r0', kind: 'work', target, done: false, ...over });

describe('targetParts', () => {
  it('splitst het plan in gewicht en herhalingen, en targetText plakt ze weer aan elkaar', () => {
    const r = row({ weightKg: 27.5, repsLow: 7, repsHigh: 9, rir: 2 });
    expect(targetParts(r)).toEqual({ lead: '27,5 kg ×', reps: '7-9' });
    expect(targetText(r)).toBe('27,5 kg × 7-9');
  });
  it('tot falen en open sets krijgen een plus', () => {
    expect(targetParts(row({ weightKg: 30, repsLow: 7, repsHigh: 7, failure: true }))).toEqual({ lead: '30 kg ×', reps: '7+' });
    expect(targetParts(row({ weightKg: 25, repsLow: 11, repsHigh: 11, open: true, rir: 1 }))).toEqual({ lead: '25 kg ×', reps: '11+' });
  });
  it('zonder gewicht staat er herh., op tijd en bij een houding seconden', () => {
    expect(targetParts(row({ repsLow: 7, repsHigh: 9 }))).toEqual({ lead: '', reps: '7-9 herh.' });
    expect(targetText(row({ repsLow: 7, repsHigh: 9 }))).toBe('7-9 herh.');
    expect(targetParts(row({ repsLow: 1, repsHigh: 1, timedSec: 45 }))).toEqual({ lead: '', reps: '45 sec' });
    expect(targetParts(row({ weightKg: 5, repsLow: 1, repsHigh: 1, holdSec: 10 }))).toEqual({ lead: '5 kg ×', reps: '10 sec' });
  });
  it('met hulp staat er hulp en nooit een min', () => {
    const assisted = exerciseById('assisted-pull-up');
    if (!assisted) return;
    const { lead } = targetParts(row({ weightKg: -30, repsLow: 9, repsHigh: 11 }), assisted);
    expect(lead).not.toContain('-');
  });
});

describe('overFace', () => {
  const failure = row({ weightKg: 30, repsLow: 7, repsHigh: 7, failure: true, rir: 0 });
  it('is F bij tot falen zolang de waarde 0 is, ook als je zelf 0 invulde', () => {
    expect(overFace(failure, 0)).toBe('F');
  });
  it('een eigen getal boven 0 blijft een getal', () => {
    expect(overFace(failure, 1)).toBe('1');
    expect(overFace(failure, 3)).toBe('3');
  });
  it('een gewone set toont altijd het getal, 5 en hoger als 5+', () => {
    const plain = row({ weightKg: 30, repsLow: 6, repsHigh: 8, rir: 0 });
    expect(overFace(plain, 0)).toBe('0');
    expect(overFace(plain, 2)).toBe('2');
    expect(overFace(plain, 6)).toBe('5+');
  });
  it('een open set met reserve toont de reserve', () => {
    expect(overFace(row({ weightKg: 25, repsLow: 7, repsHigh: 7, open: true, rir: 1 }), 1)).toBe('1');
  });
});
