import { describe, expect, it } from 'vitest';
import type { InjuryNote } from '../../models/injury';
import { BODY_CARE } from '../../data/bodyCare';
import { FIGURE_SCALE } from '../../data/bodyFigure';
import { BODY_SPOTS } from '../../data/bodySpots';
import { BODY_PART_OPTIONS } from '../../data/bodyAreas';
import { PROBLEM_AREAS } from '../../data/stretches';
import {
  breakableSpotName,
  careForSpot, injuryNameFor, openComplaints, openComplaintsBySpot, resolvedComplaints, spotById, spotForComplaint, spotForStretchArea,
  halfClip, isOpen, noteTitle, spotTitle, openComplaintsBySpot as bySpotOpen, openSoreness, openSorenessBySpot, partnerOf, sideChoicesFor, sideOfInjury, spotsForSide, closedOn,
  physioSignal, hitBoxes, isValidReportDate, MIN_TAP, reportableParts, spotsForInjury, spotsForView, stretchesForSpot, stretchMinutes,
} from './bodyMap';

function note(over: Partial<InjuryNote>): InjuryNote {
  return { id: 'n1', date: '2026-10-20', bodyPart: 'Knie rechts', severity: 'licht', ...over };
}

describe('the places on the figure', () => {
  it('has places front and back, with unique ids', () => {
    expect(spotsForView('front').length).toBe(17);
    expect(spotsForView('back').length).toBe(11);
    expect(new Set(BODY_SPOTS.map((s) => s.id)).size).toBe(BODY_SPOTS.length);
  });

  it('puts right on the left of the picture on the front and the other way round on the back', () => {
    expect(spotById('knie-r')).toMatchObject({ name: 'Rechterknie', cx: 85 });
    expect(spotById('knie-l')).toMatchObject({ name: 'Linkerknie', cx: 115 });
    expect(spotById('kuit-r')).toMatchObject({ name: 'Rechterkuit', cx: 116 });
    expect(spotById('kuit-l')).toMatchObject({ name: 'Linkerkuit', cx: 84 });
  });

  it('every place has care, stretches that exist and an injury name from the list', () => {
    for (const spot of BODY_SPOTS) {
      expect(BODY_CARE[spot.care], spot.id).toBeDefined();
      for (const id of spot.stretchAreaIds) expect(PROBLEM_AREAS.some((a) => a.id === id), `${spot.id}: ${id}`).toBe(true);
      expect(stretchesForSpot(spot).length, spot.id).toBeGreaterThan(0);
      expect(stretchesForSpot(spot).length, spot.id).toBeLessThanOrEqual(6);
      for (const p of spot.injuryParts) expect((BODY_PART_OPTIONS as readonly string[]).includes(p), `${spot.id}: ${p}`).toBe(true);
    }
  });

  it('every loose stretch of a place exists', () => {
    for (const spot of BODY_SPOTS) {
      if ((spot.extraStretches ?? []).length === 0) continue;
      const fromAreas = spot.stretchAreaIds.flatMap((id) => PROBLEM_AREAS.find((a) => a.id === id)?.stretches ?? []).map((s) => s.name);
      const got = stretchesForSpot(spot).map((s) => s.name);
      expect(got.some((n) => !fromAreas.includes(n)), `${spot.id} mist zijn losse oefening`).toBe(true);
    }
  });

  it('every place has two to four prevention exercises and no empty text', () => {
    for (const care of Object.values(BODY_CARE)) {
      expect(care.prevention.exercises.length).toBeGreaterThanOrEqual(2);
      expect(care.prevention.exercises.length).toBeLessThanOrEqual(4);
      expect(care.whenSore.length).toBeGreaterThan(0);
      expect(care.prevention.basis.length).toBeGreaterThan(10);
    }
  });

  it('uses a dash in no text', () => {
    const all = JSON.stringify([BODY_CARE, BODY_SPOTS]);
    expect(all).not.toMatch(/[–—]/);
  });
});

