import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import type { MuscleGroup } from '../models/exercise';
import { parseReps } from './forgeWorkout';
import { FOCUS_ORDER } from './focusAdvice';
import type { FocusLevelGroup } from './strengthSettings';
import { CORE_MIN_SETS_KRACHT, dayKindsFor, layoutKinds, layoutsFor, repsKindOf, weekFromRules, type WeekRulesInput } from './weekFromRules';

// Krachtblok-wizard fase 2 (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md): de week uit de regel met
// niveaus per groep, een vaste opzet en "Herhalingen volgen je doel". Nagemaakte invoer.

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
const BY_NAME = new Map(EXERCISES.map((e) => [e.name, e]));
const nameOf = (id: string) => BY_ID.get(id)!.name;
const slotsOf = (input: WeekRulesInput) => weekFromRules(input).days.flatMap((d) => d.slots);

// E2.2: de eigen spieren van elke groep. De bil deelt de bilspier met de benen; zijn doel is dus de hoogste van de
// twee (focusPlan.ts). Achterkant schouder telt bij rug en schouders mee en is hier geen eigen maat.
const OWN: Record<FocusLevelGroup, readonly MuscleGroup[]> = {
  rug: ['lats', 'upper_back'], borst: ['chest'], schouders: ['side_delts'], armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings'], bil: ['glutes'], kuit: ['calves'], romp: ['core'],
};

