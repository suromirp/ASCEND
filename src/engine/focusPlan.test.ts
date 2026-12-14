import { describe, expect, it } from 'vitest';
import { regionDays } from './blockLayout';
import { PHASE_BERG } from './programLayout';
import { FOCUS_ORDER } from './focusAdvice';
import { focusDayKinds, focusPlaces, focusPlan, focusVerdict, ownTargets, regionCapacity, UPPER_HEAVY_FOUR, type FocusPlanInput } from './focusPlan';
import { slimTargets } from './forgeSlim';
import { FOCUS_LEVEL_GROUPS, type BudgetChange } from './strengthSettings';

// Krachtblok-wizard fase 1 (docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md, 3.3 tot 3.7). Tot fase 4
// rekent focusPlan met niveau Gevorderd.

const plan = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => focusPlan({ aim: 'hypertrofie', levels: {}, ...input });
const sum = (groups: Partial<Record<string, number>>) => Object.values(groups).reduce<number>((n, v) => n + (v ?? 0), 0);

describe('de groepen', () => {
  it('de nadruk volgt FOCUS_ORDER, met de romp erachter', () => {
    expect([...FOCUS_LEVEL_GROUPS]).toEqual([...FOCUS_ORDER, 'romp']);
  });
});

describe('E1.6: de vier voorbeelden uit 3.7', () => {
  it('3 keer 60 minuten, borst op Meer: 47 van 48', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer' } });
    expect(p.groups).toEqual({ rug: 9, borst: 15, schouders: 5, armen: 3, benen: 9, bil: 3, kuit: 3 });
    expect(p.total).toBe(47);
    expect(p.capacity).toBe(48);
    expect(p.places).toBe(1);
    expect(p.used).toBe(1);
    expect(p.refused).toEqual([]);
    expect(p.lowered).toEqual(['rug', 'schouders', 'armen', 'benen', 'bil', 'kuit']);
  });
  it('4 keer 60 minuten, rug, borst en armen op Meer: 60 van 64, niets zakt', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(p.total).toBe(60);
    expect(p.capacity).toBe(64);
    expect(p.places).toBe(3);
    expect(p.lowered).toEqual([]);
  });
  it('5 trainingen, borst, rug en benen op Meer: 63 van 80 (E1.8: de 17 over worden niet opgevuld)', () => {
    const p = plan({ days: 5, minutes: 60, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 4, benen: 15, bil: 4, kuit: 4 });
    expect(p.total).toBe(63);
    expect(p.capacity - p.total).toBe(17);
  });
  it('4 trainingen, Sterk voor de berg, twee beenzware loopdagen, rug op Meer: 51 van 64', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 6, schouders: 6, armen: 4, benen: 8, bil: 4, kuit: 6, romp: 2 });
    expect(p.total).toBe(51);
    // Benen op Meer staat uit.
    expect(plan({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer', benen: 'meer' } }).refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'lopen']]);
  });
});