describe('stretching and loosening', () => {
  it('gives all its exercises for one group', () => {
    const names = stretchesForSpot(spotById('nek')!).map((s) => s.name);
    expect(names).toEqual(PROBLEM_AREAS.find((a) => a.id === 'nek')!.stretches.map((s) => s.name));
  });

  it('gives the first two of each group for more groups, without duplicates', () => {
    const knee = stretchesForSpot(spotById('knie-r')!);
    expect(knee.map((s) => s.name)).toEqual([
      'Staande quadstretch (evt. met band)',
      'Liggende quadstretch (met band)',
      'Staande kuitstretch tegen muur (knie gestrekt)',
      'Staande kuitstretch tegen muur (knie gebogen)',
      '90/90 heuprotatie',
      'Figure-four liggend',
    ]);
  });

  it('adds a loose exercise from another list', () => {
    expect(stretchesForSpot(spotById('borst')!).map((s) => s.name)).toContain('Deurpost borststretch');
  });

  it('counts down the minutes and counts per side double', () => {
    expect(stretchMinutes([{ name: 'a', durationSec: 30, note: 'per kant' }, { name: 'b', durationSec: 60 }])).toBe(2);
    expect(stretchMinutes([])).toBe(1);
  });
});

describe('zorg', () => {
  it('puts the general red flags before those of the place', () => {
    const care = careForSpot(spotById('knie-r')!);
    expect(care.physioAll[0]).toBe('een flinke zwelling');
    expect(care.physioAll.join(' ')).toMatch(/niet kunnen belasten/);
    expect(care.physioAll.join(' ')).toMatch(/wakker/);
    expect(care.physioAll.join(' ')).toMatch(/twee weken/);
    expect(care.physioAll.at(-1)).toMatch(/op slot/);
  });

  it('the chest has a direct warning', () => {
    expect(careForSpot(spotById('borst')!).direct).toMatch(/112/);
  });
});

describe('klachten', () => {
  it('saves a complaint under the name from the list with the side after it', () => {
    expect(injuryNameFor(spotById('knie-r')!)).toBe('Knie rechts');
    expect(injuryNameFor(spotById('ham-l')!)).toBe('Hamstring links');
    expect(injuryNameFor(spotById('onderrug')!)).toBe('Onderrug');
    expect(injuryNameFor(spotById('dij-r')!)).toBe('Quadriceps rechts');
    expect(injuryNameFor(spotById('bil-l')!)).toBe('Bil links');
  });

  it('finds the place of a saved complaint, also with its own spelling', () => {
    expect(spotsForInjury({ bodyPart: 'Knie rechts' }).map((s) => s.id)).toEqual(['knie-r']);
    expect(spotsForInjury({ bodyPart: 'rechterknie' }).map((s) => s.id)).toEqual(['knie-r']);
    expect(spotsForInjury({ bodyPart: 'Linker KNIE' }).map((s) => s.id)).toEqual(['knie-l']);
  });

  it('an old complaint without side belongs to both sides', () => {
    expect(spotsForInjury({ bodyPart: 'Knie' }).map((s) => s.id).sort()).toEqual(['knie-l', 'knie-r']);
  });

  it('a complaint without a place on the figure gives no place', () => {
    expect(spotsForInjury({ bodyPart: 'Elleboog' })).toEqual([]);
    expect(spotForComplaint({ bodyPart: 'Elleboog' })).toBeUndefined();
  });

  it('a shoulder complaint belongs to the shoulder and the upper back, a foot complaint to the ankle', () => {
    expect(spotsForInjury({ bodyPart: 'Schouder links' }).map((s) => s.id).sort()).toEqual(['bovenrug', 'schouder-l']);
    expect(spotsForInjury({ bodyPart: 'Voet rechts' }).map((s) => s.id)).toEqual(['enkel-r']);
  });

  it('jumps from a complaint to the front if it is there', () => {
    expect(spotForComplaint({ bodyPart: 'Schouder links' })?.id).toBe('schouder-l');
    expect(spotForComplaint({ bodyPart: 'Hamstring rechts' })?.id).toBe('ham-r');
  });

  it('counts only open complaints for the dot', () => {
    const open = note({ id: 'a' });
    const done = note({ id: 'b', bodyPart: 'Kuit links', resolvedDate: '2026-10-22' });
    expect(openComplaintsBySpot([open, done], '2026-10-26')).toEqual({ 'knie-r': [open] });
  });

  it('sorts new to old and separates open from solved', () => {
    const a = note({ id: 'a', date: '2026-10-01' });
    const b = note({ id: 'b', date: '2026-10-10' });
    const c = note({ id: 'c', date: '2026-09-01', resolvedDate: '2026-09-10' });
    expect(openComplaints([a, b, c], '2026-10-26').map((n) => n.id)).toEqual(['b', 'a']);
    expect(resolvedComplaints([a, b, c], '2026-10-26').map((n) => n.id)).toEqual(['c']);
  });
});

