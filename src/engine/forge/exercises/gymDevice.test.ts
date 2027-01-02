import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { baseKgBad, baseKgMax, loadingHeld, currentSetup, gymBound, gymView, gymViewLine, readKg, machineSetupSub, setupAt, withMachineSetup, withPlateLoading, withSavedMachineSetup } from './gymDevice';
import { gymCandidates } from '../program/strengthWeights';
import { makeSnap, weightStepFor } from '../session/forgeInput';
import { loadFits, plateLoad } from '../session/forgeWorkout/plateLoad';
import { DEFAULT_PROFILE, type GymProfile } from '../program/strengthSettings/gymProfile';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';

const A: GymProfile = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
const B: GymProfile = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
const press = exerciseById('machine-chest-press-plates')!;
const legExt = exerciseById('leg-extension')!;
const bench = exerciseById('bench-press') ?? exerciseById('barbell-bench-press');

const settingsFor = (active: GymProfile, profiles = [A, B], margin?: number) => resolveStrengthSettings({ profiles, activeProfileId: active.id, ...(margin !== undefined ? { gymMarginPct: margin } : {}) });
const session = (date: string, gym: string | undefined, kg: number, reps = 10, rir = 2): SessionInput => ({ date, ...(gym ? { gymProfileId: gym } : {}), sets: [{ reps, weightKg: kg, rir }] });

describe('gymBound', () => {
  it('only machines: cable, stack, plate machine', () => {
    expect(gymBound(press)).toBe(true);
    expect(gymBound(legExt)).toBe(true);
    if (bench) expect(gymBound(bench)).toBe(false);
    expect(gymBound(undefined)).toBe(false);
  });
});