// Fase 2b (docs/beslissingen/2026-12-05-krachtblok-fase-2b-capaciteit.md): de ruimte per streek uit de dagsoorten.
describe('E1.6 met dagsoorten: de vier voorbeelden met de opzet die de week kiest', () => {
  const withKinds = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => {
    const full: FocusPlanInput = { aim: 'hypertrofie', levels: {}, ...input };
    return focusPlan({ ...full, dayKinds: focusDayKinds(full) });
  };

  it('voorbeeld 1, 3 en 4 zijn gelijk aan 3.7, met en zonder dagsoorten', () => {
    const cases: (Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>)[] = [
      { days: 3, minutes: 60, levels: { borst: 'meer' } },
      { days: 5, minutes: 60, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } },
      { aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } },
    ];
    for (const input of cases) {
      const a = withKinds(input);
      const b = plan(input);
      expect(a.groups, JSON.stringify(input)).toEqual(b.groups);
      expect(a.refused).toEqual(b.refused);
    }
    expect(focusDayKinds({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } })).toEqual(['boven', 'onder', 'boven', 'onder_licht']);
  });

  it('voorbeeld 2: Automatisch kiest boven, onder, boven, zonder benen, en dan gelden de waarden van 3.7', () => {
    const input: FocusPlanInput = { aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } };
    expect(focusDayKinds(input)).toEqual([...UPPER_HEAVY_FOUR]);
    const p = withKinds(input);
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(p.regions).toEqual({ upper: 48, lower: 16 });
    expect(p.refused).toEqual([]);
    expect(p.lowered).toEqual([]);
  });

  it('voorbeeld 2 met boven en onder gekozen: rug en borst zakken naar 12, armen op Meer valt af met de reden', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, dayKinds: ['boven', 'onder', 'boven', 'onder'] });
    expect(p.regions).toEqual({ upper: 32, lower: 32 });
    expect(p.groups).toEqual({ rug: 12, borst: 12, schouders: 4, armen: 3, benen: 10, bil: 4, kuit: 4 });
    expect(p.levels.armen).toBe('normaal');
    expect(p.used).toBe(2);
    expect(p.refused).toEqual([{ group: 'armen', reason: 'past_niet', text: 'Geen plek meer: armen op Meer past niet in 2 trainingen voor je bovenlichaam.' }]);
    expect(p.fits).toBe(true);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, layout: 'upper_lower' })).toEqual(['boven', 'onder', 'boven', 'onder']);
  });

  it('alleen het bovenlichaam zakt; benen, bil en kuit blijven staan', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer' }, dayKinds: ['boven', 'onder', 'boven', 'onder'] });
    expect(p.groups).toMatchObject({ benen: 10, bil: 4, kuit: 4 });
    expect(p.lowered.every((g) => ['rug', 'borst', 'schouders', 'armen'].includes(g))).toBe(true);
  });

  it('Automatisch wisselt niet als benen en bil niet op één dag passen, en nooit zonder niveaus', () => {
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', benen: 'meer' } })).toEqual(['boven', 'onder', 'boven', 'onder']);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {} })).toEqual(['boven', 'onder', 'boven', 'onder']);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 3, minutes: 60, levels: { rug: 'meer' } })).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
  });

  it('heel lichaam: de streken hebben de ruimte van de week, dus niets verandert', () => {
    const input = { days: 3, minutes: 45, levels: { rug: 'meer' as const } };
    const a = plan({ ...input, dayKinds: ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'] });
    expect(a.regions).toEqual({ upper: 36, lower: 36 });
    expect(a.groups).toEqual(plan(input).groups);
  });

  it('regionCapacity telt de dagen per streek keer de sets per training', () => {
    expect(regionCapacity(['boven', 'onder', 'boven', 'onder_licht', 'zonder_benen'], 75)).toEqual({ upper: 60, lower: 40 });
    expect(regionCapacity(['heel_zwaar', 'heel_zonder_benen'], 60)).toEqual({ upper: 32, lower: 16 });
  });
});

describe('E1.7: plekken, alles op Normaal (3.3)', () => {
  const cases: [number, number, number][] = [[2, 45, 0], [2, 60, 0], [2, 75, 1], [3, 45, 0], [3, 60, 1], [3, 75, 2], [4, 45, 1], [4, 60, 3], [4, 75, 3], [5, 45, 3], [5, 60, 3]];
  for (const [days, minutes, places] of cases) {
    it(`${days} keer ${minutes} minuten: ${places}`, () => {
      expect(focusPlaces({ aim: 'hypertrofie', days, minutes, levels: {} })).toBe(places);
    });
  }
  it('een grote groep op Onderhouden kan een plek erbij geven', () => {
    expect(focusPlaces({ aim: 'hypertrofie', days: 3, minutes: 60, levels: {} })).toBe(1);
    expect(focusPlaces({ aim: 'hypertrofie', days: 3, minutes: 60, levels: { benen: 'onderhouden' } })).toBe(2);
  });
  it('instelbaar: een vast aantal, en een plek minder bij veel lopen als je dat aanzet', () => {
    expect(focusPlaces({ aim: 'hypertrofie', days: 2, minutes: 45, levels: {}, places: 2 })).toBe(2);
    expect(focusPlaces({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {}, legHeavyDays: 3 })).toBe(3);
    expect(focusPlaces({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {}, legHeavyDays: 3, fewerPlacesWhenRunning: true })).toBe(2);
  });
  it('sets per training is instelbaar: 45 en 75 minuten rekenen naar verhouding', () => {
    expect(plan({ days: 3, minutes: 45 }).capacity).toBe(36);
    expect(plan({ days: 3, minutes: 75 }).capacity).toBe(60);
    expect(plan({ days: 3, minutes: 60, setsPerSession: 20 }).capacity).toBe(60);
  });
});

