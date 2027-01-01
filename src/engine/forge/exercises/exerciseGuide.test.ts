import { describe, expect, it } from 'vitest';
import { SETTINGS_INDEX } from '../../../data/settingsIndex';
import { SETTINGS_HELP } from '../../../data/settingsHelp';
import { placementOf } from '../../../data/settingsLayout';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { EXERCISE_GUIDES } from '../../../data/exerciseGuides';
import { SKILL_LADDERS } from '../../../data/skillLadders';
import { cleanSettings } from '../../../storage/integrations/backupClean/cleanSettings';
import { resolveGuideOpen } from '../../settings/exerciseArtSettings';
import { GUIDE_CARE, guideLinks, readMoreWords } from './exerciseGuide';
import { ADVICE_SPECS } from '../../settings/settingsDiff';

// Source files as text, without Node types.
const RAW = import.meta.glob<string>(['../../../data/*.ts', '../../../components/**/*.tsx', '!../../../components/weather/DayWeatherStrip.tsx'], { query: '?raw', import: 'default', eager: true });
const src = (p: string) => {
  const text = RAW[p];
  if (text === undefined) throw new Error(`Geen bron gevonden voor ${p}`);
  return text;
};
const asBase = { strengthTrackedExternally: false, introSoundEnabled: true };

describe('resolveGuideOpen', () => {
  it('an old setting or back-up without the field reads as off', () => {
    expect(resolveGuideOpen(undefined)).toBe(false);
    expect(resolveGuideOpen({})).toBe(false);
    expect(resolveGuideOpen({ guideOpen: 'ja' })).toBe(false);
    expect(resolveGuideOpen({ guideOpen: 1 })).toBe(false);
  });
  it('only a real true is on', () => {
    expect(resolveGuideOpen({ guideOpen: true })).toBe(true);
    expect(resolveGuideOpen({ guideOpen: false })).toBe(false);
  });
  it('a back-up with something odd in the field deletes it and counts it', () => {
    const skipped = { n: 0 };
    const clean = cleanSettings({ guideOpen: 'misschien' }, skipped);
    expect(clean && 'guideOpen' in clean).toBe(false);
    expect(skipped.n).toBe(1);
    const ok = cleanSettings({ guideOpen: true }, { n: 0 });
    expect(ok?.guideOpen).toBe(true);
    const none = cleanSettings({}, { n: 0 });
    expect(none && 'guideOpen' in none).toBe(false);
  });
});

describe('the row Uitleg standaard uitgeklapt', () => {
  it('is off by default and follows the setting', () => {
    const spec = ADVICE_SPECS.find((s) => s.id === 'forge-uitleg-open');
    expect(spec).toBeDefined();
    expect(spec!.differs(asBase)).toBe(false);
    expect(spec!.differs({ ...asBase, guideOpen: true })).toBe(true);
    expect(spec!.reset({ ...asBase, guideOpen: true })).toEqual({ guideOpen: undefined });
  });
  it('has a row in search, layout and summary', () => {
    expect(SETTINGS_INDEX.some((i) => i.id === 'forge-uitleg-open')).toBe(true);
    expect(placementOf('forge-uitleg-open')).toEqual({ page: 'forge', row: 'bundel-weergave', sheet: true });
    expect(SETTINGS_HELP.forgeUitlegOpen).toBeDefined();
  });
});

describe('guideLinks', () => {
  const guide = EXERCISE_GUIDES['pull-up'];
  it('gives a tap to an exercise that exists', () => {
    const links = guideLinks(guide, exerciseById);
    expect(links.easier).toEqual({ id: 'negative-chin-up', name: exerciseById('negative-chin-up')!.name });
    expect(links.harder).toEqual({ id: 'weighted-pull-up', name: exerciseById('weighted-pull-up')!.name });
  });
  it('gives no tap when the id does not exist', () => {
    const links = guideLinks({ ...guide, easier: 'bestaat-niet', harder: 'ook-niet' }, exerciseById);
    expect(links.easier).toBeNull();
    expect(links.harder).toBeNull();
  });
  it('gives no tap without an id', () => {
    const { easier, harder, ...rest } = guide;
    void easier; void harder;
    expect(guideLinks(rest, exerciseById)).toEqual({ easier: null, harder: null });
  });
});