describe('old links', () => {
  it('send a group of stretches to a place', () => {
    for (const area of PROBLEM_AREAS) expect(spotForStretchArea(area.id), area.id).toBeDefined();
    expect(spotForStretchArea('kuiten')?.id).toBe('kuit-r');
    expect(spotForStretchArea('bestaat-niet')).toBeUndefined();
    expect(spotForStretchArea(undefined)).toBeUndefined();
  });
});

describe('the tap areas on the figure', () => {
  for (const view of ['front', 'back'] as const) {
    const boxes = hitBoxes(view, FIGURE_SCALE);
    const spots = spotsForView(view);

    it(`${view}: every area is at least 44 by 44 px`, () => {
      expect(boxes.length).toBe(spots.length);
      for (const b of boxes) {
        expect(b.width, b.id).toBeGreaterThanOrEqual(MIN_TAP - 0.01);
        expect(b.height, b.id).toBeGreaterThanOrEqual(MIN_TAP - 0.01);
      }
    });

    it(`${view}: no two areas overlap`, () => {
      const clashes: string[] = [];
      boxes.forEach((a, i) => {
        boxes.slice(i + 1).forEach((b) => {
          const ox = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
          const oy = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
          if (ox > 0.01 && oy > 0.01) clashes.push(`${a.id} en ${b.id}: ${ox.toFixed(1)} bij ${oy.toFixed(1)}`);
        });
      });
      expect(clashes).toEqual([]);
    });

    it(`${view}: the middle of every place is in its own area`, () => {
      for (const s of spots) {
        const b = boxes.find((x) => x.id === s.id)!;
        const x = s.cx * FIGURE_SCALE;
        const y = s.cy * FIGURE_SCALE;
        expect(x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height, s.id).toBe(true);
      }
    });
  }

  it('fits inside the figure and a pair stays on its own side of the centre line', () => {
    for (const view of ['front', 'back'] as const) {
      for (const b of hitBoxes(view, FIGURE_SCALE)) {
        const s = spotById(b.id)!;
        const mid = 100 * FIGURE_SCALE;
        if (s.side && s.cx < 100) expect(b.left + b.width, b.id).toBeLessThanOrEqual(mid + 0.01);
        if (s.side && s.cx > 100) expect(b.left, b.id).toBeGreaterThanOrEqual(mid - 0.01);
      }
    }
  });
});

describe('reporting a complaint', () => {
  it('offers every place, also the shoulder and what is already on the figure', () => {
    const parts = reportableParts();
    for (const p of ['Schouder', 'Elleboog', 'Knie', 'Pols', 'Nek']) expect(parts).toContain(p);
    expect(parts).toEqual([...parts].sort((a, b) => a.localeCompare(b, 'nl')));
  });

  it('accepts a date of today or earlier and no date in the future', () => {
    expect(isValidReportDate('2026-10-24', '2026-10-24')).toBe(true);
    expect(isValidReportDate('2026-09-01', '2026-10-24')).toBe(true);
    expect(isValidReportDate('2026-10-25', '2026-10-24')).toBe(false);
    expect(isValidReportDate('', '2026-10-24')).toBe(false);
  });
});

describe('red flags', () => {
  it('sends neck, Achilles tendon and belly with an alarm signal to the GP, the same day', () => {
    expect(BODY_CARE.nek.direct).toMatch(/dubbelzien/);
    expect(BODY_CARE.achilles.direct).toMatch(/dezelfde dag/);
    expect(BODY_CARE.buik.direct).toMatch(/koorts/);
  });
});

describe('breakableSpotName', () => {
  it('puts a soft hyphen after Rechter or Linker', () => {
    expect(breakableSpotName('Rechterachillespees')).toBe('Rechter­achillespees');
    expect(breakableSpotName('Linkerknie')).toBe('Linker­knie');
    expect(breakableSpotName('Nek')).toBe('Nek');
  });
});

