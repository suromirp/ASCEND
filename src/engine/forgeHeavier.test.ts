import { describe, expect, it } from 'vitest';
import { applyHeavier, fallBack, heavierStillOpen, heavierText, raiseHeavier, raisedFrom, raisedReason, raisedShown, raisedUndoable, settleAfterRir, settleAfterTick, suggestHeavier, undoRaised, unraiseStep, type Raised } from './forgeHeavier';
import workoutSource from '../components/forge/ForgeWorkout.tsx?raw';
import { formatNumberNL } from '../utils/number';
import { suggestLighter, type AdjustContext } from './forgeAdjust';
import { reckonAfterTick } from './forgeReckon';
import { becauseText, deriveChanges } from './forgeLog';
import { tickRow, updateRow, type WorkoutExercise, type WorkoutRow } from './forgeWorkout';
import { estimateSet, estimateSetAtLeast, expectedReps } from './strengthModel';
import { DEFAULT_PROFILE, resolveStrengthSettings } from './strengthSettings';
import { exerciseById } from '../data/exercises';

// Nagemaakte getallen: een borstpers op een toestel met stappen van 2,5 kg, 6 tot 10 met 2 over, vijf sets van 45 x 8.
const machine = { ...DEFAULT_PROFILE, stackStepKg: 2.5 };
const ctx = (over: Partial<AdjustContext> = {}): AdjustContext => ({ profile: machine, workSets: 'descending', bodyKg: 80, maxToFailure: 20, ...over });
const target = { weightKg: 45, repsLow: 6, repsHigh: 10, rir: 2 };
const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target, weightKg: 45, reps: 8, forgeReps: 8, forgeKg: 45, done: false, ...over });
const press = (rows: WorkoutRow[] = [0, 1, 2, 3, 4].map((i) => row(i))): WorkoutExercise => ({
  slot: 's', exerciseId: 'machine-chest-press', name: 'Borstpers', known: true, rows, restSec: 120, timed: false, strengthKg: 60, fatiguePerSet: 0.03,
});
const tickWith = (ex: WorkoutExercise, rowId: string, patch: Partial<WorkoutRow>) =>
  tickRow([{ ...ex, rows: ex.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }], ex.slot, rowId).workout[0];

