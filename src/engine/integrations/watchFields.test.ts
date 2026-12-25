import { describe, expect, it } from 'vitest';
import { WATCH_FACE, WATCH_MIN_CELL, WATCH_MODELS, type WatchModel } from '../../data/watchModels';
import {
  WATCH_KINDS,
  cleanWatchFieldStore,
  copyOfAdvice,
  WATCH_BOTH_TAKEN,
  canPickField,
  firstFreeSlot,
  pickField,
  restoreVersion,
  saveLine,
  resolveVersion,
  resolveWatchModel,
  storeWith,
  versionDiff,
  watchAdvice,
  watchFieldsShown,
  watchKindOf,
  watchSteps,
  withField,
  withFieldCount,
  withPageAdded,
  withPageRemoved,
} from './watchFields';

const model = resolveWatchModel(undefined);

describe('the data list per model', () => {
  it.each(Object.values(WATCH_MODELS))('$name: unique fields, each in a known group', (m) => {
    const ids = m.fields.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groups = new Set(m.groups.map((g) => g.id));
    expect(m.fields.every((f) => groups.has(f.group))).toBe(true);
    expect(m.fields.every((f) => /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(f.id))).toBe(true);
  });

  it.each(Object.values(WATCH_MODELS))('$name: every place is a tap target and falls within the round screen', (m) => {
    const mid = WATCH_FACE.size / 2;
    for (const count of [1, 2, 3, 4]) {
      const layout = m.layouts[count];
      expect(layout.cells).toHaveLength(count);
      expect(layout.main).toBeLessThan(count);
      for (const cell of layout.cells) {
        expect(cell.w).toBeGreaterThanOrEqual(WATCH_MIN_CELL);
        expect(cell.h).toBeGreaterThanOrEqual(WATCH_MIN_CELL);
        // Nothing smaller than 12 px, also when the drawing shrinks to 0.89.
        expect(cell.valueSize * 0.89).toBeGreaterThanOrEqual(12);
        for (const [x, y] of [[cell.x, cell.y], [cell.x + cell.w, cell.y], [cell.x, cell.y + cell.h], [cell.x + cell.w, cell.y + cell.h]]) {
          expect(Math.hypot(x - mid, y - mid)).toBeLessThanOrEqual(WATCH_FACE.radius);
        }
      }
      // Cells do not overlap.
      layout.cells.forEach((a, i) => layout.cells.slice(i + 1).forEach((b) => {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }));
      // The field you steer by has the largest figure.
      expect(layout.cells[layout.main].valueSize).toBe(Math.max(...layout.cells.map((c) => c.valueSize)));
    }
  });

  it.each(Object.values(WATCH_MODELS))('$name: every name and help is a whole text', (m) => {
    for (const f of m.fields) {
      // No cut-off name ("Gem") and no explanation that starts halfway a sentence.
      expect(f.label.length, f.id).toBeGreaterThanOrEqual(3);
      expect(f.label, f.id).not.toMatch(/^(Gem|Max|Min)\.?$/);
      if (f.note !== undefined) {
        expect(f.note, f.id).toMatch(/^[A-Z0-9]/);
        expect(f.note.endsWith('.'), f.id).toBe(true);
        expect(f.note, f.id).not.toMatch(/Alleen (bij )?hardlopen|intervaltraining/);
      }
      expect(f.short ?? f.label, f.id).not.toMatch(/[\u2013\u2014]/);
    }
    // A gauge belongs to the same activity as its number.
    for (const group of ['power', 'runningDynamics'] as const) expect(m.fields.filter((f) => f.group === group).every((f) => f.only === 'run')).toBe(true);
    expect(m.fields.find((f) => f.id === 'powerGauge')?.only).toBe('run');
    expect(m.pathInApp).not.toMatch(/Gegevensschermen|Activiteiten en apps/);
  });

  it('an unknown or broken model falls back to the first model', () => {
    expect(resolveWatchModel('bestaat-niet').id).toBe('fr255');
    expect(resolveWatchModel(42).id).toBe('fr255');
    expect(resolveWatchModel('constructor').id).toBe('fr255');
  });
});