describe('the side of a report', () => {
  it('gives a pair Links, Rechts and Beide, and a place along the spine Midden too', () => {
    expect(sideChoicesFor(spotById('knie-r')!)).toEqual(['links', 'rechts', 'beide']);
    for (const id of ['nek', 'nek-a', 'bovenrug', 'onderrug']) expect(sideChoicesFor(spotById(id)!), id).toEqual(['links', 'midden', 'rechts', 'beide']);
    expect(sideChoicesFor(spotById('buik')!)).toEqual([]);
  });

  it('names the injury with the side, and leaves the side out with Beide', () => {
    expect(injuryNameFor(spotById('onderrug')!, 'rechts')).toBe('Onderrug rechts');
    expect(injuryNameFor(spotById('onderrug')!, 'midden')).toBe('Onderrug midden');
    expect(injuryNameFor(spotById('onderrug')!, 'beide')).toBe('Onderrug');
    expect(injuryNameFor(spotById('knie-r')!, 'links')).toBe('Knie links');
    expect(injuryNameFor(spotById('knie-r')!)).toBe('Knie rechts');
    expect(injuryNameFor(spotById('buik')!, 'rechts')).toBe('Buik');
  });

  it('reads a name with midden or without side as the whole place', () => {
    expect(spotsForInjury({ bodyPart: 'Onderrug midden' }).map((s) => s.id)).toEqual(['onderrug']);
    expect(spotsForInjury({ bodyPart: 'Onderrug rechts' }).map((s) => s.id)).toEqual(['onderrug']);
    expect(spotsForInjury({ bodyPart: 'Onderrug' }).map((s) => s.id)).toEqual(['onderrug']);
  });

  it('reads an old report on a back place without side as middle', () => {
    expect(sideOfInjury({ bodyPart: 'Onderrug' })).toBe('midden');
    expect(sideOfInjury({ bodyPart: 'Onderrug', side: 'beide' })).toBe('beide');
    expect(sideOfInjury({ bodyPart: 'Nek links' })).toBe('links');
    expect(sideOfInjury({ bodyPart: 'Knie' })).toBeUndefined();
    expect(sideOfInjury({ bodyPart: 'Knie rechts' })).toBe('rechts');
  });

  it('lights up only the chosen half of a pair', () => {
    const r = spotById('knie-r')!;
    expect(partnerOf(r)?.id).toBe('knie-l');
    expect(spotsForSide(r, 'links').map((s) => s.id)).toEqual(['knie-l']);
    expect(spotsForSide(r, 'rechts').map((s) => s.id)).toEqual(['knie-r']);
    expect(spotsForSide(r, 'beide').map((s) => s.id).sort()).toEqual(['knie-l', 'knie-r']);
    expect(spotsForSide(spotById('onderrug')!, 'midden').map((s) => s.id)).toEqual(['onderrug']);
  });

  it('colours only the chosen half of a place along the spine, mirrored on front and back', () => {
    // On the back view.
    const lowerBack = spotById('onderrug')!;
    // On the front view.
    const neck = spotById('nek')!;
    const all = halfClip(lowerBack, 'beide');
    expect(all.x1).toBeLessThan(lowerBack.cx - lowerBack.rx);
    expect(all.x2).toBeGreaterThan(lowerBack.cx + lowerBack.rx);
    // Back view: the left of the person is left in the picture.
    expect(halfClip(lowerBack, 'links').x2).toBeLessThanOrEqual(lowerBack.cx);
    expect(halfClip(lowerBack, 'rechts').x1).toBeGreaterThanOrEqual(lowerBack.cx);
    // Front view: the left of the person is right in the picture.
    expect(halfClip(neck, 'links').x1).toBeGreaterThanOrEqual(neck.cx);
    expect(halfClip(neck, 'rechts').x2).toBeLessThanOrEqual(neck.cx);
    const mid = halfClip(lowerBack, 'midden');
    expect(mid.x1).toBeLessThan(lowerBack.cx);
    expect(mid.x2).toBeGreaterThan(lowerBack.cx);
    expect(mid.x2 - mid.x1).toBeLessThan((all.x2 - all.x1) / 2);
    // A spot without a choice lights up completely.
    expect(halfClip(spotById('knie-r')!, 'links')).toEqual(halfClip(spotById('knie-r')!, 'beide'));
  });
});