describe('E1.9: als het niet past', () => {
  it('stap 1: Normaal zakt per ronde tot de bodem (groot 6, schouders 4, de rest 3)', () => {
    const p = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    expect(p.capacity).toBe(40);
    expect(p.groups).toEqual({ rug: 15, borst: 6, schouders: 4, armen: 3, benen: 6, bil: 3, kuit: 3 });
    expect(p.refused).toEqual([]);
  });
  it('stap 2: dan zakt Meer tot 12 (kleine groepen naar verhouding)', () => {
    // 3 keer 60 met twee plekken (instelling): 31 min 12 plus 30 is 49, een te veel; rug en borst naar 12 past.
    const p = plan({ days: 3, minutes: 60, places: 2, levels: { rug: 'meer', borst: 'meer' } });
    expect(p.groups.rug).toBeLessThan(15);
    expect(p.groups.rug).toBeGreaterThanOrEqual(12);
    expect(p.total).toBeLessThanOrEqual(48);
    expect(p.refused).toEqual([]);
    expect(p.groups.benen).toBe(6);
  });
  it('stap 3: past het dan nog niet, dan een weigering met reden', () => {
    const p = plan({ days: 2, minutes: 60, places: 1, levels: { rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['rug', 'past_niet']]);
    expect(p.refused[0].text).toBe('Geen plek meer: rug op Meer past niet in 2 trainingen van 60 minuten.');
    expect(p.levels.rug).toBe('normaal');
    expect(p.fits).toBe(true);
  });
  it('stap 4: zonder Meer zakt alles naar Onderhouden, bij 2 keer 45 minuten (24 tegen 31)', () => {
    const p = plan({ days: 2, minutes: 45 });
    expect(p.capacity).toBe(24);
    expect(p.holding).toBe(true);
    expect(p.total).toBeLessThanOrEqual(24);
    expect(p.groups).toEqual({ rug: 4, borst: 4, schouders: 4, armen: 2, benen: 4, bil: 2, kuit: 3 });
    expect(p.holdingText).toBe('In deze week houd je vast wat je hebt. Groeien vraagt meer tijd.');
  });
  it('wat je zelf op Onderhouden zet zakt nooit verder', () => {
    const p = plan({ days: 2, minutes: 45, levels: { schouders: 'onderhouden' } });
    expect(p.groups.schouders).toBe(4);
    const q = plan({ days: 3, minutes: 60, levels: { borst: 'meer', armen: 'onderhouden' } });
    expect(q.groups.armen).toBe(2);
    expect(q.lowered).not.toContain('armen');
  });
});

describe('weigeren', () => {
  it('E1.10: een vierde groep op Meer weigert de motor', () => {
    const p = plan({ days: 5, minutes: 75, places: 3, levels: { rug: 'meer', borst: 'meer', schouders: 'meer', armen: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['armen', 'te_veel']]);
    expect(p.refused[0].text).toBe('Hoogstens drie groepen op Meer.');
    expect(p.used).toBe(3);
    expect(p.groups.armen).toBe(4);
  });
  it('R1: benen en bil samen op Meer kosten één plek', () => {
    const p = plan({ days: 3, minutes: 75, levels: { benen: 'meer', bil: 'meer' } });
    expect(p.used).toBe(1);
    expect(p.refused).toEqual([]);
    expect(p.levels.bil).toBe('meer');
  });
  it('R3: benen op Meer in een fase waarin dat niet mag', () => {
    const p = plan({ days: 4, minutes: 60, phaseId: PHASE_BERG, levels: { benen: 'meer', rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'fase']]);
    expect(p.refused[0].text).toBe('Benen op Meer past niet in deze fase van je doel.');
    expect(p.groups.rug).toBe(15);
  });
  it('R4: twee beenzware loopdagen weigert benen en bil op Meer; drie zet de benen op hoogstens 6', () => {
    const two = plan({ days: 4, minutes: 60, legHeavyDays: 2, levels: { benen: 'meer', bil: 'meer' } });
    expect(two.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'lopen'], ['bil', 'lopen']]);
    // Uit te zetten: Benen sparen bij veel lopen.
    expect(plan({ days: 4, minutes: 60, legHeavyDays: 2, spareLegs: false, levels: { benen: 'meer' } }).refused).toEqual([]);
    const three = plan({ days: 4, minutes: 60, legHeavyDays: 3 });
    expect(three.groups.benen).toBe(6);
    expect(three.targets.quadriceps).toBe(6);
    expect(three.targets.glutes).toBe(6);
  });
  it('I-426: Meer dat op één beendag niets oplevert wordt geweigerd, met de reden, en kost geen plek', () => {
    // Boven, onder, boven: één beendag, dus hoogstens 10 sets per spier. Benen Normaal is al 10: Meer geeft niets.
    const kinds = ['boven', 'onder', 'boven'] as const;
    const base = { days: 3, minutes: 75, legHeavyDays: 2, spareLegs: false, dayKinds: kinds } as const;
    const p = plan({ ...base, levels: { benen: 'meer', rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'een_dag']]);
    expect(p.refused[0].text).toBe('Benen op Meer past niet op één beendag. Meer vraagt een tweede beenmoment.');
    expect(p.levels.benen).toBe('normaal');
    expect(p.groups.benen).toBe(10);
    expect(p.groups.rug).toBe(15);
    // De plek van benen is niet uitgegeven: rug en borst kunnen nog op Meer.
    expect(plan({ ...base, levels: { benen: 'meer', rug: 'meer', borst: 'meer' } }).used).toBe(2);
    // Met een tweede dag voor de benen geldt het niet.
    expect(plan({ days: 4, minutes: 60, dayKinds: ['onder', 'boven', 'onder', 'boven'], levels: { benen: 'meer' } }).refused).toEqual([]);
    // Bij Kracht (Normaal 8, Meer 10) geeft Meer op één beendag nog 2 sets: dat mag.
    expect(plan({ aim: 'kracht', days: 3, minutes: 75, dayKinds: kinds, levels: { benen: 'meer' } }).refused).toEqual([]);
    // Zonder dagsoorten rekent focusPlan met de week en verandert er niets.
    expect(plan({ ...base, dayKinds: undefined, levels: { benen: 'meer' } }).refused).toEqual([]);
  });
  it('R6: kuit op Onderhouden kan niet; borst op Meer bij de berg ook niet', () => {
    const p = plan({ days: 3, minutes: 60, levels: { kuit: 'onderhouden' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['kuit', 'geen_onderhouden']]);
    expect(p.levels.kuit).toBe('normaal');
    const b = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: { borst: 'meer' } });
    expect(b.refused.map((r) => [r.group, r.reason])).toEqual([['borst', 'geen_meer']]);
  });
  it('meer op Meer dan er plekken zijn: de laatste in de volgorde valt af', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer', kuit: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['kuit', 'geen_plek']]);
    expect(p.refused[0].text).toBe('Geen plek meer: 1 plek bij 3 trainingen van 60 minuten.');
  });
  it('R10: minder trainingen met drie groepen op Meer: de uitkomst zegt welke niet meer past', () => {
    const levels = { rug: 'meer', borst: 'meer', armen: 'meer' } as const;
    expect(plan({ days: 4, minutes: 60, levels }).refused).toEqual([]);
    const p = plan({ days: 3, minutes: 60, levels });
    expect(p.refused.map((r) => r.group)).toEqual(['borst', 'armen']);
    expect(p.used).toBe(1);
  });
});