// De vier voorbeelden van 3.7.
const EXAMPLES: Record<string, WeekRulesInput> = {
  'voorbeeld 1': { days: 3, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer' } },
  'voorbeeld 2': { days: 4, minutes: 60, aim: 'hypertrofie', levels: { rug: 'meer', borst: 'meer', armen: 'meer' } },
  'voorbeeld 3': { days: 5, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer', rug: 'meer', benen: 'meer' } },
  'voorbeeld 4': { days: 4, minutes: 60, aim: 'lopen_bergen', levels: { rug: 'meer' }, runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] },
};

// I-418 (één telwijze): Sets per training telt de sets zoals je ze doet, en bij het advies (16 per uur) past het plan van
// deze voorbeelden niet meer helemaal (dat staat in setsPerTraining.test.ts). De voorbeelden hieronder zijn gemaakt voor
// ongeveer 20 sets in een uur; daar blijft de week binnen 2 sets van het plan. Het plan zelf (wat gevraagd wordt) blijft
// op het advies staan.
const at20 = (k: string): WeekRulesInput => ({ ...EXAMPLES[k], setsPerSession: 20 });

// Per spier wat de week werkelijk plant (met de halve sets van helpers, zoals 3.8 zegt) min wat het plan vraagt.
// Alleen afwijkingen groter dan 2, afgerond op een halve set.
function beyondTwo(input: WeekRulesInput): string[] {
  const w = weekFromRules(input);
  const out: string[] = [];
  for (const g of Object.keys(w.plan!.groups) as FocusLevelGroup[]) {
    for (const m of OWN[g]) {
      const diff = Math.round((w.week[m] - w.targets[m]) * 2) / 2;
      if (Math.abs(diff) > 2) out.push(`${m} ${diff > 0 ? '+' : ''}${diff}`);
    }
  }
  return out;
}

describe('E2.2: de geplande sets tegen de vier voorbeelden van 3.7', () => {
  it('het doel per spier is de waarde van zijn groep (de armen met de halve sets van grote oefeningen erbij)', () => {
    for (const input of Object.values(EXAMPLES)) {
      const w = weekFromRules(input);
      const g = w.plan!.groups;
      for (const group of Object.keys(g) as FocusLevelGroup[]) {
        if (group === 'armen' || group === 'bil') continue;
        for (const m of OWN[group]) expect(w.targets[m], `${group} ${m}`).toBe(g[group]);
      }
      expect(w.targets.glutes).toBe(Math.max(g.benen ?? 0, g.bil ?? 0));
      for (const m of OWN.armen) expect(w.targets[m]).toBeGreaterThanOrEqual(g.armen!);
    }
  });

  it('voorbeeld 3.7 in getallen: wat het plan vraagt', () => {
    expect(weekFromRules(EXAMPLES['voorbeeld 1']).plan!.groups).toEqual({ rug: 9, borst: 15, schouders: 5, armen: 3, benen: 9, bil: 3, kuit: 3 });
    expect(weekFromRules(EXAMPLES['voorbeeld 2']).plan!.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(weekFromRules(EXAMPLES['voorbeeld 3']).plan!.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 4, benen: 15, bil: 4, kuit: 4 });
    expect(weekFromRules(EXAMPLES['voorbeeld 4']).plan!.groups).toEqual({ rug: 15, borst: 6, schouders: 6, armen: 4, benen: 8, bil: 4, kuit: 6, romp: 2 });
  });

  it('voorbeeld 2 en 4 blijven per spier binnen 2', () => {
    expect(beyondTwo(at20('voorbeeld 2'))).toEqual([]);
    expect(beyondTwo(at20('voorbeeld 4'))).toEqual([]);
  });

  // Bevinding fase 2 (docs/beslissingen/2026-12-05-krachtblok-fase-2-invulling.md), opgelost in fase 2b
  // (2026-12-05-krachtblok-fase-2b-capaciteit.md): focusPlan rekent de ruimte per streek uit de dagsoorten, en
  // Automatisch kiest bij voorbeeld 2 boven, onder, boven, zonder benen. Voorbeeld 1 en 3: de bil krijgt meer dan zijn
  // doel, omdat beenpers en Bulgaarse split squat de bil als hoofdspier raken; dat is werk dat de benen toch doen.
  it('de afwijkingen boven 2 zijn precies deze (verandert er een, dan opnieuw beoordelen)', () => {
    expect(beyondTwo(at20('voorbeeld 1'))).toEqual(['glutes +3.5']);
    expect(beyondTwo(at20('voorbeeld 3'))).toEqual(['glutes +5']);
    expect(beyondTwo(at20('voorbeeld 2'))).toEqual([]);
  });

  it('voorbeeld 2: boven, onder, boven, zonder benen; rug, borst en armen halen hun doel', () => {
    const two = weekFromRules(at20('voorbeeld 2'));
    expect(two.days.map((d) => d.kind).sort()).toEqual(['boven', 'boven', 'onder', 'zonder_benen']);
    for (const m of ['lats', 'upper_back', 'chest', 'biceps', 'triceps', 'side_delts'] as const) expect(two.short, m).not.toContain(m);
    // Hamstrings 9,3 van 10 is geen tekort meer (I-418 stap 3, onder ongeveer 80 procent): geen melding, wel in `short`.
    expect(two.notes.filter((n) => n.includes('meer past niet'))).toEqual([]);
    expect(two.short).toContain('hamstrings');
    expect(two.low).not.toContain('hamstrings');
    for (const d of two.days) expect(d.minutes).toBeLessThanOrEqual(60);
  });

  it('voorbeeld 2 met boven en onder gekozen: armen op Meer valt af in het plan, niet pas in de week', () => {
    const two = weekFromRules({ ...EXAMPLES['voorbeeld 2'], layout: 'upper_lower' });
    expect(two.days.map((d) => d.kind).sort()).toEqual(['boven', 'boven', 'onder', 'onder']);
    expect(two.plan!.groups).toEqual({ rug: 12, borst: 12, schouders: 4, armen: 3, benen: 10, bil: 4, kuit: 4 });
    expect(two.plan!.refused.map((r) => [r.group, r.reason])).toEqual([['armen', 'past_niet']]);
    // Twee bovenlichaamdagen van 20 sets dragen rug, borst en armen op 12 niet helemaal: dat tekort staat dan in `short`
    // (nooit stil, I-418), niet meer binnen 2.
    const tight = weekFromRules({ ...at20('voorbeeld 2'), layout: 'upper_lower' });
    for (const x of beyondTwo({ ...at20('voorbeeld 2'), layout: 'upper_lower' }).filter((y) => y.includes('-'))) expect(tight.short, x).toContain(x.split(' ')[0]);
  });

  it('nooit een tekort van meer dan 2 in de vier voorbeelden', () => {
    for (const k of ['voorbeeld 1', 'voorbeeld 2', 'voorbeeld 3', 'voorbeeld 4']) expect(beyondTwo(at20(k)).filter((x) => x.includes('-')), k).toEqual([]);
  });

  it('niveaus maken de focus overbodig: met levels telt `focus` niet mee', () => {
    const a = weekFromRules({ ...EXAMPLES['voorbeeld 1'], focus: 'benen' });
    const b = weekFromRules(EXAMPLES['voorbeeld 1']);
    expect(a.days).toEqual(b.days);
  });
});

describe('E2.3: herhalingen uit je doel in slot.reps', () => {
  it('Maximale kracht: de kern van elke dag 3 tot 6, de andere grote oefeningen 5 tot 8', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'kracht', repsFollowAim: true });
    for (const d of w.days) {
      const core = d.slots.find((s) => s.priority === 'core')!;
      expect(core.reps).toBe('3-6');
      for (const s of d.slots.filter((x) => x !== core && repsKindOf(BY_NAME.get(x.exerciseName)!) === 'groot')) expect(s.reps).toBe('5-8');
    }
  });

  // Aanvulling fase 2 (docs/beslissingen/2026-12-05-krachtblok-fase-2-aanvulling.md): de kern eerst minstens 3 sets.
  it('Maximale kracht met niveaus: de kern van elke dag heeft minstens 3 sets, ook bij 45 minuten', () => {
    for (const levels of [{}, { rug: 'meer' as const }, { benen: 'meer' as const, borst: 'meer' as const }]) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          const w = weekFromRules({ days, minutes, aim: 'kracht', repsFollowAim: true, levels });
          for (const d of w.days) {
            expect(d.slots.find((s) => s.priority === 'core')!.sets, `${JSON.stringify(levels)} ${days}x${minutes}`).toBeGreaterThanOrEqual(CORE_MIN_SETS_KRACHT);
            expect(d.minutes).toBeLessThanOrEqual(minutes);
            for (const s of d.slots) expect(s.sets).toBeLessThanOrEqual(5);
          }
        }
      }
    }
  });

  it('de kern eerst: bij 2 keer 45 valt de laatste kleine oefening weg voor de derde set van de kern', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'kracht', repsFollowAim: true, levels: {} });
    const heavy = w.days.find((d) => d.kind === 'heel_zwaar')!;
    expect(heavy.slots[0]).toMatchObject({ priority: 'core', sets: 3 });
    expect(heavy.slots.map((s) => s.exerciseName)).not.toContain(nameOf('overhead-triceps-extension'));
  });

  it('zonder niveaus (de week van fase 1) verandert de kern niet', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'kracht', repsFollowAim: true });
    expect(w.days.some((d) => d.slots.find((s) => s.priority === 'core')!.sets < CORE_MIN_SETS_KRACHT)).toBe(true);
  });

  it('Hypertrofie: grote oefeningen 6 tot 10, kleine 10 tot 15, kuit 12 tot 15', () => {
    const slots = slotsOf({ days: 4, minutes: 60, aim: 'hypertrofie', repsFollowAim: true });
    for (const s of slots) {
      const kind = repsKindOf(BY_NAME.get(s.exerciseName)!);
      expect(s.reps, s.exerciseName).toBe({ groot: '6-10', klein: '10-15', kuit: '12-15', scheen: '12-15', romp: '10-15', houding: '45s' }[kind]);
    }
  });

  it('Sterk voor de berg: kuit 12 tot 20', () => {
    const slots = slotsOf({ days: 3, minutes: 60, aim: 'lopen_bergen', repsFollowAim: true });
    expect(slots.find((s) => s.exerciseName === nameOf('standing-calf-raise'))?.reps).toBe('12-20');
  });

  it('Algemene fitheid: alles 8 tot 12 en hoogstens 3 sets per oefening', () => {
    for (const days of [2, 3, 4, 5]) {
      for (const s of slotsOf({ days, minutes: 75, aim: 'fitheid', repsFollowAim: true })) {
        expect(s.sets).toBeLessThanOrEqual(3);
        expect(s.reps).toBe('8-12');
      }
    }
  });

  it('met de instelling uit (of zonder): de drie teksten van nu, alleen de sets en oefeningen gelijk', () => {
    const on = weekFromRules({ days: 4, minutes: 60, aim: 'kracht', repsFollowAim: true });
    const off = weekFromRules({ days: 4, minutes: 60, aim: 'kracht', repsFollowAim: false });
    const none = weekFromRules({ days: 4, minutes: 60, aim: 'kracht' });
    expect(off.days).toEqual(none.days);
    expect(on.days.map((d) => d.slots.map((s) => [s.exerciseName, s.sets]))).toEqual(off.days.map((d) => d.slots.map((s) => [s.exerciseName, s.sets])));
    for (const s of off.days.flatMap((d) => d.slots)) expect(['6-10', '10-12', '12-15', '45s']).toContain(s.reps);
  });

  it('elk slot heeft een tekst die Forge kan lezen', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const s of slotsOf({ days: 4, minutes: 75, aim, repsFollowAim: true })) expect(parseReps(s.reps), `${aim} ${s.reps}`).toBeDefined();
    }
  });
});