describe('muscle soreness and stiffness', () => {
  const sore = note({ id: 's', bodyPart: 'Quadriceps', kind: 'spierpijn', date: '2026-10-20' });

  it('stay open 6 days and close by themselves on the 7th day, without writing anything', () => {
    expect(isOpen(sore, '2026-10-26')).toBe(true);
    expect(isOpen(sore, '2026-10-27')).toBe(false);
    expect(sore.resolvedDate).toBeUndefined();
    expect(closedOn(sore)).toBe('2026-10-27');
  });

  it('a pain report stays open until you solve it, also an old one without kind', () => {
    expect(isOpen(note({ date: '2026-01-01' }), '2026-10-26')).toBe(true);
    expect(isOpen(note({ date: '2026-01-01', kind: 'pijn' }), '2026-10-26')).toBe(true);
    expect(isOpen(note({ date: '2026-01-01', resolvedDate: '2026-01-05' }), '2026-10-26')).toBe(false);
  });

  it('do not count for the amber dot and the list with complaints, but have a list of their own', () => {
    const pain = note({ id: 'p' });
    expect(bySpotOpen([pain, sore], '2026-10-24')).toEqual({ 'knie-r': [pain] });
    expect(openComplaints([pain, sore], '2026-10-24').map((n) => n.id)).toEqual(['p']);
    expect(openSoreness([pain, sore], '2026-10-24').map((n) => n.id)).toEqual(['s']);
    expect(Object.keys(openSorenessBySpot([pain, sore], '2026-10-24')).sort()).toEqual(['dij-l', 'dij-r']);
    // Soreness that expired does not fill the list Opgelost, unless the user resolved it.
    expect(resolvedComplaints([pain, sore], '2026-10-28')).toEqual([]);
    const solved = note({ id: 'z', kind: 'stijf', resolvedDate: '2026-10-22' });
    expect(resolvedComplaints([pain, sore, solved], '2026-10-28').map((n) => n.id)).toEqual(['z']);
  });
});

describe('titles in the sheet of the card', () => {
  it('a pair is named in the plural and the rest keeps its name', () => {
    expect(spotTitle(spotById('dij-r')!)).toEqual({ title: 'Bovenbenen', sub: 'Quadriceps' });
    expect(spotTitle(spotById('knie-l')!).title).toBe('Knieën');
    expect(spotTitle(spotById('onderrug')!).title).toBe('Onderrug');
    expect(spotTitle(spotById('buik')!).title).toBe('Buik en romp');
  });

  it('a report is named with a side as saved and without side in the plural', () => {
    expect(noteTitle({ bodyPart: 'Knie rechts' })).toBe('Knie rechts');
    expect(noteTitle({ bodyPart: 'Quadriceps' })).toBe('Bovenbenen');
    expect(noteTitle({ bodyPart: 'Quadriceps', side: 'beide' })).toBe('Bovenbenen');
    expect(noteTitle({ bodyPart: 'Onderrug midden' })).toBe('Onderrug midden');
  });
});

describe('a reason to have it checked', () => {
  const knee = spotById('knie-r')!;
  const today = '2026-10-22';
  const week = '2026-10-19';

  it('is not there without a report or with a light or moderate report', () => {
    expect(physioSignal(knee, [], undefined, week, today)).toBe(false);
    expect(physioSignal(knee, [note({ severity: 'licht' }), note({ id: 'n2', severity: 'matig' })], undefined, week, today)).toBe(false);
  });

  it('is there for an open serious pain report on that place, not on another', () => {
    expect(physioSignal(knee, [note({ severity: 'ernstig' })], undefined, week, today)).toBe(true);
    expect(physioSignal(knee, [note({ severity: 'ernstig', bodyPart: 'Knie links' })], undefined, week, today)).toBe(false);
  });

  it('does not count a solved or a muscle soreness report', () => {
    expect(physioSignal(knee, [note({ severity: 'ernstig', resolvedDate: '2026-10-21' })], undefined, week, today)).toBe(false);
    expect(physioSignal(knee, [note({ severity: 'ernstig', kind: 'spierpijn' })], undefined, week, today)).toBe(false);
  });

  it('is there if you could not train this week with this place, not another week', () => {
    const check = { weekStart: week, trouble: 'niet_kunnen' as const, area: 'Knie' };
    expect(physioSignal(knee, [], [check], week, today)).toBe(true);
    expect(physioSignal(knee, [], [{ ...check, weekStart: '2026-10-12' }], week, today)).toBe(false);
    expect(physioSignal(knee, [], [{ ...check, trouble: 'minder' }], week, today)).toBe(false);
  });
});