describe('van groep naar spier', () => {
  it('R2: rug op Meer en schouders op Onderhouden: schouders achter krijgt het hoogste', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', schouders: 'onderhouden' } });
    expect(p.targets.rear_delts).toBe(15);
    expect(p.targets.side_delts).toBe(4);
  });
  it('de armen krijgen de helft van de sets van roeien en drukken erbij', () => {
    const p = plan({ days: 4, minutes: 60 });
    expect(p.targets.biceps).toBe(4 + 10 / 2);
    expect(p.targets.triceps).toBe(4 + 10 / 2);
    expect(p.targets.glutes).toBe(10);
    expect(p.targets.calves).toBe(4);
    expect(p.targets.core).toBe(0);
  });
  it('R5: Onderhouden bij schouders, armen en bil, en de kleine groepen op de bodem: minstens 4 met de halve sets erbij', () => {
    const low = plan({ days: 2, minutes: 45, levels: { schouders: 'onderhouden', armen: 'onderhouden', bil: 'onderhouden' } });
    for (const m of ['side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes'] as const) expect(low.targets[m], m).toBeGreaterThanOrEqual(4);
    const floor = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    for (const m of ['side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes'] as const) expect(floor.targets[m], m).toBeGreaterThanOrEqual(4);
  });
  it('R5 geldt niet voor de kuit: op de bodem blijft hij 3 en voorbeeld 1 uit 3.7 blijft 47 van 48', () => {
    // De kuit krijgt van geen grote oefening iets erbij; hoger maken zou voorbeeld 1 op 48 van 48 zetten.
    const floor = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    expect(floor.groups.kuit).toBe(3);
    expect(floor.targets.calves).toBe(3);
    const first = plan({ days: 3, minutes: 60, levels: { borst: 'meer' } });
    expect(first.groups.kuit).toBe(3);
    expect(first.total).toBe(47);
  });
  it('E1.16: Sterk voor de berg, rug op Meer 15 voor brede rug en bovenrug, schouders op Meer 9', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 75, levels: { rug: 'meer', schouders: 'meer' } });
    expect(p.targets.lats).toBe(15);
    expect(p.targets.upper_back).toBe(15);
    expect(p.targets.side_delts).toBe(9);
    // De bovengrens bij de berg: schouders achter 9.
    expect(p.targets.rear_delts).toBe(9);
    expect(p.targets.core).toBe(2);
    expect(p.targets.tibialis).toBe(2);
  });
  it('maxima per doel gelden ook hier', () => {
    const p = plan({ aim: 'kracht', days: 5, minutes: 75, levels: { rug: 'meer', armen: 'meer' } });
    for (const m of ['lats', 'biceps', 'triceps'] as const) expect(p.targets[m], m).toBeLessThanOrEqual(10);
  });
  it('alles op Normaal bij de berg ligt dicht bij de vaste bergwaarden', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 60 });
    const fixed = slimTargets('lopen_bergen');
    for (const m of ['quadriceps', 'hamstrings', 'glutes', 'calves', 'chest', 'lats', 'upper_back', 'side_delts', 'core', 'tibialis'] as const) expect(p.targets[m], m).toBe(fixed[m]);
  });
  it('fitheid: Normaal 6 en Meer 9 voor de grote groepen', () => {
    const p = plan({ aim: 'fitheid', days: 3, minutes: 60, levels: { rug: 'meer' } });
    expect(p.groups.rug).toBe(9);
    expect(p.groups.borst).toBe(6);
  });
});