describe('E2.9: een houding voor de romp staat als "45s"', () => {
  it('zonder kabel en rekstok wordt de romp de plank, op tijd', () => {
    const noCable = (id: string) => !['pallof-press', 'cable-crunch', 'hanging-leg-raise'].includes(id);
    for (const repsFollowAim of [true, false]) {
      const slots = slotsOf({ days: 3, minutes: 60, aim: 'lopen_bergen', allowed: (e) => noCable(e.id), repsFollowAim });
      const plank = slots.filter((s) => s.exerciseName === nameOf('plank'));
      expect(plank.length).toBeGreaterThan(0);
      for (const s of plank) {
        expect(s.reps).toBe('45s');
        expect(parseReps(s.reps)?.timedSec).toBe(45);
      }
    }
  });
});

describe('de opzet van de week (2.3 en 5.3)', () => {
  it('welke opzetten bij welk aantal passen', () => {
    expect(layoutsFor(2)).toEqual(['auto', 'full_body']);
    expect(layoutsFor(3)).toEqual(['auto', 'full_body', 'upper_lower_upper']);
    expect(layoutsFor(4)).toEqual(['auto', 'upper_lower']);
    expect(layoutsFor(5)).toEqual(['auto', 'upper_lower']);
  });

  it('een vaste opzet bij 3 dagen, en een die niet past rekent als Automatisch', () => {
    expect(layoutKinds('full_body', 3, 2, 'lopen_bergen')).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
    expect(layoutKinds('upper_lower_upper', 3, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'boven']);
    expect(layoutKinds('upper_lower_upper', 4, 0, 'hypertrofie')).toEqual(dayKindsFor(4, 0, 'hypertrofie'));
    expect(layoutKinds('auto', 3, 0, 'hypertrofie')).toEqual(dayKindsFor(3, 0, 'hypertrofie'));
    expect(layoutKinds(undefined, 5, 1, 'kracht')).toEqual(dayKindsFor(5, 1, 'kracht'));
  });

  it('Automatisch is gelijk aan geen opzet (E2.1)', () => {
    for (const days of [2, 3, 4, 5]) expect(weekFromRules({ days, minutes: 60, aim: 'hypertrofie', layout: 'auto' })).toEqual(weekFromRules({ days, minutes: 60, aim: 'hypertrofie' }));
  });

  it('Algemene fitheid kiest bij 3 trainingen altijd heel lichaam, ook met zware loopdagen', () => {
    expect(dayKindsFor(3, 2, 'fitheid')).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
    expect(dayKindsFor(3, 2, 'hypertrofie')).toEqual(['boven', 'onder', 'boven']);
  });
});

