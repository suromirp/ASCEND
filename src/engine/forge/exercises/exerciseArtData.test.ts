import { describe, expect, it } from 'vitest';
import { ART_ORDER, EXERCISE_ART, artOrder } from '../../../data/exerciseArt';
import { EXERCISES } from '../../../data/exercises';
import { DRAWING_VERSION, artPhase, artSlugForId, artSlugsForNames, drawingUrl, isArtOrder, orderedDrawing, parseDrawing, splitCues } from './exerciseArtData';
import { RESEARCH_SOURCES } from '../../../data/researchSources';

// The files as text, so that this test needs no Node types.
const JSONS = import.meta.glob<string>('../../../../public/exercise-art/*.json', { query: '?raw', import: 'default', eager: true });
const DOCS = import.meta.glob<string>('../../../../public/exercise-art/*.md', { query: '?raw', import: 'default', eager: true });
const files = new Map(Object.entries(JSONS).map(([path, text]) => [path.split('/').pop()!, text]));
const docs = new Map(Object.entries(DOCS).map(([path, text]) => [path.split('/').pop()!, text]));

describe('the link of exercises to drawings', () => {
  it('refers only to exercises that exist, and gives variants a line', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    for (const [id, link] of Object.entries(EXERCISE_ART)) {
      expect(ids.has(id), id).toBe(true);
      if (link.match === 'variant') expect(link.note, id).toBeTruthy();
      else expect(link.note, id).toBeUndefined();
    }
  });

  it('counts 103 exact, 34 variants and 24 exercises without a drawing (12 of the calisthenics ladders; the 23 steps of F4f and the 4 balance exercises have their own drawing)', () => {
    const links = Object.values(EXERCISE_ART);
    expect(links.filter((l) => l.match === 'zeker')).toHaveLength(103);
    expect(links.filter((l) => l.match === 'variant')).toHaveLength(34);
    expect(EXERCISES.filter((e) => !EXERCISE_ART[e.id])).toHaveLength(24);
    expect(new Set(links.map((l) => l.slug)).size).toBe(116);
  });

  it('the 23 steps of the other calisthenics ladders and the 4 balance exercises have their own drawing under the name of their id, marked as own work', () => {
    const own = Object.entries(EXERCISE_ART).filter(([, l]) => l.own);
    expect(own).toHaveLength(27);
    for (const id of ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach']) expect(EXERCISE_ART[id], id).toMatchObject({ slug: id, own: true });
    for (const [id, link] of own) {
      expect(link.slug, id).toBe(id);
      expect(link.match, id).toBe('zeker');
      expect(files.has(`${id}.json`), id).toBe(true);
    }
    expect(EXERCISE_ART['pull-up']?.own).toBeUndefined();
    expect(docs.get('ATTRIBUTION.md')).toMatch(/ASCEND's own drawings/);
    expect(docs.get('LICENSE.md')).toMatch(/ASCEND's own work/);
  });

  it('leaves out what gives a wrong or vague picture', () => {
    for (const id of ['pallof-press', 'hack-squat', 'ab-wheel-rollout', 'barbell-rollout', 'cable-high-row']) {
      expect(EXERCISE_ART[id], id).toBeUndefined();
    }
  });

  it('states for a deviating drawing what is different', () => {
    expect(EXERCISE_ART['lat-pulldown']).toMatchObject({ match: 'variant', note: 'een bovenhandse greep' });
    expect(EXERCISE_ART['barbell-row']).toMatchObject({ match: 'variant', note: 'een brede greep, bovenhands' });
    expect(EXERCISE_ART['dumbbell-bench-press']?.match).toBe('variant');
    expect(EXERCISE_ART['low-incline-dumbbell-fly']?.note).toBe('een steilere bank');
    expect(EXERCISE_ART['low-to-high-cable-fly']?.note).toMatch(/schuine bank/);
    expect(EXERCISE_ART['bodyweight-calf-raise']?.match).toBe('variant');
  });

  it('gives every slug an order that is a ranking of 0, 1 and 2, and only for existing drawings', () => {
    const slugs = new Set(Object.values(EXERCISE_ART).map((l) => l.slug));
    for (const [slug, order] of Object.entries(ART_ORDER)) {
      expect(slugs.has(slug), slug).toBe(true);
      expect(isArtOrder(order), slug).toBe(true);
    }
    for (const slug of slugs) expect(isArtOrder(artOrder(slug)), slug).toBe(true);
    expect(artOrder('squat')).toEqual([0, 1, 2]);
    expect(artOrder('pull-up')).toEqual([2, 1, 0]);
  });

  it('has for every slug a file with three usable paths and a sensible viewBox', () => {
    const slugs = new Set(Object.values(EXERCISE_ART).map((l) => l.slug));
    for (const slug of slugs) {
      const text = files.get(`${slug}.json`);
      expect(text, slug).toBeTruthy();
      const drawing = parseDrawing(JSON.parse(text!));
      expect(drawing, slug).not.toBeNull();
      expect(new Set(drawing!.frames).size, `${slug}: drie verschillende beelden`).toBeGreaterThan(1);
    }
  });

  it('keeps no loose files without an exercise', () => {
    const slugs = new Set(Object.values(EXERCISE_ART).map((l) => `${l.slug}.json`));
    expect([...files.keys()].filter((f) => !slugs.has(f))).toEqual([]);
  });

  it('has no colour values in the drawings', () => {
    for (const [f, text] of files) expect(text, f).not.toMatch(/#[0-9a-f]{3,6}|rgb|fill/i);
  });

  it('has LICENSE and ATTRIBUTION beside the drawings', () => {
    expect(docs.get('LICENSE.md')).toBeTruthy();
    const attribution = docs.get('ATTRIBUTION.md') ?? '';
    expect(attribution).toMatch(/Everkinetic/);
    expect(attribution).toMatch(/Bryl Lim/);
    expect(attribution).toMatch(/CC BY-SA 4\.0/);
    expect(attribution).toMatch(/three positions of the movement, in the order start, middle, end/);
  });

  it('has the licence as a source under Afbeeldingen, with the page in Dutch', () => {
    const licence = RESEARCH_SOURCES.find((x) => x.url === 'https://creativecommons.org/licenses/by-sa/4.0/deed.nl');
    expect(licence?.category).toBe('afbeeldingen');
    expect(licence?.title).toMatch(/Licentie CC BY-SA 4\.0/);
  });
});

describe('parseDrawing', () => {
  const path = `M10 10c5 5 10 10 20 20s${'1 2 3 4 '.repeat(8)}z`;
  const ok = { v: [10, 10, 300, 400], d: [path, path, path] };

  it('takes over a good file', () => {
    expect(parseDrawing(ok)).toEqual({ viewBox: [10, 10, 300, 400], frames: [path, path, path] });
  });

  it('refuses everything that is not right', () => {
    expect(parseDrawing(null)).toBeNull();
    expect(parseDrawing('tekst')).toBeNull();
    expect(parseDrawing({ ...ok, v: [0, 0, 300] })).toBeNull();
    expect(parseDrawing({ ...ok, v: [0, 0, 0, 400] })).toBeNull();
    expect(parseDrawing({ ...ok, v: [0, 0, 9000, 400] })).toBeNull();
    expect(parseDrawing({ ...ok, v: [0, 0, Number.NaN, 400] })).toBeNull();
    expect(parseDrawing({ ...ok, d: [path, path] })).toBeNull();
    expect(parseDrawing({ ...ok, d: [path, path, ''] })).toBeNull();
    expect(parseDrawing({ ...ok, d: [path, path, '<script>alert(1)</script>'.padEnd(60, 'M')] })).toBeNull();
  });
});

describe('artSlugsForNames', () => {
  it('gives the drawings of your own exercises, without duplicates and without what has no drawing', () => {
    const slugs = artSlugsForNames(['Barbell Back Squat', 'Back Squat', 'Pause Back Squat', 'Kelso Shrug', 'iets onbekends']);
    expect(slugs).toEqual(['squat']);
  });
  it('finds the slug of an exercise by id', () => {
    expect(artSlugForId('bench-press')).toBe('bench-press');
    expect(artSlugForId('kelso-shrug')).toBeUndefined();
    expect(artSlugForId('bestaat-niet')).toBeUndefined();
  });
});

describe('drawingUrl', () => {
  it('puts the path after the base path, with or without a slash, and the version number after it', () => {
    expect(drawingUrl('/ascend/', 'squat')).toBe(`/ascend/exercise-art/squat.json?v=${DRAWING_VERSION}`);
    expect(drawingUrl('/ascend', 'squat')).toBe('/ascend/exercise-art/squat.json?v=1');
  });
});

describe('orderedDrawing', () => {
  const drawing = { viewBox: [0, 0, 100, 100] as [number, number, number, number], frames: ['a', 'b', 'c'] as [string, string, string] };
  it('puts the images in the order of the movement', () => {
    expect(orderedDrawing(drawing, [2, 1, 0]).frames).toEqual(['c', 'b', 'a']);
    expect(orderedDrawing(drawing, [1, 2, 0]).frames).toEqual(['b', 'c', 'a']);
    expect(orderedDrawing(drawing, [0, 1, 2]).frames).toEqual(['a', 'b', 'c']);
  });
  it('keeps the order of the file with an order that is not right', () => {
    expect(orderedDrawing(drawing, [0, 0, 1])).toBe(drawing);
    expect(orderedDrawing(drawing, [0, 1])).toBe(drawing);
    expect(orderedDrawing(drawing, [0, 1, 3])).toBe(drawing);
  });
  it('recognises a ranking', () => {
    expect(isArtOrder([1, 0, 2])).toBe(true);
    expect(isArtOrder([1, 1, 2])).toBe(false);
  });
});

describe('artPhase', () => {
  const drawing = { viewBox: [0, 0, 100, 100] as [number, number, number, number], frames: ['a', 'b', 'c'] as [string, string, string] };
  it('waits up to one and a half seconds and then shows the muscle map', () => {
    expect(artPhase(true, undefined, false)).toBe('waiting');
    expect(artPhase(true, undefined, true)).toBe('none');
  });
  it('lets the drawing win when it still comes, also after waiting', () => {
    expect(artPhase(true, drawing, true)).toBe('drawing');
    expect(artPhase(true, drawing, false)).toBe('drawing');
  });
  it('shows the muscle map without a drawing or with a failed drawing', () => {
    expect(artPhase(false, undefined, false)).toBe('none');
    expect(artPhase(true, null, false)).toBe('none');
  });
});

describe('splitCues', () => {
  it('splits every exercise into Doen, Let op and Vaak fout', () => {
    for (const e of EXERCISES) {
      const cues = splitCues(e.cues);
      expect(cues.map((c) => c.label), e.id).toEqual(['Doen', 'Let op', 'Vaak fout']);
      for (const c of cues) expect(c.text.length, e.id).toBeGreaterThan(3);
    }
  });
  it('leaves a line without a prefix without a subheading', () => {
    expect(splitCues(['Zomaar een regel.'])).toEqual([{ label: null, text: 'Zomaar een regel.' }]);
  });
});