describe('watchAdvice', () => {
  it.each(WATCH_KINDS)('$label: two or three pages, every field exists on the watch, one sentence why', ({ id }) => {
    const advice = watchAdvice(id, model)!;
    expect(advice.pages.length).toBeGreaterThanOrEqual(2);
    const known = new Set(model.fields.map((f) => f.id));
    for (const page of advice.pages) {
      expect(page.fields.length).toBeGreaterThanOrEqual(1);
      expect(page.fields.length).toBeLessThanOrEqual(4);
      expect(new Set(page.fields).size).toBe(page.fields.length);
      expect(page.fields.every((f) => known.has(f))).toBe(true);
      expect(page.why.endsWith('.')).toBe(true);
      expect(page.why).not.toMatch(/[–—]/);
    }
  });

  it('puts the guide field on the biggest place of the layout', () => {
    const zone2 = watchAdvice('zone2', model)!;
    // With three fields the middle row is the largest.
    expect(zone2.pages[0].fields).toEqual(['hrZone', 'heartRate', 'timer']);
    expect(zone2.pages[0].why).toBe('Hartslag groot, want daar stuur je op.');
    // With four fields the top one is.
    expect(watchAdvice('intervals', model)!.pages[0].fields[0]).toBe('lapTime');
  });

  it('a trek belongs with Hiken or Wandelen, a run with Hardlopen', () => {
    expect(watchAdvice('packHike', model)!.activity).toBe('Hiken of Wandelen');
    expect(watchAdvice('longRun', model)!.activity).toBe('Hardlopen');
  });

  it('a kind without advice gives nothing', () => {
    expect(watchAdvice('strength', model)).toBeUndefined();
    expect(watchAdvice(undefined, model)).toBeUndefined();
    expect(watchAdvice('toString', model)).toBeUndefined();
  });

  it('a model that does not know a field: the field drops out, a page without a guide field too', () => {
    const small: WatchModel = { ...model, fields: model.fields.filter((f) => !['hrZone', 'cadence'].includes(f.id)) };
    const advice = watchAdvice('zone2', small)!;
    expect(advice.pages).toHaveLength(2);
    expect(advice.pages[0].fields).toEqual(['heartRate', 'timer']);
    const none: WatchModel = { ...model, fields: model.fields.filter((f) => f.id === 'steps') };
    expect(watchAdvice('zone2', none)).toBeUndefined();
  });

  it('the field a sentence calls big is on the place with the largest digit and is called that on the watch', () => {
    for (const { id } of WATCH_KINDS) {
      for (const page of watchAdvice(id, model)!.pages) {
        const named = /^(.+) groot,/.exec(page.why)?.[1];
        if (!named) continue;
        const layout = model.layouts[page.fields.length];
        const main = model.fields.find((f) => f.id === page.fields[layout.main])!;
        expect(main.label, page.why).toBe(named);
        const biggest = Math.max(...layout.cells.map((c) => c.valueSize));
        expect(layout.cells[layout.main].valueSize, page.why).toBe(biggest);
        // With two fields both cells are equally large, so a page of two fields may not call one of them large.
        expect(layout.cells.filter((c) => c.valueSize === biggest), page.why).toHaveLength(1);
      }
    }
  });
});

describe('watchKindOf', () => {
  it('knows the trainings of the programme', () => {
    expect(watchKindOf({ id: 'tpl_easy_run', type: 'cardio' })).toBe('zone2');
    // The workout has no heart rate target, so the advice may not say to steer by heart rate.
    expect(watchKindOf({ id: 'tpl_walk_jog', type: 'cardio' })).toBe('intervals');
    expect(watchKindOf({ id: 'tpl_walk_jog_long', type: 'cardio' })).toBe('intervals');
    expect(watchKindOf({ id: 'tpl_hill_intervals', type: 'cardio' })).toBe('hills');
    expect(watchKindOf({ id: 'tpl_intervals', type: 'cardio' })).toBe('intervals');
    expect(watchKindOf({ id: 'tpl_long_run', type: 'cardio' })).toBe('longRun');
    expect(watchKindOf({ id: 'tpl_mountain_hike', type: 'hiking' })).toBe('packHike');
  });

  it('a training without advice gives nothing', () => {
    expect(watchKindOf({ id: 'tpl_upper_a', type: 'strength' })).toBeUndefined();
    expect(watchKindOf({ id: 'tpl_test_run', type: 'cardio' })).toBeUndefined();
    expect(watchKindOf({ id: 'tpl_bike', type: 'cardio' })).toBeUndefined();
    expect(watchKindOf(undefined)).toBeUndefined();
  });

  it('an own training follows its roles', () => {
    expect(watchKindOf({ id: 'eigen_1', type: 'cardio', roles: ['long'] })).toBe('longRun');
    expect(watchKindOf({ id: 'eigen_2', type: 'cardio', roles: ['easy_pace'] })).toBe('zone2');
    expect(watchKindOf({ id: 'eigen_3', type: 'cardio', roles: ['hard_run'] })).toBe('intervals');
    expect(watchKindOf({ id: 'eigen_4', type: 'hiking', roles: ['long'] })).toBe('packHike');
    expect(watchKindOf({ id: 'eigen_5', type: 'cardio', roles: ['race'] })).toBeUndefined();
    // An id that happens to be a built-in key gives no kind.
    expect(watchKindOf({ id: 'constructor', type: 'strength' })).toBeUndefined();
    expect(watchKindOf({ id: '__proto__', type: 'strength' })).toBeUndefined();
  });
});