describe('estimateSetAtLeast: boven de grens telt de grens', () => {
  const chest = { exercise: exerciseById('machine-chest-press'), maxToFailure: 20 };
  it('45 x 18 met 3 over is 21 tot falen: de gedeelde schatting zwijgt, deze rekent met 20 en zegt dat', () => {
    expect(estimateSet({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)).toBeUndefined();
    const e = estimateSetAtLeast({ reps: 18, weightKg: 45, rir: 3, kind: 'work' }, chest)!;
    expect(e.capped).toBe(true);
    expect(e.cap).toBe(20);
    expect(e.strengthKg).toBeCloseTo(75, 5);
  });
  it('onder de grens hetzelfde als estimateSet', () => {
    const e = estimateSetAtLeast({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!;
    expect(e.capped).toBe(false);
    expect(e.strengthKg).toBe(estimateSet({ reps: 12, weightKg: 45, rir: 2, kind: 'work' }, chest)!.strengthKg);
  });
});

describe('suggestHeavier: het geval van I-384', () => {
  const done = () => tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });

  it('45 x 18 met 3 over: alle open sets zwaarder, set 2 op 55 tot 57,5 kg, met "minstens"', () => {
    const h = suggestHeavier(done(), 'r0', ctx())!;
    expect(h).toBeDefined();
    expect(h.items.map((i) => i.rowId)).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(h.items[0].weightKg).toBeGreaterThanOrEqual(55);
    expect(h.items[0].weightKg).toBeLessThanOrEqual(57.5);
    // Kracht 75 (de grens), 3% minder per set: 55, 55, 52,5 en 50.
    expect(h.items.map((i) => i.weightKg)).toEqual([55, 55, 52.5, 50]);
    for (const i of h.items) {
      expect(i.weightKg).toBeGreaterThan(45);
      expect(i.reps).toBeGreaterThanOrEqual(6);
      expect(i.reps).toBeLessThanOrEqual(10);
    }
    expect(h.atLeast).toBe(20);
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging veel beter dan gevraagd: minstens 20 herhalingen tot falen\. Volgende sets .* kg\?$/);
  });

  it('met Gelijke sets dezelfde stap in elke set', () => {
    const h = suggestHeavier(done(), 'r0', ctx({ workSets: 'equal' }))!;
    expect(new Set(h.items.map((i) => i.weightKg)).size).toBe(1);
    // Kracht 75 (de grens van 20): 57,5 geeft nog 7, 60 maar 5.
    expect(h.items[0].weightKg).toBe(57.5);
    expect(h.items[0].reps).toBe(expectedReps(75, 57.5, 2));
  });

  it('onder de grens geen "minstens"', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false }), 'r0', ctx())!;
    expect(h.atLeast).toBeUndefined();
    expect(heavierText(h, exerciseById('machine-chest-press'))).toMatch(/^Die set ging beter dan gevraagd\. Volgende sets? /);
  });

  it('nooit stil: meerekenen zet geen zwaarder gewicht meer, alleen de herhalingen tot de bovenkant', () => {
    const ex = tickWith(press(), 'r0', { reps: 14, rir: 2, rirAssumed: false });
    const after = reckonAfterTick(ex, 'r0', { ...ctx(), on: true });
    expect(after.rows.slice(1).every((r) => r.weightKg === 45)).toBe(true);
    expect(after.rows[1].reps).toBe(10);
  });

  it('niets na een set zoals gevraagd, een mindere set of een set die je zelf aanpaste', () => {
    expect(suggestHeavier(tickWith(press(), 'r0', {}), 'r0', ctx())).toBeUndefined();
    expect(suggestHeavier(tickWith(press(), 'r0', { reps: 5, rir: 1, rirAssumed: false }), 'r0', ctx())).toBeUndefined();
    const edited = press();
    edited.rows[1] = { ...edited.rows[1], edited: true };
    const h = suggestHeavier(tickWith(edited, 'r0', { reps: 18, rir: 3, rirAssumed: false }), 'r0', ctx())!;
    expect(h.items.find((i) => i.rowId === 'r1')).toBeUndefined();
  });

  it('een set die beter ging is nooit ook te zwaar: Lichter en Zwaarder sluiten elkaar uit', () => {
    expect(suggestLighter(done(), 'r0', ctx())).toBeUndefined();
    const worse = tickWith(press(), 'r0', { reps: 4, rir: 1, rirAssumed: false });
    expect(suggestHeavier(worse, 'r0', ctx())).toBeUndefined();
  });

  it('bestaat er geen zwaarder gewicht (Alleen wat je gebruikte, alleen 45), dan geen voorstel', () => {
    expect(suggestHeavier(done(), 'r0', ctx({ usedKg: [45], stackWeights: 'used_only', profile: DEFAULT_PROFILE }))).toBeUndefined();
  });

  it('Zwaarder zet gewicht en herhalingen alleen in open, onaangeraakte sets; daarna is het voorstel weg', () => {
    const ex = done();
    const h = suggestHeavier(ex, 'r0', ctx())!;
    const after = applyHeavier(ex, h);
    expect(after.rows[0]).toBe(ex.rows[0]);
    for (const i of h.items) {
      const r = after.rows.find((x) => x.id === i.rowId)!;
      expect(r.weightKg).toBe(i.weightKg);
      expect(r.forgeKg).toBe(i.weightKg);
      expect(r.reps).toBe(i.reps);
      expect(r.forgeReps).toBe(i.reps);
    }
    expect(heavierStillOpen(after, h)).toBeUndefined();
  });

  it('na elke afgevinkte set opnieuw: set 2 op 55 zoals gevraagd geeft niets, set 2 veel beter geeft een nieuw voorstel', () => {
    const ex = done();
    const taken = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    const asked = tickWith(taken, 'r1', {});
    expect(suggestHeavier(asked, 'r1', ctx())).toBeUndefined();
    const better = tickWith(taken, 'r1', { reps: 14, rir: 2, rirAssumed: false });
    const again = suggestHeavier(better, 'r1', ctx())!;
    expect(again.items.map((i) => i.rowId)).toEqual(['r2', 'r3', 'r4']);
    expect(again.items[0].weightKg).toBeGreaterThan(taken.rows[2].weightKg!);
  });

  it('een aangenomen RIR telt als het doel: 45 x 18 zonder eigen RIR is ook een voorstel', () => {
    const h = suggestHeavier(tickWith(press(), 'r0', { reps: 18 }), 'r0', ctx());
    expect(h).toBeDefined();
  });

  it('historie: het afgevinkte voorstel raakt de gedane set niet', () => {
    const ex = done();
    const after = applyHeavier(ex, suggestHeavier(ex, 'r0', ctx())!);
    expect(after.rows[0]).toEqual(ex.rows[0]);
  });
});