describe('exercises without help', () => {
  it('keep their three old lines and get no guide', () => {
    const without = EXERCISES.filter((e) => !EXERCISE_GUIDES[e.id]);
    expect(without.length).toBeGreaterThan(20);
    for (const e of without) {
      expect(e.guide, e.id).toBeUndefined();
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(3);
    }
    expect(exerciseById('machine-torso-rotation')!.guide).toBeUndefined();
  });
  it('no exercise with help loses its old lines', () => {
    for (const id of Object.keys(EXERCISE_GUIDES)) {
      const e = exerciseById(id)!;
      expect(e.guide).toBe(EXERCISE_GUIDES[id]);
      expect(e.cues.length, id).toBeGreaterThanOrEqual(3);
    }
  });
  it('the 45 degree incline press says 45 degrees, not a slight incline', () => {
    const e = exerciseById('incline-bench-press')!;
    expect(e.name).toContain('45°');
    expect(e.cues.join(' ')).not.toMatch(/lichte helling|kleine helling/);
    expect(e.cues.join(' ')).toContain('45 graden');
  });
});

describe('all help', () => {
  const entries = Object.entries(EXERCISE_GUIDES);
  const FORBIDDEN_DASH = /[–—]/;
  const BATCH1 = ['back-squat', 'barbell-row', 'bench-press', 'bodyweight-calf-raise', 'bulgarian-split-squat', 'chest-supported-row', 'dip', 'eccentric-squat', 'goblet-squat', 'incline-dumbbell-press', 'lat-pulldown', 'lateral-raise', 'machine-chest-press', 'overhead-press', 'plank', 'reverse-lunge', 'seated-leg-curl', 'side-plank', 'step-up', 'triceps-pushdown'];
  const BATCH2 = ['assisted-pull-up', 'dumbbell-preacher-curl', 'incline-hammer-curl', 'leg-press', 'leg-press-calf-raise', 'overhead-triceps-extension', 'seated-calf-raise', 'seated-single-leg-curl'];
  const BATCH3 = ['archer-push-up', 'dead-hang', 'decline-push-up', 'diamond-push-up', 'dumbbell-rdl', 'glute-bridge', 'incline-push-up', 'incline-push-up-high', 'knee-push-up', 'negative-chin-up', 'negative-dip', 'pause-back-squat', 'scapular-pull-up', 'single-leg-calf-raise', 'split-squat', 'step-down-pack', 'support-hold', 'tibialis-raise', 'weighted-dip', 'weighted-pull-up'];
  const BATCH4 = ['back-extension', 'chin-up', 'dead-bug', 'deadlift', 'dumbbell-bench-press', 'dumbbell-curl', 'dumbbell-glute-bridge', 'dumbbell-row', 'dumbbell-shoulder-press', 'face-pull', 'hip-thrust', 'inverted-row', 'leg-extension', 'lying-leg-curl', 'nordic-curl', 'seated-cable-row', 'standing-calf-raise', 'step-up-pack', 'tibialis-raise-loaded', 'walking-lunge'];
  const BALANCE = ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach'];
  const BATCH5 = ['barbell-glute-bridge', 'dumbbell-frog-pump', 'glute-ham-raise', 'lateral-band-walk', 'leg-press-plates', 'single-leg-rdl', 'sumo-deadlift', 'superman', 'trap-bar-deadlift', 'weighted-ghd-hip-hinge', 'weighted-roman-chair-back-extension'];
  const BATCH6 = ['ab-wheel-rollout', 'barbell-rollout', 'cable-crunch', 'copenhagen-plank', 'hanging-leg-raise', 'pallof-press', 'horizontal-cable-chop', 'farmers-carry', 'front-squat', 'hack-squat', 'leg-press-quad-biased', 'spanish-squat', 'reverse-nordic-curl', 'hip-abduction-band', 'hip-abduction-machine', 'hip-adduction-machine', 'side-lying-hip-abduction', 'cable-hip-abduction', 'push-press', 'close-grip-bench-press'];
  const LATER = ['calf-raise-plates'];
  const NEW_BATCHES = [...BATCH3, ...BATCH4, ...BALANCE, ...BATCH5, ...BATCH6, ...LATER];
  it('has the five trial texts, the 23 steps of the other calisthenics ladders and batch 1 up to 4', () => {
    const f4f = SKILL_LADDERS.filter((l) => !['push-up', 'pull-up', 'dip'].includes(l.id)).flatMap((l) => l.steps.map((s) => s.exerciseId));
    expect(f4f).toHaveLength(23);
    expect(Object.keys(EXERCISE_GUIDES).sort()).toEqual([...['incline-bench-press', 'pull-up', 'push-up', 'romanian-deadlift', 'step-down'], ...f4f, ...BATCH1, ...BATCH2, ...NEW_BATCHES].sort());
  });
  it('every batch is twenty exercises, without duplicates', () => {
    expect(BATCH3).toHaveLength(20);
    expect(BATCH4).toHaveLength(20);
    expect(BATCH6).toHaveLength(20);
    expect(new Set(NEW_BATCHES).size).toBe(NEW_BATCHES.length);
  });
  it('every exercise that Spieren voor de berg can propose has help, so that the proposal says what you do', () => {
    expect(BATCH5).toHaveLength(11);
    const candidates = EXERCISES.filter((e) => e.pattern !== 'balance' && (['calves', 'tibialis', 'glutes'] as const).some((m) => e.primary.includes(m)));
    expect(candidates.length).toBeGreaterThan(30);
    for (const e of candidates) expect(e.guide, e.id).toBeDefined();
  });
  it('every step of a ladder has help', () => {
    for (const step of SKILL_LADDERS.flatMap((l) => l.steps)) expect(EXERCISE_GUIDES[step.exerciseId], step.exerciseId).toBeDefined();
  });
  it('new help has every required part and stays within the length of the texts that were already there', () => {
    const older = entries.filter(([id]) => !NEW_BATCHES.includes(id));
    const words = older.map(([, g]) => readMoreWords(g));
    const part = (pick: (g: (typeof entries)[number][1]) => string) => older.map(([, g]) => pick(g).length);
    const within = (n: number, list: number[], what: string) => {
      expect(n, what).toBeGreaterThanOrEqual(Math.min(...list));
      expect(n, what).toBeLessThanOrEqual(Math.max(...list));
    };
    for (const id of NEW_BATCHES) {
      const g = EXERCISE_GUIDES[id];
      expect(g, id).toBeDefined();
      for (const line of g.short) expect(line.trim().length, id).toBeGreaterThan(0);
      within(readMoreWords(g), words, `${id}: Lees verder`);
      within(g.setup.length, part((o) => o.setup), `${id}: setup`);
      within(g.movement.length, part((o) => o.movement), `${id}: movement`);
      within(g.tempo.length, part((o) => o.tempo), `${id}: tempo`);
      expect(g.source, id).toBeUndefined();
    }
  });
  for (const [id, g] of entries) {
    it(`${id}: exactly three short lines of at most 60 characters`, () => {
      expect(exerciseById(id), 'bestaat').toBeDefined();
      expect(g.short).toHaveLength(3);
      for (const line of g.short) expect(line.length, line).toBeLessThanOrEqual(60);
    });
    it(`${id}: Lees verder at most 130 words and every mistake has a solution`, () => {
      expect(readMoreWords(g)).toBeLessThanOrEqual(130);
      expect(g.mistakes.length).toBe(2);
      for (const m of g.mistakes) {
        expect(m.fault.length).toBeGreaterThan(0);
        expect(m.fix.length).toBeGreaterThan(0);
      }
    });
    it(`${id}: no dashes`, () => {
      expect(FORBIDDEN_DASH.test(JSON.stringify(g))).toBe(false);
    });
    it(`${id}: easier and harder exist, and do not point to themselves`, () => {
      for (const ref of [g.easier, g.harder]) {
        if (ref === undefined) continue;
        expect(exerciseById(ref), ref).toBeDefined();
        expect(ref).not.toBe(id);
      }
    });
    it(`${id}: no source without a licence`, () => {
      if (g.source) expect(g.source.license.length).toBeGreaterThan(0);
    });
  }
  it('the care sentence is fixed and is not in a help text itself', () => {
    expect(GUIDE_CARE).toBe('Doet het pijn, stop dan en vraag een arts of fysiotherapeut.');
    expect(FORBIDDEN_DASH.test(GUIDE_CARE)).toBe(false);
    expect(JSON.stringify(EXERCISE_GUIDES)).not.toContain('fysiotherapeut');
  });
});