describe('the stored versions', () => {
  it('an old back-up without the field: no versions, nothing lost, the advice works', () => {
    expect(cleanWatchFieldStore(undefined)).toEqual({ dropped: false });
    expect(resolveVersion(undefined, 'zone2', 'v2', model)).toBeUndefined();
    expect(firstFreeSlot(undefined, 'zone2')).toBe('v2');
    expect(watchFieldsShown({})).toBe(true);
    expect(watchFieldsShown({ watchFieldsShown: false })).toBe(false);
  });

  it('keeps a valid version and drops a broken one', () => {
    const good = { pages: [['heartRate', 'timer'], ['distance']] };
    const out = cleanWatchFieldStore({
      zone2: { v2: good, v3: { pages: [] } },
      hills: { v2: { pages: [['a', 'b', 'c', 'd', 'e']] } },
      onzin: { v2: good },
      longRun: 'kapot',
      intervals: { v4: good, v2: { pages: [[42]] } },
      packHike: { v3: { pages: [['heart rate']] } },
    });
    expect(out.store).toEqual({ zone2: { v2: good } });
    expect(out.dropped).toBe(true);
    expect(cleanWatchFieldStore('kapot')).toEqual({ dropped: true });
    expect(cleanWatchFieldStore([])).toEqual({ dropped: true });
    expect(cleanWatchFieldStore({ zone2: { v2: good } })).toEqual({ store: { zone2: { v2: good } }, dropped: false });
  });

  it('a field the model does not (or no longer) know: on reading the field from the advice takes its place', () => {
    const store = { zone2: { v2: { pages: [['hrZone', 'bestaatNiet', 'timer'], ['weg1', 'weg2']] } } };
    const out = resolveVersion(store, 'zone2', 'v2', model)!;
    // Page 1, cell 2 is heart rate in the advice.
    expect(out.version.pages[0]).toEqual(['hrZone', 'heartRate', 'timer']);
    expect(out.replaced).toBe(3);
    const known = new Set(model.fields.map((f) => f.id));
    expect(out.version.pages.flat().every((f) => known.has(f))).toBe(true);
    expect(new Set(out.version.pages[1]).size).toBe(2);
    // The stored value itself is not touched.
    expect(store.zone2.v2.pages[0][1]).toBe('bestaatNiet');
  });

  it('if the field from the advice is already on the page, the first free field comes', () => {
    const store = { zone2: { v2: { pages: [['heartRate', 'bestaatNiet']] } } };
    expect(resolveVersion(store, 'zone2', 'v2', model)!.version.pages[0]).toEqual(['heartRate', 'timer']);
  });

  it('more pages than the model knows: the first ones stay', () => {
    const pages = Array.from({ length: 7 }, () => ['timer']);
    expect(resolveVersion({ hills: { v3: { pages } } }, 'hills', 'v3', model)!.version.pages).toHaveLength(model.maxPages);
  });

  it('storeWith sets a version, and back to advice removes it in one go', () => {
    const advice = watchAdvice('zone2', model)!;
    const one = storeWith(undefined, 'zone2', 'v2', copyOfAdvice(advice))!;
    expect(firstFreeSlot(one, 'zone2')).toBe('v3');
    const two = storeWith(one, 'zone2', 'v3', { pages: [['timer']] })!;
    expect(firstFreeSlot(two, 'zone2')).toBeUndefined();
    expect(firstFreeSlot(two, 'hills')).toBe('v2');
    const back = storeWith(two, 'zone2', 'v2', undefined)!;
    expect(back).toEqual({ zone2: { v3: { pages: [['timer']] } } });
    expect(storeWith(back, 'zone2', 'v3', undefined)).toBeUndefined();
    // The input is not changed.
    expect(two.zone2?.v2).toBeDefined();
  });
});