describe('het verloop zegt welke knop', () => {
  it('bijgestuurd naar meer kilo is Zwaarder, naar minder Lichter', () => {
    const ev = (from: number, to: number) => ({ id: 'e', at: 0, exerciseId: 'x', exercise: 'X', rowId: 'r1', set: '2', kind: 'bijgestuurd' as const, from: { kg: from }, to: { kg: to } });
    expect(becauseText(ev(45, 55))).toBe('Forge stuurde bij: je koos Zwaarder.');
    expect(becauseText(ev(55, 45))).toBe('Forge stuurde bij: je koos Lichter.');
  });
});

describe('Zelf zetten (I-398)', () => {
  const done = () => tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });

  it('past hetzelfde voorstel meteen toe, met het oude gewicht per set en de reden', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const asked = suggestHeavier(ex, 'r0', ctx())!;
    expect(up.exercise).toEqual(applyHeavier(ex, asked));
    expect(up.exercise.rows.slice(1).map((r) => r.weightKg)).toEqual([55, 55, 52.5, 50]);
    for (const id of ['r1', 'r2', 'r3', 'r4']) expect(raisedFrom(up.exercise, up.raised, id)).toBe(45);
    expect(raisedFrom(up.exercise, up.raised, 'r0')).toBeUndefined();
    expect(raisedShown(up.exercise, up.raised)).toBe(true);
    expect(raisedReason(up.raised)).toBe('Set 1: 18 met 3 over, gevraagd 6 tot 10. Dat is minstens 20 tot falen.');
  });

  it('historie: de afgevinkte set blijft zoals hij was', () => {
    const ex = done();
    expect(raiseHeavier(ex, 'r0', ctx(), undefined)!.exercise.rows[0]).toBe(ex.rows[0]);
  });

  it('nooit een set die je zelf aanpaste, en nooit de set die al bezig is', () => {
    const ex = done();
    const mine = { ...ex, rows: ex.rows.map((r) => (r.id === 'r2' ? { ...r, weightKg: 47.5, edited: true } : r)) };
    const up = raiseHeavier(mine, 'r0', ctx(), undefined, ['r1'])!;
    expect(up.exercise.rows[1]).toBe(mine.rows[1]);
    expect(up.exercise.rows[2]).toBe(mine.rows[2]);
    expect(up.raised.rows.map((rr) => rr.rowId)).toEqual(['r3', 'r4']);
    expect(raiseHeavier(mine, 'r0', ctx(), undefined, ['r1', 'r3', 'r4'])).toBeUndefined();
  });

  it('niets na een set zoals gevraagd', () => {
    expect(raiseHeavier(tickWith(press(), 'r0', {}), 'r0', ctx(), undefined)).toBeUndefined();
  });

  it('Ongedaan maken zet alle open, onaangeraakte sets terug zoals ze eerst stonden', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const typed = { ...up.exercise, rows: up.exercise.rows.map((r) => (r.id === 'r4' ? { ...r, weightKg: 60, edited: true } : r)) };
    const back = undoRaised(typed, up.raised);
    expect(back.rows.slice(1, 4)).toEqual(ex.rows.slice(1, 4));
    // Wat je zelf typte blijft van jou.
    expect(back.rows[4].weightKg).toBe(60);
    expect(raisedUndoable(back, up.raised)).toBe(false);
    expect(raisedShown(back, up.raised)).toBe(false);
  });

  it('een zwaardere set die de onderkant niet haalt: de rest terug naar het vorige gewicht, met een korte melding', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const failed = tickWith(up.exercise, 'r1', { reps: 4, rir: 0, rirAssumed: false });
    const fb = fallBack(failed, up.raised, 'r1', exerciseById('machine-chest-press'))!;
    expect(fb).toBeDefined();
    expect(fb.exercise.rows.slice(2).map((r) => r.weightKg)).toEqual([45, 45, 45]);
    expect(fb.exercise.rows.slice(2)).toEqual(ex.rows.slice(2));
    // De mislukte set zelf blijft wat je deed.
    expect(fb.exercise.rows[1]).toBe(failed.rows[1]);
    expect(fb.text).toBe('Te zwaar. De rest weer op 45 kg.');
    // Alleen de mislukte set houdt zijn pijl: hij ging echt zwaarder.
    expect(fb.raised!.rows.map((rr) => rr.rowId)).toEqual(['r1']);
  });

  it('binnen het bereik is niet mislukt, ook als het minder was dan verwacht', () => {
    const ex = done();
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const ok = tickWith(up.exercise, 'r1', { reps: 6, rir: 1, rirAssumed: false });
    expect(fallBack(ok, up.raised, 'r1', exerciseById('machine-chest-press'))).toBeUndefined();
  });

  it('twee stappen omhoog: doorgestreept blijft het eerste gewicht, mislukken gaat naar het vorige', () => {
    const ex = done();
    const first = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const better = tickWith(first.exercise, 'r1', { reps: 14, rir: 2, rirAssumed: false });
    const second = raiseHeavier(better, 'r1', ctx(), first.raised)!;
    const r2 = second.exercise.rows[2].weightKg!;
    expect(r2).toBeGreaterThan(55);
    expect(raisedFrom(second.exercise, second.raised, 'r2')).toBe(45);
    const failed = tickWith(second.exercise, 'r2', { reps: 3, rir: 0, rirAssumed: false });
    const fb = fallBack(failed, second.raised, 'r2', exerciseById('machine-chest-press'))!;
    expect(fb.exercise.rows[3].weightKg).toBe(first.exercise.rows[3].weightKg);
    expect(raisedFrom(fb.exercise, fb.raised, 'r3')).toBe(45);
  });
});