describe('the display of the help', () => {
  const component = src('../../../components/forge/exercises/ExerciseGuide.tsx');
  it('no uppercase styling and no hex or rgba', () => {
    expect(component).not.toMatch(/uppercase/);
    expect(component).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(component).not.toMatch(/rgba?\(/);
  });
  it('Lees verder is a TextButton of at least 44 px and unfolds with the existing pattern', () => {
    expect(component).toContain('<TextButton');
    expect(component).toContain('mx-unfold');
    expect(component).toContain('aria-expanded');
  });
  it('the care sentence is outside the unfolding part', () => {
    const care = component.indexOf('GUIDE_CARE}');
    const unfold = component.indexOf('className="mx-unfold"');
    expect(care).toBeGreaterThan(0);
    expect(unfold).toBeGreaterThan(care);
  });
  it('Rustig and Uit: the unfolding is only .mx-unfold, which in index.css is on the final state with Rustig and Uit', () => {
    // No motion of its own: what .mx-unfold does in every mode is set in index.css.
    expect(component).not.toMatch(/transition|animate-|animation|duration/);
    expect(component).toContain('className="mx-unfold"');
  });
  it('the sheet without help still uses the old lines', () => {
    const sheet = src('../../../components/forge/exercises/ExerciseArtSheet.tsx');
    expect(sheet).toContain('splitCues(exercise.cues)');
    expect(sheet).toMatch(/exercise\.guide \?/);
  });
});