describe('bewerken', () => {
  const advice = watchAdvice('zone2', model)!;
  const base = copyOfAdvice(advice);

  it('another field on a place', () => {
    const next = withField(base, 0, 2, 'cadence');
    expect(next.pages[0]).toEqual(['hrZone', 'heartRate', 'cadence']);
    expect(base.pages[0]).toEqual(['hrZone', 'heartRate', 'timer']);
    expect(withField(base, 9, 0, 'cadence')).toBe(base);
  });

  it('a field already on the page swaps place', () => {
    expect(withField(base, 0, 0, 'timer').pages[0]).toEqual(['timer', 'heartRate', 'hrZone']);
  });

  it('fewer fields keeps the first, more fills up without a duplicate field', () => {
    expect(withFieldCount(base, 0, 2, model, advice).pages[0]).toEqual(['hrZone', 'heartRate']);
    const two = withFieldCount(base, 2, 1, model, advice);
    expect(two.pages[2]).toHaveLength(1);
    const four = withFieldCount(two, 2, 4, model, advice);
    expect(four.pages[2]).toHaveLength(4);
    expect(new Set(four.pages[2]).size).toBe(4);
    // The next field of the advice for that page comes back first.
    expect(four.pages[2][1]).toBe(advice.pages[2].fields.find((f) => f !== two.pages[2][0]));
    expect(withFieldCount(base, 0, 5, model, advice)).toBe(base);
    expect(withFieldCount(base, 0, 0, model, advice)).toBe(base);
  });

  it('a page more up to the limit of the model, and the last page stays', () => {
    let v = base;
    for (let i = 0; i < 10; i++) v = withPageAdded(v, model);
    expect(v.pages).toHaveLength(model.maxPages);
    let w = base;
    for (let i = 0; i < 10; i++) w = withPageRemoved(w, 0);
    expect(w.pages).toHaveLength(1);
  });

  it('versionDiff names every difference in a sentence, and nothing for a copy', () => {
    expect(versionDiff(base, advice, model)).toEqual([]);
    const changed = withPageAdded(withFieldCount(withField(base, 0, 2, 'cadence'), 1, 2, model, advice), model);
    expect(versionDiff(changed, advice, model)).toEqual([
      'Pagina 1, veld 3: Cadans in plaats van Timer.',
      'Pagina 2: 2 velden in plaats van 3.',
      'Pagina 4 staat niet in het advies.',
    ]);
    expect(versionDiff(withPageRemoved(base, 2), advice, model)).toEqual(['Pagina 3 uit het advies staat er niet in.']);
  });

  it('watchSteps: the path with the activity, then per screen the fields', () => {
    const hike = watchAdvice('packHike', model)!;
    const out = watchSteps(hike.pages.map((p) => p.fields), model, hike);
    expect(out.steps[1]).toBe('Kies Hiken of Wandelen en dan de activiteitinstellingen.');
    expect(out.steps).toContain('Pagina 3: 3 velden. Tijd, Zon onder, Batterijniveau.');
    // The whole path on the watch comes first, an extra screen included, and only then the pages.
    expect(out.steps.indexOf('Kies Voeg nieuw toe voor een extra scherm.')).toBeLessThan(out.steps.indexOf('Pagina 1: 4 velden. Totale stijging, Afstand, Timer, Tijd.'));
    expect(out.steps.at(-1)).toBe('Pagina 3: 3 velden. Tijd, Zon onder, Batterijniveau.');
    expect(out.steps.join(' ')).not.toContain('{activiteit}');
    expect(out.notes.join(' ')).not.toContain('{activiteit}');
    const hills = watchAdvice('hills', model)!;
    expect(watchSteps([['timer']], model, hills).notes[0]).toContain('rondeknop');
    expect(watchSteps([['timer']], model, hills).steps).toContain('Pagina 1: 1 veld. Timer.');
  });
});