describe('de instelling (I-398)', () => {
  it('Zelf zetten is de standaard; een oude uit-schakelaar blijft Uit, Eerst vragen is te kiezen', () => {
    expect(resolveStrengthSettings({}).heavierMode).toBe('zelf');
    expect(resolveStrengthSettings({ adjustHeavier: true }).heavierMode).toBe('zelf');
    expect(resolveStrengthSettings({ adjustHeavier: false })).toMatchObject({ heavierMode: 'uit', adjustHeavier: false });
    expect(resolveStrengthSettings({ heavierMode: 'vragen' })).toMatchObject({ heavierMode: 'vragen', adjustHeavier: true });
  });
});

describe('na het afvinken in vaste volgorde (I-398, Lookout)', () => {
  const opts = (raised?: Raised) => ({ reckon: { ...ctx(), on: true }, adjust: ctx(), raised, self: true });

  it('een mislukte zwaardere set: de rest terug, meerekenen raakt de rest niet, en de melding klopt met de rijen', () => {
    const first = settleAfterTick(tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false }), 'r0', opts());
    expect(first.raisedNow).toBe(true);
    // 55 x 5 met 1 over, onder de 6: meerekenen alleen zou set 3 op 50 zetten, en terugzetten liet hem dan staan
    // terwijl de melding 45 zei (wat Lookout zag). Met de vaste volgorde gaat alles terug naar 45.
    const failed = tickWith(first.exercise, 'r1', { reps: 5, rir: 1, rirAssumed: false });
    expect(reckonAfterTick(failed, 'r1', { ...ctx(), on: true }).rows[2].weightKg).toBe(50);
    const s = settleAfterTick(failed, 'r1', opts(first.raised));
    expect(s.reckoned).toBe(false);
    expect(s.exercise.rows.slice(2).map((r) => r.weightKg)).toEqual([45, 45, 45]);
    expect(s.exercise.rows.slice(2)).toEqual(press().rows.slice(2));
    expect(s.fellText).toBe('Te zwaar. De rest weer op 45 kg.');
    for (const r of s.exercise.rows.slice(2)) expect(s.fellText).toContain(formatNumberNL(r.weightKg!, 2));
  });

  it('zonder zelf zetten alleen meerekenen, zoals voor I-398', () => {
    const ex = tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });
    const s = settleAfterTick(ex, 'r0', { ...opts(), self: false });
    expect(s.raisedNow).toBe(false);
    expect(s.exercise).toEqual(reckonAfterTick(ex, 'r0', { ...ctx(), on: true }));
  });
});