describe('gymView', () => {
  it('with one gym and without a setting nothing changes', () => {
    const sessions = [session('2026-11-01', undefined, 40), session('2026-11-08', 'a', 42.5)];
    const v = gymView({ exercise: press, sessions, date: '2026-12-01', settings: settingsFor(A, [A]) });
    expect(v.sessions).toBe(sessions);
    expect(v.start).toBeUndefined();
    expect(v.measure).toBeUndefined();
  });

  it('a barbell keeps reading all gyms', () => {
    if (!bench) return;
    const sessions = [session('2026-11-01', 'a', 60)];
    const v = gymView({ exercise: bench, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.sessions).toBe(sessions);
  });

  it('new machine in B: start estimate from A minus the margin, with a measuring set', () => {
    const sessions = [session('2026-11-01', 'a', 40), session('2026-11-08', 'a', 50)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.start).toEqual({ fromName: 'Sportschool A', marginPct: 10 });
    expect(v.measure).toBe(true);
    expect(v.own).toHaveLength(0);
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([36, 45]);
    expect(gymViewLine(v)).toBe('Schatting uit Sportschool A, 10 procent lichter. Set 1 is een meetset: zeg na de set hoeveel je over had, dan rekent Forge de rest om.');
  });

  it('margin 0 only says where the estimate comes from', () => {
    const v = gymView({ exercise: legExt, sessions: [session('2026-11-01', 'a', 40)], date: '2026-12-01', settings: settingsFor(B, [A, B], 0) });
    expect(v.sessions[0].sets[0].weightKg).toBe(40);
    expect(gymViewLine(v)).toMatch(/^Schatting uit Sportschool A\. Set 1 is een meetset/);
  });

  it('with own trainings in B Forge reads only B (and logs without a gym)', () => {
    const sessions = [session('2026-10-01', undefined, 30), session('2026-11-01', 'a', 60), session('2026-11-08', 'b', 35)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([30, 35]);
    expect(v.start).toBeUndefined();
    expect(gymViewLine(v)).toBeUndefined();
  });

  it('newer work in A counts converted with your own ratio', () => {
    // The machine in B counts lighter: the same effort is 80 percent of A.
    const sessions = [
      session('2026-10-01', 'a', 50),
      session('2026-10-03', 'b', 40),
      session('2026-10-08', 'a', 50),
      session('2026-10-10', 'b', 40),
      session('2026-11-20', 'a', 60),
    ];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.converted?.fromName).toBe('Sportschool A');
    expect(v.converted?.ratio).toBeCloseTo(0.8, 5);
    expect(v.sessions.at(-1)!.sets[0].weightKg).toBeCloseTo(48, 5);
    expect(v.own).toHaveLength(2);
    expect(gymViewLine(v)).toBe('Omgerekend met je trainingen in Sportschool A.');
  });

  it('without a ratio no conversion: only your own trainings', () => {
    const sessions = [session('2026-10-10', 'b', 40), session('2026-11-20', 'a', 60)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.converted).toBeUndefined();
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([40]);
    expect(v.ignored?.fromName).toBe('Sportschool A');
    expect(gymViewLine(v)).toBe('Je trainde later in Sportschool A. Er zijn te weinig trainingen in beide om om te rekenen, dus Forge gebruikt alleen je trainingen hier.');
  });

  it('no line when the work in the other gym is older', () => {
    const v = gymView({ exercise: legExt, sessions: [session('2026-10-10', 'a', 60), session('2026-11-20', 'b', 40)], date: '2026-12-01', settings: settingsFor(B) });
    expect(v.ignored).toBeUndefined();
    expect(gymViewLine(v)).toBeUndefined();
  });

  it('per side in B: the estimate from A (total) becomes half per side', () => {
    const Bside = withMachineSetup(B, press.id, { since: '2026-11-15', loading: 'per_side' });
    const v = gymView({ exercise: press, sessions: [session('2026-11-01', 'a', 100)], date: '2026-12-01', settings: settingsFor(Bside, [A, Bside]) });
    expect(v.sessions[0].sets[0].weightKg).toBe(45);
  });

  it('forward only: a log from before the new loading method reads the old one, and set 1 is a measuring set again', () => {
    const Aside = withMachineSetup(A, press.id, { since: '2026-11-15', loading: 'per_side' });
    const sessions = [session('2026-11-01', 'a', 90), session('2026-11-20', 'a', 47.5), session('2026-11-25', 'a', 47.5)];
    const before = gymView({ exercise: press, sessions: sessions.slice(0, 1), date: '2026-12-01', settings: settingsFor(Aside, [Aside, B]) });
    expect(before.sessions[0].sets[0].weightKg).toBe(45);
    expect(before.measure).toBe(true);
    expect(gymViewLine(before)).toMatch(/^Toestel anders ingesteld\./);
    const after = gymView({ exercise: press, sessions, date: '2026-12-01', settings: settingsFor(Aside, [Aside, B]) });
    expect(after.sessions.map((s) => s.sets[0].weightKg)).toEqual([45, 47.5, 47.5]);
    expect(after.measure).toBeUndefined();
    expect(sessions[0].sets[0].weightKg).toBe(90);
  });
});

describe('bodyweight and loading method', () => {
  it('the line of one day and the line of now', () => {
    let p = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    p = withMachineSetup(p, press.id, { since: '2026-12-01', baseKg: 20, loading: 'per_side' });
    expect(setupAt(p, press.id, '2026-10-01')).toBeUndefined();
    expect(setupAt(p, press.id, '2026-11-10')?.loading).toBeUndefined();
    expect(setupAt(p, press.id, '2026-12-05')?.loading).toBe('per_side');
    expect(currentSetup(p, press.id)?.since).toBe('2026-12-01');
  });

  it('Forge proposes bodyweight plus plates, per side of one side', () => {
    const total = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    const t = gymCandidates(press, total, {})!.map((c) => c.externalKg);
    expect(t[0]).toBe(20);
    expect(t).toContain(25);
    const side = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 10, loading: 'per_side' });
    const s = gymCandidates(press, side, {})!.map((c) => c.externalKg);
    expect(s[0]).toBe(10);
    expect(s).toContain(11.25);
  });

  it('the plates per side without the bodyweight', () => {
    const total = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    expect(plateLoad(60, press, total)?.perSide.reduce((a, b) => a + b, 0)).toBe(20);
    const side = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 10, loading: 'per_side' });
    expect(plateLoad(30, press, side)?.perSide.reduce((a, b) => a + b, 0)).toBe(20);
  });

  it('saving and reading back keeps the lines, junk drops out', () => {
    const raw = { profiles: [{ ...B, exerciseMachine: { [press.id]: [{ since: '2026-11-01', baseKg: 20 }, { since: 'gisteren', baseKg: 5 }, { since: '2026-12-01', loading: 'per_side', baseKg: -3 }] } }], activeProfileId: 'b', gymMarginPct: 15 };
    const n = normalizeStrengthSettings(raw)!;
    expect(n.profiles![0].exerciseMachine![press.id]).toEqual([{ since: '2026-11-01', baseKg: 20 }, { since: '2026-12-01', loading: 'per_side' }]);
    expect(n.gymMarginPct).toBe(15);
    expect(normalizeStrengthSettings({ gymMarginPct: 7 })?.gymMarginPct).toBeUndefined();
    expect(resolveStrengthSettings(undefined).gymMarginPct).toBe(10);
  });
});

