import { describe, expect, it } from 'vitest';
import { beginnerWeek, beginnerWeekNumber } from './beginnerStart';
import { BEGINNER_LADDER, BEGINNER_STEP_LIMIT, REFERENCE_SETS, type BeginnerLadderWeek } from '../../data/beginnerLadder';
import { buildDefaultProgramData } from '../../data/defaultProgram';

// Only the names of the files in docs. The reports are in the private repository, which cannot be read here, so the
// ones a source note may name are listed.
const DOCS = new Set(Object.keys(import.meta.glob('/docs/**/*.md')).map((p) => p.replace(/^\//, '')));
const BACKGROUND = 'ascend-admin/background/';
const REPORTS = new Set([
  'research/goal-types-endurance.md',
  'research/running-build-up.md',
  'research/walking-and-jogging-for-beginners.md',
  'research/notes/gr5-preparation/strength-programme.md',
  'vision/design-beginner-very-light.md',
].map((name) => `${BACKGROUND}${name}`));
const existsSync = (file: string) => DOCS.has(file) || REPORTS.has(file);

const weeks = BEGINNER_LADDER.map((_, i) => beginnerWeek(i + 1)!);
const strengthTemplates = buildDefaultProgramData().templates.filter((t) => t.type === 'strength' && t.exercises?.length);
const setsOf = (t: (typeof strengthTemplates)[number]) => (t.exercises ?? []).reduce((n, e) => n + e.sets, 0);
// The share of jogging in a week; plain running is all of it.
const jogShare = (w: { walkJog: { jog: number; walk: number } | null }) => (w.walkJog ? w.walkJog.jog / (w.walkJog.jog + w.walkJog.walk) : 1);
// The cap of the app on one session: 110% of the one before, rounded to 5 minutes.
const stepCap = (prev: number) => Math.round((prev * BEGINNER_STEP_LIMIT) / 5) * 5;

describe('beginnerWeek: the ladder of heel licht', () => {
  it('four weeks, after and before it the ordinary plan', () => {
    expect(weeks).toHaveLength(4);
    expect(beginnerWeek(0)).toBeUndefined();
    expect(beginnerWeek(5)).toBeUndefined();
    expect(beginnerWeek(1.5)).toBeUndefined();
    expect(beginnerWeek(-1)).toBeUndefined();
  });

  it('every week asks at most what the week after asks', () => {
    for (let i = 0; i + 1 < weeks.length; i++) {
      const [a, b] = [weeks[i], weeks[i + 1]];
      expect(a.strengthMinutes, `week ${i + 1} kracht`).toBeLessThanOrEqual(b.strengthMinutes);
      expect(a.strengthSets, `week ${i + 1} sets`).toBeLessThanOrEqual(b.strengthSets);
      expect(a.shortMinutes, `week ${i + 1} kort`).toBeLessThanOrEqual(b.shortMinutes);
      expect(a.longMinutes, `week ${i + 1} lang`).toBeLessThanOrEqual(b.longMinutes);
      expect(jogShare(a), `week ${i + 1} joggen`).toBeLessThanOrEqual(jogShare(b));
      for (const t of strengthTemplates) expect(beginnerWeek(i + 1, setsOf(t))!.strengthSets, t.id).toBeLessThanOrEqual(beginnerWeek(i + 2, setsOf(t))!.strengthSets);
    }
  });

  it('week 1: strength 30 to 40 minutes and at most half the sets', () => {
    expect(weeks[0].strengthMinutes).toBeGreaterThanOrEqual(30);
    expect(weeks[0].strengthMinutes).toBeLessThanOrEqual(40);
    expect(weeks[0].strengthSets).toBeLessThanOrEqual(REFERENCE_SETS / 2);
    for (const t of strengthTemplates) expect(beginnerWeek(1, setsOf(t))!.strengthSets, t.id).toBeLessThanOrEqual(setsOf(t) / 2);
    for (let full = 0; full <= 40; full++) expect(beginnerWeek(1, full)!.strengthSets, `${full} sets`).toBeLessThanOrEqual(full / 2);
  });

  it('Bovenlichaam A is the measure: exactly the sets of the design', () => {
    const upperA = strengthTemplates.find((t) => t.id === 'tpl_upper_a')!;
    expect(setsOf(upperA)).toBe(REFERENCE_SETS);
    expect(weeks.map((w) => w.strengthSets)).toEqual([10, 13, 17, 20]);
    // Week 3 is the short version, without extra exercises and with full sets.
    expect((upperA.exercises ?? []).filter((e) => e.priority !== 'optional').reduce((n, e) => n + e.sets, 0)).toBe(weeks[2].strengthSets);
  });

  it('never more sets than the ordinary plan', () => {
    for (let w = 1; w <= weeks.length; w++) for (let full = 0; full <= 40; full++) expect(beginnerWeek(w, full)!.strengthSets).toBeLessThanOrEqual(full);
  });

  it('no training longer than 30 minutes in week 1, except strength', () => {
    expect(weeks[0].shortMinutes).toBeLessThanOrEqual(30);
    expect(weeks[0].longMinutes).toBeLessThanOrEqual(30);
  });

  it('the long session never grows more than 10% per step (to 5 minutes, like the brake in the app)', () => {
    expect(weeks.map((w) => w.longMinutes)).toEqual([30, 35, 40, 45]);
    for (let i = 0; i + 1 < weeks.length; i++) expect(weeks[i + 1].longMinutes, `week ${i + 2}`).toBeLessThanOrEqual(stepCap(weeks[i].longMinutes));
  });

  it('the week of the start from the calendar', () => {
    expect(beginnerWeekNumber('2026-11-04', '2026-11-02')).toBe(1);
    expect(beginnerWeekNumber('2026-11-04', '2026-11-08')).toBe(1);
    expect(beginnerWeekNumber('2026-11-04', '2026-11-09')).toBe(2);
    expect(beginnerWeekNumber('2026-11-04', '2026-10-31')).toBe(0);
  });

  it('a new outcome is a copy: the ladder stays as it is', () => {
    const w = beginnerWeek(1)!;
    w.walkJog!.jog = 99;
    expect(BEGINNER_LADDER[0].walkJog.value).toEqual({ jog: 1, walk: 2 });
  });
});

describe('BEGINNER_LADDER: every number with evidence label and source', () => {
  const fields: (keyof BeginnerLadderWeek)[] = ['strengthMinutes', 'strengthSets', 'shortMinutes', 'longMinutes', 'walkJog'];
  it('the source exists and names a part', () => {
    for (const [i, rung] of BEGINNER_LADDER.entries()) {
      for (const f of fields) {
        const n = rung[f];
        const [file, part] = n.source.split(', ');
        // A file in the private repository is checked there (scripts/knowledge-index/pointers.mjs).
        expect(/^ascend-admin\/docs\/decisions\/.+\.md$/.test(file) || existsSync(file), `week ${i + 1} ${f}: ${file}`).toBe(true);
        expect(part?.length ?? 0, `week ${i + 1} ${f}`).toBeGreaterThan(0);
      }
    }
  });
  it('every week alternately jogging and walking, the jog part grows at most 1 minute per week', () => {
    expect(weeks.map((w) => w.walkJog)).toEqual([{ jog: 1, walk: 2 }, { jog: 2, walk: 2 }, { jog: 3, walk: 2 }, { jog: 4, walk: 2 }]);
    for (let i = 0; i + 1 < weeks.length; i++) expect(weeks[i + 1].walkJog!.jog - weeks[i].walkJog!.jog).toBeLessThanOrEqual(1);
  });
  it('a ratio with more than derived has a source in the research', () => {
    for (const rung of BEGINNER_LADDER) {
      if (rung.walkJog.evidence === 'afgeleid') continue;
      expect(rung.walkJog.source.startsWith(`${BACKGROUND}research/`), rung.walkJog.source).toBe(true);
    }
  });
});