describe('het verloop bij Zelf zetten zegt niet dat je koos (I-398, Warden)', () => {
  it('Forge zette het na set 1: "Zwaarder gezet", nooit "je koos Zwaarder"; de afgevinkte set zelf staat er niet in', () => {
    const ex = tickWith(press(), 'r0', { reps: 18, rir: 3, rirAssumed: false });
    const up = settleAfterTick(ex, 'r0', { reckon: { ...ctx(), on: true }, adjust: ctx(), self: true });
    let n = 0;
    const events = deriveChanges([ex], [up.exercise], { kind: 'meegerekend', via: { slot: 's', rowId: 'r0' } }, 1, () => `e${n++}`);
    expect(events.map((e) => e.rowId)).toEqual(['r1', 'r2', 'r3', 'r4']);
    for (const e of events) {
      expect(becauseText(e)).toBe('Zwaarder gezet: je vorige set ging beter dan Forge vroeg.');
      expect(becauseText(e)).not.toContain('je koos');
    }
  });
  it('ForgeWorkout zet bij zelf zetten en terugzetten de oorzaak meegerekend, niet bijgestuurd', () => {
    const tickPart = workoutSource.slice(workoutSource.indexOf('const settled = settleAfterTick'), workoutSource.indexOf('const self = { fell'));
    expect(tickPart).toContain("kind: 'meegerekend'");
    expect(tickPart).not.toContain("kind: 'bijgestuurd'");
    const rirPart = workoutSource.slice(workoutSource.indexOf('function chooseQuickRir'), workoutSource.indexOf('function chooseClean'));
    expect(rirPart).not.toContain("kind: 'bijgestuurd'");
  });
});