describe('E1.14: een eigen doel uit Week per spier gaat voor het niveau', () => {
  const row = (date: string, muscle: BudgetChange['muscle'], to: number, reason = 'zelf ingesteld'): BudgetChange => ({ date, muscle, from: 10, to, reason });
  it('de laatste rij per spier vanaf het begin van het blok telt; terug naar het niveau telt niet', () => {
    const rows = [row('2026-11-01', 'chest', 18), row('2026-12-02', 'chest', 12), row('2026-12-03', 'biceps', 8), row('2026-12-04', 'biceps', 8, 'terug naar het niveau')];
    expect(ownTargets(rows, '2026-12-01')).toEqual({ chest: 12 });
    const p = plan({ days: 4, minutes: 60, own: ownTargets(rows, '2026-12-01') });
    expect(p.targets.chest).toBe(12);
    expect(p.groups.borst).toBe(10);
  });
  it('R9: budgetChanges blijft in volgorde en ongewijzigd', () => {
    const rows = [row('2026-12-02', 'chest', 12), row('2026-12-03', 'chest', 14)];
    const copy = JSON.parse(JSON.stringify(rows));
    ownTargets(rows, '2026-12-01');
    expect(rows).toEqual(copy);
  });
});

describe('E1.11: het oordeel in woorden', () => {
  const cases: [number, string][] = [[3, 'te weinig'], [4, 'vasthouden'], [5, 'vasthouden'], [6, 'genoeg om vooruit te gaan'], [9, 'genoeg om vooruit te gaan'], [10, 'genoeg om te groeien'], [12, 'genoeg om te groeien'], [13, 'ruim'], [20, 'ruim']];
  for (const [sets, text] of cases) it(`${sets}: ${text}`, () => expect(focusVerdict(sets).text).toBe(text));
  it('alleen te weinig is let op', () => {
    expect(focusVerdict(3).warn).toBe(true);
    expect(focusVerdict(4).warn).toBe(false);
  });
});