describe('the form Eigen gewicht en laden', () => {
  it('reads a number with comma or point, empty as undefined, junk as NaN', () => {
    expect(readKg('4,5')).toBe(4.5);
    expect(readKg(' 12.25 ')).toBe(12.25);
    expect(readKg('')).toBeUndefined();
    expect(readKg('abc')).toBeNaN();
    expect(readKg('-3')).toBeNaN();
  });

  it('rejects nothing, zero and too heavy', () => {
    expect(baseKgBad(undefined)).toBe(false);
    expect(baseKgBad(12.5)).toBe(false);
    expect(baseKgBad(0)).toBe(true);
    expect(baseKgBad(Number.NaN)).toBe(true);
    expect(baseKgBad(201)).toBe(true);
  });

  it('keeps a new line only forward in the active profile and leaves the rest', () => {
    const model = { activeProfileId: 'b', profiles: [A, B] };
    const next = withSavedMachineSetup(model, B, press.id, { today: '2026-12-01', kg: 12.345, loading: 'per_side' });
    const profB = next.profiles?.find((p) => p.id === 'b');
    expect(profB?.exerciseMachine?.[press.id]).toEqual([{ since: '2026-12-01', baseKg: 12.35, loading: 'per_side' }]);
    expect(next.profiles?.find((p) => p.id === 'a')?.exerciseMachine).toBeUndefined();
    expect(next.activeProfileId).toBe('b');
    const later = withSavedMachineSetup(next, profB!, press.id, { today: '2026-12-05', kg: undefined, loading: 'total' });
    expect(later.profiles?.find((p) => p.id === 'b')?.exerciseMachine?.[press.id]).toEqual([{ since: '2026-12-01', baseKg: 12.35, loading: 'per_side' }, { since: '2026-12-05' }]);
  });
});