describe('Hoeveel over? na een stap op een aangenomen RIR (I-398, Warden)', () => {
  it('neemt de stap van die set terug, behalve sets die bezig zijn of die je aanraakte', () => {
    const ex = tickWith(press(), 'r0', { reps: 18 });
    const up = raiseHeavier(ex, 'r0', ctx(), undefined)!;
    const typed = { ...up.exercise, rows: up.exercise.rows.map((r) => (r.id === 'r4' ? { ...r, weightKg: 60, edited: true } : r)) };
    const back = unraiseStep(typed, up.raised, 'r0', ['r1'])!;
    expect(back.exercise.rows[1].weightKg).toBe(55);
    expect(back.exercise.rows.slice(2, 4)).toEqual(ex.rows.slice(2, 4));
    expect(back.exercise.rows[4].weightKg).toBe(60);
    expect(['r1', 'r2', 'r3', 'r4'].filter((id) => raisedFrom(back.exercise, back.raised, id) !== undefined)).toEqual(['r1']);
    // Een stap van een andere set raakt dit niet.
    expect(unraiseStep(typed, up.raised, 'r1')).toBeUndefined();
  });
});

describe('de hele keten zoals ForgeWorkout hem aanroept (I-398, Lookout herhaling)', () => {
  const o = (raised?: Raised) => ({ reckon: { ...ctx(), on: true }, adjust: ctx(), raised, self: true });
  // Afvinken (tickRow), dan settleAfterTick; daarna Hoeveel over? (settleAfterRir). Precies zoals tick en chooseQuickRir.
  function run(start: WorkoutExercise = press()) {
    let ex = start;
    let raised: Raised | undefined;
    const tick = (id: string, patch: Partial<WorkoutRow>) => {
      const s = settleAfterTick(tickWith(ex, id, patch), id, o(raised));
      ex = s.exercise;
      if (s.raisedChanged) raised = s.raised;
      return s;
    };
    const rir = (id: string, n: number) => {
      const s = settleAfterRir(ex, id, n, o(raised));
      ex = s.exercise;
      if (s.raisedChanged) raised = s.raised;
      return s;
    };
    return { tick, rir, get ex() { return ex; }, get raised() { return raised; } };
  }

  it('Lookout: bank 60 x 12, 3 over; set 2 op 67,5 x 3 en daarna 0 over: melding en rijen zeggen allebei 60', () => {
    const bt = { weightKg: 60, repsLow: 6, repsHigh: 10, rir: 2 };
    const brow = (i: number): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: bt, weightKg: 60, reps: 8, forgeReps: 8, forgeKg: 60, done: false });
    const bench: WorkoutExercise = { slot: 's', exerciseId: 'bench-press', name: 'Bankdrukken', known: true, rows: [0, 1, 2, 3].map(brow), restSec: 180, timed: false, strengthKg: 78, fatiguePerSet: 0.03 };
    const c = run(bench);
    c.tick('r0', { reps: 12 });
    c.rir('r0', 3);
    expect(c.ex.rows[1].weightKg).toBe(67.5);
    const fell = c.tick('r1', { reps: 3 });
    expect(fell.fellText).toBe('Te zwaar. De rest weer op 60 kg.');
    // Wat Lookout zag: meerekenen na Hoeveel over? zette set 3 nog eens op 55.
    expect(reckonAfterTick(updateRow(c.ex, 'r1', { rir: 0 }), 'r1', { ...ctx(), on: true }).rows[2].weightKg).toBe(55);
    const after = c.rir('r1', 0);
    expect(after.reckoned).toBe(false);
    expect(c.ex.rows[1].rir).toBe(0);
    expect(c.ex.rows.slice(2).map((r) => r.weightKg)).toEqual([60, 60]);
    expect(c.ex.rows.slice(2)).toEqual(bench.rows.slice(2));
  });

  it('zonder mislukte set rekent Hoeveel over? gewoon mee, en 0 over op set 1 neemt de stap terug', () => {
    const c = run();
    c.tick('r0', { reps: 12 });
    const before = c.ex.rows[2].weightKg;
    const s = c.rir('r0', 0);
    expect(s.undone || !c.raised).toBe(true);
    expect(c.ex.rows[2].weightKg).toBeLessThanOrEqual(before!);
  });
});
