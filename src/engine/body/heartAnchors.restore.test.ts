import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { testRun } from '../../test/fixtures/thresholdRuns';
import { anchorsAfterImport, backAnchor, readAnchorEntry, trimAnchors, typeAnchor } from './heartAnchors';
import { ownMaxPatch } from './ownMaxHr';
import { thresholdPatch, type ThresholdSettings } from './thresholdFromRuns';

// Everything is made up. A test at 180 gives 176. A restore, and then the round that follows it at the next opening.
const START: ThresholdSettings = { heartRate: { lthr: 171, maxHr: 195 } };
const test = testRun('t', '2026-11-20', 180);
const round = (settings: ThresholdSettings, today: string, logs: SessionLog[] = [test]) => thresholdPatch({ settings, logs, options: { ask: false }, today });
const typed = (settings: ThresholdSettings, value: number, day: string) => ({ ...settings, ...typeAnchor(settings, 'lthr', value, day)! });
const restore = (device: ThresholdSettings, file: ThresholdSettings, today: string): ThresholdSettings =>
  ({ ...file, heartRateHistory: anchorsAfterImport(device, file, { ...file, heartRateHistory: undefined }, today) });

describe('a number you typed or put back, after a restore', () => {
  it('typed after the test it stays, and follows a newer test', () => {
    const file = typed({ ...START, ...round(START, '2026-11-20') }, 165, '2026-12-01');
    const restored = restore(typed(file, 172, '2026-12-10'), file, '2026-12-15');
    expect(restored.heartRate?.lthr).toBe(165);
    expect(round(restored, '2026-12-15')).toBeUndefined();
    expect(round(restored, '2026-12-20', [test, testRun('u', '2026-12-19', 180)])?.heartRate.lthr).toBe(176);
  });

  it('put back it stays, also after a second restore', () => {
    const changed = { ...START, ...round(START, '2026-11-20') };
    const file = { ...changed, ...backAnchor(changed, 'lthr', '2026-11-22')! };
    expect(file.heartRate?.lthr).toBe(171);
    const once = restore(typed(file, 180, '2026-12-10'), file, '2026-12-15');
    expect(round(once, '2026-12-15')).toBeUndefined();
    const twice = restore(typed(once, 180, '2026-12-16'), once, '2026-12-17');
    expect(twice.heartRate?.lthr).toBe(171);
    expect(round(twice, '2026-12-17')).toBeUndefined();
  });

  it('a maximum you typed is not raised by runs from before it', () => {
    const at = (value: number, day: string, s: ThresholdSettings) => ({ ...s, ...typeAnchor(s, 'maxHr', value, day)! });
    const file = at(188, '2026-12-01', START);
    const restored = restore(at(199, '2026-12-10', file), file, '2026-12-15');
    expect(ownMaxPatch(restored, { value: 193, day: '2026-11-30', runs: 2 }, '2026-12-15')).toBeUndefined();
    expect(ownMaxPatch(restored, { value: 193, day: '2026-12-02', runs: 2 }, '2026-12-15')?.heartRate.maxHr).toBe(193);
  });

  it('a number that was put back stays so when its partner drops off the full list', () => {
    const changed = { ...START, ...round(START, '2026-11-20') };
    const back = { ...changed, ...backAnchor(changed, 'lthr', '2026-11-22')! };
    const mornings = Array.from({ length: 110 }, (_, i) => ({ field: 'restingHr' as const, value: 50 + (i % 5), source: 'ochtenden' as const, changedOn: '2026-11-23', auto: true as const }));
    const full = { ...back, heartRateHistory: trimAnchors([...back.heartRateHistory, ...mornings]) };
    expect(full.heartRateHistory.filter((e) => e.field === 'lthr')).toEqual([expect.objectContaining({ value: 171, holds: '2026-11-22' })]);
    expect(round(full, '2026-12-15')).toBeUndefined();
    // Another factor reads the same test again, but not over your own choice.
    expect(round({ ...full, lthrFactor: 'friel' }, '2026-12-15')).toBeUndefined();
  });

  it('a resting heart rate you put back keeps what the mornings said then, also on a full list', () => {
    const rest = { field: 'restingHr' as const, source: 'ochtenden' as const, changedOn: '2026-11-01', auto: true as const };
    const others = Array.from({ length: 110 }, (_, i) => ({ field: 'maxHr' as const, value: 190 + (i % 5), source: 'zelf' as const, changedOn: '2026-11-23' }));
    const list = trimAnchors([{ ...rest, value: 52 }, { ...rest, value: 60 }, { ...rest, auto: undefined, value: 52, back: true, against: 60, changedOn: '2026-11-02' }, ...others]);
    expect(list.filter((e) => e.field === 'restingHr')).toEqual([expect.objectContaining({ value: 52, against: 60 })]);
    expect(list.find((e) => e.field === 'restingHr')?.auto).toBeUndefined();
  });

  it('the day it holds until survives an export', () => {
    const line = { field: 'lthr', value: 165, source: 'zelf', baseline: true, holds: '2026-12-01', changedOn: '2026-12-15' };
    expect(readAnchorEntry(line)).toEqual(line);
    expect(readAnchorEntry({ ...line, holds: 'x' })).not.toHaveProperty('holds');
  });
});