describe('2 kanten of Totaal in the number pad', () => {
  const toggle = (model: Parameters<typeof withPlateLoading>[0], oneTotal: boolean, today = '2026-12-10') => withPlateLoading(model, 'b', press.id, { today, oneTotal })!;
  const model = (p: GymProfile) => ({ activeProfileId: 'a', profiles: [A, p] });
  const entries = (m: Parameters<typeof withPlateLoading>[0]) => resolveStrengthSettings(m).profiles.find((p) => p.id === 'b')!.exerciseMachine?.[press.id];

  it('is remembered for this machine in this gym, and back on the same day leaves nothing behind', () => {
    const on = toggle(model(B), true);
    expect(entries(on)).toEqual([{ since: '2026-12-10', loading: 'one_total' }]);
    expect(on.profiles!.find((p) => p.id === 'a')!.exerciseMachine).toBeUndefined();
    expect(on.activeProfileId).toBe('a');
    expect(entries(toggle(on, false))).toBeUndefined();
    expect(withPlateLoading(model(B), 'weg', press.id, { today: '2026-12-10', oneTotal: true })).toBeUndefined();
    // Without stored settings it lands on the gym everybody starts with.
    expect(resolveStrengthSettings(withPlateLoading(undefined, DEFAULT_PROFILE.id, press.id, { today: '2026-12-10', oneTotal: true })).profile.exerciseMachine?.[press.id]).toHaveLength(1);
  });

  it('2 kanten gives back per side, with the own weight of one side, also when both were set today', () => {
    const start = model(withMachineSetup(B, press.id, { since: '2026-12-10', baseKg: 10, loading: 'per_side' }));
    const on = toggle(start, true);
    expect(entries(on)).toEqual([{ since: '2026-12-10', baseKg: 20, loading: 'one_total', twoSides: 'per_side' }]);
    expect(entries(toggle(on, false))).toEqual([{ since: '2026-12-10', baseKg: 10, loading: 'per_side' }]);
    // A heavy own weight survives storing as well.
    const heavy = model(withMachineSetup(B, press.id, { since: '2026-12-10', baseKg: 150, loading: 'per_side' }));
    expect(entries(toggle(toggle(heavy, true), false))![0].baseKg).toBe(150);
  });

  it('a tap on what already holds changes nothing, and an entry of a later day does not win from the tap', () => {
    const start = model(withMachineSetup(B, press.id, { since: '2026-12-11', baseKg: 20 }));
    expect(toggle(start, false)).toBe(start);
    expect(entries(toggle(start, true))).toEqual([{ since: '2026-12-11', baseKg: 20, loading: 'one_total' }]);
  });

  it('one total reads as a total: older trainings keep their number and nothing asks for a measuring set', () => {
    const on = resolveStrengthSettings({ ...toggle(model(B), true), activeProfileId: 'b' });
    const v = gymView({ exercise: press, sessions: [session('2026-11-01', 'b', 72.5)], date: '2026-12-15', settings: on });
    expect(v.sessions[0].sets[0].weightKg).toBe(72.5);
    expect(v.measure).toBeUndefined();
  });

  it('from per side to one total an older number of one side counts twice, and set 1 is a measuring set', () => {
    const start = model(withMachineSetup(B, press.id, { since: '2026-10-01', loading: 'per_side' }));
    const on = resolveStrengthSettings({ ...toggle(start, true), activeProfileId: 'b' });
    const logs = [session('2026-11-01', 'b', 30)];
    const v = gymView({ exercise: press, sessions: logs, date: '2026-12-15', settings: on });
    expect(v.sessions[0].sets[0].weightKg).toBe(60);
    expect(v.measure).toBe(true);
    expect(logs[0].sets[0].weightKg).toBe(30);
    const back = resolveStrengthSettings({ ...toggle({ ...toggle(start, true) }, false, '2026-12-12'), activeProfileId: 'b' });
    const again = gymView({ exercise: press, sessions: logs, date: '2026-12-15', settings: back });
    expect(again.sessions[0].sets[0].weightKg).toBe(30);
    expect(again.measure).toBeUndefined();
  });

  it('switching on many days never changes how an older training reads', () => {
    const day = (i: number) => `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
    for (const start of [B, withMachineSetup(B, press.id, { since: '2025-01-01', loading: 'per_side' })]) {
      let m: Parameters<typeof withPlateLoading>[0] = model(start);
      const at = (date: string) => (setupAt(resolveStrengthSettings(m).profiles.find((p) => p.id === 'b'), press.id, date)?.loading === 'per_side' ? 2 : 1);
      const read = new Map([['2025-06-01', at('2025-06-01')]]);
      for (let i = 0; i < 40; i++) {
        m = toggle(m, i % 2 === 0, day(i));
        read.set(day(i), at(day(i)));
        for (const [date, factor] of read) expect(at(date), date).toBe(factor);
      }
      // Entries that say the same as the one before them are the ones that go.
      if (start === B) expect(entries(m)!.length).toBeLessThanOrEqual(12);
    }
  });

  it('weights, step and plates go by one plate at a time', () => {
    const p = withMachineSetup(B, press.id, { since: '2026-12-10', loading: 'one_total', baseKg: 20 });
    const kg = gymCandidates(press, p, {})!.map((c) => c.externalKg);
    expect(kg).toContain(21.25);
    expect(gymCandidates(press, B, {})!.map((c) => c.externalKg)).not.toContain(21.25);
    // As far as two sides reach.
    expect(kg.at(-1)).toBe(320);
    expect(weightStepFor(press, p)).toBe(1.25);
    expect(weightStepFor(press, B)).toBe(2.5);
    expect(makeSnap(press, p)(71)).toBe(71.25);
    const load = plateLoad(71.25, press, p)!;
    expect(load).toMatchObject({ perSide: [25, 25, 1.25], shortKg: 0, oneTotal: { baseKg: 20 } });
    expect(plateLoad(620, press, p)!.shortKg).toBe(0);
    expect(loadFits(load, 71.25)).toBe(load.shortKg === 0);
    // Below the bar there are no plates and nothing short, and still it is no load.
    expect(plateLoad(7.5, press, p)).toMatchObject({ perSide: [], shortKg: 0 });
    expect(loadFits(plateLoad(7.5, press, p)!, 7.5)).toBe(false);
    expect(plateLoad(10, press, p)).toMatchObject({ perSide: [], oneTotal: { baseKg: 20 } });
  });

  it('the sheet keeps one total and what 2 kanten gives back', () => {
    const next = withSavedMachineSetup(model(B), B, press.id, { today: '2026-12-10', kg: 20, loading: 'one_total', twoSides: 'per_side' });
    expect(entries(next)).toEqual([{ since: '2026-12-10', baseKg: 20, loading: 'one_total', twoSides: 'per_side' }]);
    const p = next.profiles!.find((x) => x.id === 'b')!;
    expect(machineSetupSub(p, press.id)).toBe('Totaal, eigen gewicht 20 kg.');
    expect(machineSetupSub(B, press.id)).toBe('2 kanten, zonder eigen gewicht.');
    expect(machineSetupSub(withMachineSetup(B, press.id, { since: '2026-12-10', loading: 'per_side' }), press.id)).toBe('2 kanten, per kant, zonder eigen gewicht.');
  });

  it('a ticked set holds the switch only where it would count half or double', () => {
    const on = (setup: { loading: 'per_side' | 'one_total'; twoSides?: 'per_side' }) => withMachineSetup(B, press.id, { since: '2026-12-10', ...setup });
    expect(loadingHeld(on({ loading: 'per_side' }), press.id, true)).toBe(true);
    expect(loadingHeld(on({ loading: 'one_total', twoSides: 'per_side' }), press.id, true)).toBe(true);
    expect(loadingHeld(on({ loading: 'per_side' }), press.id, false)).toBe(false);
    expect(loadingHeld(B, press.id, true)).toBe(false);
    expect(loadingHeld(on({ loading: 'one_total' }), press.id, true)).toBe(false);
  });

  it('takes an own weight of both sides together up to twice that of one side', () => {
    expect(baseKgBad(300)).toBe(true);
    expect(baseKgBad(300, baseKgMax(true))).toBe(false);
    expect(baseKgBad(401, baseKgMax(true))).toBe(true);
  });
});