describe('randgevallen', () => {
  it('R13: heel lichaam bij 3 dagen naast drie zware loopdagen: een dag wordt licht en het voorbeeld zegt het', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', runs: [{ weekday: 0, kind: 'interval' }, { weekday: 2, kind: 'heuvel' }, { weekday: 4, kind: 'tocht' }] });
    expect(w.days.some((d) => d.kind === 'heel_licht')).toBe(true);
    expect(w.notes).toContain('Geen plek voor nog een zware beendag in deze week: die dag wordt licht.');
    for (const d of w.days) expect(d.slots.length).toBeGreaterThan(0);
  });

  it('R14: materiaal sluit de voorkeursoefening uit: de volgende uit de lijst, en geen lege training', () => {
    const out = new Set(['leg-press', 'machine-chest-press', 'lat-pulldown']);
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels: {}, allowed: (e) => !out.has(e.id) });
    const names = w.days.flatMap((d) => d.slots.map((s) => s.exerciseName));
    for (const id of out) expect(names).not.toContain(nameOf(id));
    expect(names).toContain(nameOf('dumbbell-bench-press'));
    expect(names).toContain(nameOf('hack-squat'));
    expect(names).toContain(nameOf('seated-cable-row'));
    for (const d of w.days) expect(d.slots.length).toBeGreaterThan(0);
  });

  it('R15: wat niet past in 2 keer 45 minuten staat in short en het overzicht zegt "meer past niet"', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'lopen_bergen', levels: {} });
    expect(w.short.length).toBeGreaterThan(0);
    expect(w.short).toContain('quadriceps');
    const note = w.notes.find((n) => n.startsWith('Je bovenbeen komt op'));
    expect(note).toMatch(/meer past niet in deze week\.$/);
    expect(w.lines.find((l) => l.muscle === 'quadriceps')!.done).toBeLessThan(w.lines.find((l) => l.muscle === 'quadriceps')!.target);
  });

  it('de nadruk in een zware loopweek: benen op Meer in de bergfase staan uit, de rest blijft', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen', phaseId: 'phase_3', levels: { benen: 'meer', rug: 'meer' } });
    expect(w.plan!.levels.benen).not.toBe('meer');
    expect(w.plan!.levels.rug).toBe('meer');
  });

  it('elke groep op Meer geeft een geldige week zonder lege training', () => {
    for (const g of FOCUS_ORDER) {
      for (const days of [2, 3, 4, 5]) {
        const w = weekFromRules({ days, minutes: 60, aim: 'hypertrofie', levels: { [g]: 'meer' }, repsFollowAim: true });
        expect(w.days.length).toBe(days);
        for (const d of w.days) {
          expect(d.slots.length, `${g} ${days}`).toBeGreaterThan(0);
          expect(d.minutes).toBeLessThanOrEqual(60);
        }
      }
    }
  });
});