describe('deterministisch', () => {
  it('zelfde invoer, zelfde uitkomst', () => {
    const input: FocusPlanInput = { aim: 'hypertrofie', days: 3, minutes: 60, levels: { borst: 'meer' } };
    expect(focusPlan(input)).toEqual(focusPlan(input));
    expect(sum(focusPlan(input).groups)).toBe(focusPlan(input).total);
  });
});

// I-426, de invariant: focusPlan belooft nooit meer sets per week dan de dagen van de streek keer het plafond van 10 per
// spier per training kunnen dragen. Anders belooft het plan sets die de week niet plant en geeft het een plek uit.
describe('I-426: focusPlan belooft nooit meer dan het plafond per training toelaat', () => {
  const AIMS = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const;
  const LEVELS: FocusPlanInput['levels'][] = [{}, { benen: 'meer' }, { rug: 'meer', benen: 'meer' }, { rug: 'meer', borst: 'meer', bil: 'meer' }, { benen: 'meer', bil: 'meer', kuit: 'meer' }];
  it('geen groep boven de dagen van de streek keer 10 sets per week', () => {
    let checked = 0;
    for (const aim of AIMS) for (const days of [2, 3, 4, 5]) for (const minutes of [30, 60, 90]) for (const levels of LEVELS) for (const legHeavyDays of [0, 2, 3]) for (const spareLegs of [true, false]) {
      const full: FocusPlanInput = { aim, days, minutes, levels, legHeavyDays, spareLegs };
      const kinds = focusDayKinds(full);
      const p = focusPlan({ ...full, dayKinds: kinds });
      const region = regionDays(kinds);
      const rooms = { benen: region.lower, bil: region.lower, rug: region.upper, borst: region.upper, schouders: region.upper, armen: region.upper } as const;
      for (const [g, n] of Object.entries(rooms) as [keyof typeof rooms, number][]) {
        if (n > 0 && p.groups[g] !== undefined) expect(p.groups[g], `${aim} ${days}d ${minutes}m ${g} ${JSON.stringify(levels)} ${kinds.join(',')}`).toBeLessThanOrEqual(n * 10);
      }
      checked++;
      // Meer geeft minstens één set meer dan Normaal, of is geweigerd.
      const normal = focusPlan({ ...full, levels: {}, dayKinds: kinds });
      for (const g of FOCUS_LEVEL_GROUPS) {
        if (p.levels[g] === 'meer' && p.groups[g] !== undefined && normal.groups[g] !== undefined) expect(p.groups[g], `Meer ${aim} ${days}d ${minutes}m ${g} ${JSON.stringify(levels)} ${kinds.join(',')}`).toBeGreaterThan(normal.groups[g]!);
      }
    }
    expect(checked).toBe(AIMS.length * 4 * 3 * LEVELS.length * 3 * 2);
  });
});
