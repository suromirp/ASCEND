import { describe, expect, it } from 'vitest';
import { exerciseById } from '../data/exercises';
import { baseKgBad, currentSetup, gymBound, gymView, gymViewLine, readKg, setupAt, withMachineSetup, withSavedMachineSetup } from './gymDevice';
import { gymCandidates } from './strengthWeights';
import { plateLoad } from './forgeWorkout';
import { DEFAULT_PROFILE, normalizeStrengthSettings, resolveStrengthSettings, type GymProfile } from './strengthSettings';
import type { SessionInput } from './strengthModel';

// Nagemaakte sportscholen en getallen.
const A: GymProfile = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
const B: GymProfile = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
const press = exerciseById('machine-chest-press-plates')!;
const legExt = exerciseById('leg-extension')!;
const bench = exerciseById('bench-press') ?? exerciseById('barbell-bench-press');

const settingsFor = (active: GymProfile, profiles = [A, B], margin?: number) => resolveStrengthSettings({ profiles, activeProfileId: active.id, ...(margin !== undefined ? { gymMarginPct: margin } : {}) });
const session = (date: string, gym: string | undefined, kg: number, reps = 10, rir = 2): SessionInput => ({ date, ...(gym ? { gymProfileId: gym } : {}), sets: [{ reps, weightKg: kg, rir }] });

describe('gymBound', () => {
  it('alleen toestellen: kabel, stapel, schijvenmachine', () => {
    expect(gymBound(press)).toBe(true);
    expect(gymBound(legExt)).toBe(true);
    if (bench) expect(gymBound(bench)).toBe(false);
    expect(gymBound(undefined)).toBe(false);
  });
});

describe('gymView (I-383)', () => {
  it('met één sportschool en zonder instelling verandert er niets', () => {
    const sessions = [session('2026-11-01', undefined, 40), session('2026-11-08', 'a', 42.5)];
    const v = gymView({ exercise: press, sessions, date: '2026-12-01', settings: settingsFor(A, [A]) });
    expect(v.sessions).toBe(sessions);
    expect(v.start).toBeUndefined();
    expect(v.measure).toBeUndefined();
  });

  it('een stang blijft alle sportscholen lezen', () => {
    if (!bench) return;
    const sessions = [session('2026-11-01', 'a', 60)];
    const v = gymView({ exercise: bench, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.sessions).toBe(sessions);
  });

  it('nieuw toestel in B: startschatting uit A min de marge, met meetset', () => {
    const sessions = [session('2026-11-01', 'a', 40), session('2026-11-08', 'a', 50)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.start).toEqual({ fromName: 'Sportschool A', marginPct: 10 });
    expect(v.measure).toBe(true);
    expect(v.own).toHaveLength(0);
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([36, 45]);
    expect(gymViewLine(v)).toBe('Schatting uit Sportschool A, 10 procent lichter. Set 1 is een meetset: zeg na de set hoeveel je over had, dan rekent Forge de rest om.');
  });

  it('marge 0 zegt alleen waar de schatting vandaan komt', () => {
    const v = gymView({ exercise: legExt, sessions: [session('2026-11-01', 'a', 40)], date: '2026-12-01', settings: settingsFor(B, [A, B], 0) });
    expect(v.sessions[0].sets[0].weightKg).toBe(40);
    expect(gymViewLine(v)).toMatch(/^Schatting uit Sportschool A\. Set 1 is een meetset/);
  });

  it('met eigen trainingen in B leest Forge alleen B (en logs zonder sportschool)', () => {
    const sessions = [session('2026-10-01', undefined, 30), session('2026-11-01', 'a', 60), session('2026-11-08', 'b', 35)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([30, 35]);
    expect(v.start).toBeUndefined();
    expect(gymViewLine(v)).toBeUndefined();
  });

  it('nieuwer werk in A telt omgerekend met je eigen verhouding', () => {
    // In B weegt het toestel lichter: dezelfde inzet is 80 procent van A.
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

  it('zonder verhouding geen omrekening: alleen je eigen trainingen', () => {
    const sessions = [session('2026-10-10', 'b', 40), session('2026-11-20', 'a', 60)];
    const v = gymView({ exercise: legExt, sessions, date: '2026-12-01', settings: settingsFor(B) });
    expect(v.converted).toBeUndefined();
    expect(v.sessions.map((s) => s.sets[0].weightKg)).toEqual([40]);
    // De oefening zegt dat het nieuwere werk niet meetelt (I-396).
    expect(v.ignored?.fromName).toBe('Sportschool A');
    expect(gymViewLine(v)).toBe('Je trainde later in Sportschool A. Er zijn te weinig trainingen in beide om om te rekenen, dus Forge gebruikt alleen je trainingen hier.');
  });

  it('geen regel als het werk in de andere sportschool ouder is', () => {
    const v = gymView({ exercise: legExt, sessions: [session('2026-10-10', 'a', 60), session('2026-11-20', 'b', 40)], date: '2026-12-01', settings: settingsFor(B) });
    expect(v.ignored).toBeUndefined();
    expect(gymViewLine(v)).toBeUndefined();
  });

  it('per kant in B: de schatting uit A (totaal) wordt de helft per kant', () => {
    const Bside = withMachineSetup(B, press.id, { since: '2026-11-15', loading: 'per_side' });
    const v = gymView({ exercise: press, sessions: [session('2026-11-01', 'a', 100)], date: '2026-12-01', settings: settingsFor(Bside, [A, Bside]) });
    expect(v.sessions[0].sets[0].weightKg).toBe(45);
  });

  it('alleen vooruit: een log van voor de nieuwe laadwijze leest de oude, en set 1 is weer een meetset', () => {
    const Aside = withMachineSetup(A, press.id, { since: '2026-11-15', loading: 'per_side' });
    const sessions = [session('2026-11-01', 'a', 90), session('2026-11-20', 'a', 47.5), session('2026-11-25', 'a', 47.5)];
    const before = gymView({ exercise: press, sessions: sessions.slice(0, 1), date: '2026-12-01', settings: settingsFor(Aside, [Aside, B]) });
    expect(before.sessions[0].sets[0].weightKg).toBe(45);
    expect(before.measure).toBe(true);
    expect(gymViewLine(before)).toMatch(/^Toestel anders ingesteld\./);
    const after = gymView({ exercise: press, sessions, date: '2026-12-01', settings: settingsFor(Aside, [Aside, B]) });
    expect(after.sessions.map((s) => s.sets[0].weightKg)).toEqual([45, 47.5, 47.5]);
    expect(after.measure).toBeUndefined();
    // Het log zelf is niet veranderd.
    expect(sessions[0].sets[0].weightKg).toBe(90);
  });
});

describe('eigen gewicht en laadwijze', () => {
  it('de regel van een dag en de regel van nu', () => {
    let p = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    p = withMachineSetup(p, press.id, { since: '2026-12-01', baseKg: 20, loading: 'per_side' });
    expect(setupAt(p, press.id, '2026-10-01')).toBeUndefined();
    expect(setupAt(p, press.id, '2026-11-10')?.loading).toBeUndefined();
    expect(setupAt(p, press.id, '2026-12-05')?.loading).toBe('per_side');
    expect(currentSetup(p, press.id)?.since).toBe('2026-12-01');
  });

  it('Forge stelt eigen gewicht plus schijven voor, per kant van één kant', () => {
    const total = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    const t = gymCandidates(press, total, {})!.map((c) => c.externalKg);
    expect(t[0]).toBe(20);
    expect(t).toContain(25);
    const side = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 10, loading: 'per_side' });
    const s = gymCandidates(press, side, {})!.map((c) => c.externalKg);
    expect(s[0]).toBe(10);
    expect(s).toContain(11.25);
  });

  it('de schijven per kant zonder het eigen gewicht', () => {
    const total = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 20 });
    expect(plateLoad(60, press, total)?.perSide.reduce((a, b) => a + b, 0)).toBe(20);
    const side = withMachineSetup(B, press.id, { since: '2026-11-01', baseKg: 10, loading: 'per_side' });
    expect(plateLoad(30, press, side)?.perSide.reduce((a, b) => a + b, 0)).toBe(20);
  });

  it('opslaan en terug lezen houdt de regels, rommel valt weg', () => {
    const raw = { profiles: [{ ...B, exerciseMachine: { [press.id]: [{ since: '2026-11-01', baseKg: 20 }, { since: 'gisteren', baseKg: 5 }, { since: '2026-12-01', loading: 'per_side', baseKg: -3 }] } }], activeProfileId: 'b', gymMarginPct: 15 };
    const n = normalizeStrengthSettings(raw)!;
    expect(n.profiles![0].exerciseMachine![press.id]).toEqual([{ since: '2026-11-01', baseKg: 20 }, { since: '2026-12-01', loading: 'per_side' }]);
    expect(n.gymMarginPct).toBe(15);
    expect(normalizeStrengthSettings({ gymMarginPct: 7 })?.gymMarginPct).toBeUndefined();
    expect(resolveStrengthSettings(undefined).gymMarginPct).toBe(10);
  });
});