describe('choosing a field and undoing', () => {
  const advice = watchAdvice('zone2', model)!;

  it('in the advice: the choice comes as a copy in Versie 2, then in Versie 3, and the advice stays', () => {
    const first = pickField(undefined, 'zone2', 'advice', 0, 2, 'cadence', model);
    expect(first).toMatchObject({ changed: true, tab: 'v2', notice: 'Dit staat nu in Versie 2. Het advies blijft zoals het was.' });
    expect(first.store?.zone2?.v2?.pages[0]).toEqual(['hrZone', 'heartRate', 'cadence']);
    expect(first.store?.zone2?.v2?.pages.slice(1)).toEqual(advice.pages.slice(1).map((p) => p.fields));
    const second = pickField(first.store, 'zone2', 'advice', 1, 0, 'steps', model);
    expect(second).toMatchObject({ changed: true, tab: 'v3', notice: 'Dit staat nu in Versie 3. Het advies blijft zoals het was.' });
    expect(second.store?.zone2?.v2).toEqual(first.store?.zone2?.v2);
    expect(watchAdvice('zone2', model)).toEqual(advice);
  });

  it('both versions occupied: nothing changes and the line says why', () => {
    const full = { zone2: { v2: { pages: [['timer']] }, v3: { pages: [['distance']] } } };
    expect(canPickField(full, 'zone2', 'advice')).toBe(false);
    expect(canPickField(full, 'zone2', 'v2')).toBe(true);
    expect(canPickField(full, 'hills', 'advice')).toBe(true);
    expect(pickField(full, 'zone2', 'advice', 0, 0, 'cadence', model)).toEqual({ changed: false, tab: 'advice', notice: WATCH_BOTH_TAKEN });
  });

  it('the same field, an unknown field or a place that does not exist does nothing', () => {
    expect(pickField(undefined, 'zone2', 'advice', 0, 1, 'heartRate', model).changed).toBe(false);
    expect(pickField(undefined, 'zone2', 'advice', 0, 1, 'bestaatNiet', model).changed).toBe(false);
    expect(pickField(undefined, 'zone2', 'advice', 9, 0, 'cadence', model).changed).toBe(false);
    const own = { zone2: { v2: { pages: [['timer', 'distance']] } } };
    expect(pickField(own, 'zone2', 'v2', 0, 0, 'timer', model).changed).toBe(false);
    expect(pickField(own, 'zone2', 'v3', 0, 0, 'cadence', model).changed).toBe(false);
  });

  it('in a version: only that version changes', () => {
    const own = { zone2: { v2: { pages: [['timer', 'distance']] }, v3: { pages: [['steps']] } }, hills: { v2: { pages: [['laps']] } } };
    const out = pickField(own, 'zone2', 'v2', 0, 1, 'cadence', model);
    expect(out).toMatchObject({ changed: true, tab: 'v2' });
    expect(out.notice).toBeUndefined();
    expect(out.store).toEqual({ ...own, zone2: { v2: { pages: [['timer', 'cadence']] }, v3: own.zone2.v3 } });
  });

  it('undoing puts the old version back, but never over something new', () => {
    const old = { pages: [['timer', 'cadence']] };
    const emptied = storeWith({ zone2: { v2: old } }, 'zone2', 'v2', undefined);
    expect(restoreVersion(emptied, 'zone2', 'v2', old)).toEqual({ ok: true, store: { zone2: { v2: old } } });
    // After "Terug naar advies" the user picked a field in the advice again, which came in the same slot.
    const again = pickField(emptied, 'zone2', 'advice', 0, 0, 'steps', model).store;
    expect(again?.zone2?.v2).toBeDefined();
    expect(restoreVersion(again, 'zone2', 'v2', old)).toEqual({ ok: false });
  });
});

describe('saveLine', () => {
  it('says only that saving failed if the writing itself fails', () => {
    expect(saveLine('idle')).toBeUndefined();
    expect(saveLine('slow')).toBe('Opslaan duurt langer dan normaal. Even geduld.');
    expect(saveLine('slow')).not.toContain('lukte niet');
    expect(saveLine('failed')).toBe('Opslaan lukte niet. Probeer het opnieuw.');
  });
});