describe('het formulier Eigen gewicht en laden (I-396)', () => {
  it('leest een getal met komma of punt, leeg als undefined, rommel als NaN', () => {
    expect(readKg('4,5')).toBe(4.5);
    expect(readKg(' 12.25 ')).toBe(12.25);
    expect(readKg('')).toBeUndefined();
    expect(readKg('abc')).toBeNaN();
    expect(readKg('-3')).toBeNaN();
  });

  it('keurt niets, nul en te zwaar af', () => {
    expect(baseKgBad(undefined)).toBe(false);
    expect(baseKgBad(12.5)).toBe(false);
    expect(baseKgBad(0)).toBe(true);
    expect(baseKgBad(Number.NaN)).toBe(true);
    expect(baseKgBad(201)).toBe(true);
  });

  it('bewaart een nieuwe regel alleen vooruit in het actieve profiel en laat de rest staan', () => {
    const model = { activeProfileId: 'b', profiles: [A, B] };
    const next = withSavedMachineSetup(model, B, press.id, { today: '2026-12-01', kg: 12.345, loading: 'per_side' });
    const profB = next.profiles?.find((p) => p.id === 'b');
    expect(profB?.exerciseMachine?.[press.id]).toEqual([{ since: '2026-12-01', baseKg: 12.35, loading: 'per_side' }]);
    expect(next.profiles?.find((p) => p.id === 'a')?.exerciseMachine).toBeUndefined();
    expect(next.activeProfileId).toBe('b');
    // Een tweede regel op een latere dag houdt de eerste.
    const later = withSavedMachineSetup(next, profB!, press.id, { today: '2026-12-05', kg: undefined, loading: 'total' });
    expect(later.profiles?.find((p) => p.id === 'b')?.exerciseMachine?.[press.id]).toEqual([{ since: '2026-12-01', baseKg: 12.35, loading: 'per_side' }, { since: '2026-12-05' }]);
  });
});
