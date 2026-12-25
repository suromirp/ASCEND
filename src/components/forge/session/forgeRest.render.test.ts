import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import { prescriptionLine, type BlockActions } from './forgeWorkoutHelpers';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { WorkoutExercise, WorkoutRow } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { resumeDraft } from '../../../engine/forge/session/forgeInput';
import { columnOfDraft, draftFromStore, type WorkoutDraft } from './forgeDraft';
import { reasonWithOwnCount, removeSet } from '../../../engine/forge/session/forgeRows';
import menusSource from './ForgeMenus.tsx?raw';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// The import name is put together because the project has no Node types.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const cssSource = nodeFs.readFileSync(new URL('../../../index.css', import.meta.url), 'utf8');

// Rendered without a DOM, with a made-up training.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const row = (i: number, kg: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: kg, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: kg, reps: 6, done: false, ...over });
const bench = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 'bp', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, rows, restSec: 180, timed: false });
const block = (ex: WorkoutExercise, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(ExerciseBlock, { ex, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra }));

describe('column Plan back in the row', () => {
  it('the second column is by default the plan per set, with a button on the header', () => {
    const html = block(bench([row(0, 60)]));
    expect(html).toMatch(/<button[^>]*role="columnheader"[^>]*aria-label="Toon vorige keer"[^>]*>Plan/);
    expect(html).toContain('60 kg');
    expect(html).toContain('6-8');
    expect(html).not.toContain('Toon plan');
  });
  it('in Vaktaal the header is called Voorschrift', () => {
    expect(block(bench([row(0, 60)]), { words: 'jargon' })).toMatch(/role="columnheader"[^>]*>Voorschrift/);
  });
  it('with Vorige keer in the draft the header says Vorige and the screen reader reads Vorige keer', () => {
    const html = block({ ...bench([row(0, 60)]), previous: [{ kind: 'work', weightKg: 55, reps: 9 }] as WorkoutExercise['previous'] }, { column: 'previous' });
    expect(html).toContain('aria-label="Toon plan"');
    expect(html).toContain('<span aria-hidden="true">Vorige</span><span class="sr-only">Vorige keer</span>');
    expect(html).toContain('55 kg × 9');
  });
  it('the column header is a button 44 px high', () => {
    const html = block(bench([row(0, 60)]));
    const tag = /<button[^>]*role="columnheader"[^>]*>/.exec(html)?.[0] ?? '';
    expect(tag).toMatch(/\bh-11\b/);
  });
  it('up to failure shows as 7+ in Plan and as F in the circle Over; Herh. stays an input field', () => {
    const fail = row(0, 30, { target: { weightKg: 30, repsLow: 7, repsHigh: 7, failure: true, rir: 0 }, reps: undefined, rir: undefined });
    const html = block(bench([fail]));
    expect(html).toContain('7+');
    expect(html).toMatch(/aria-label="Tot falen, set 1, tik om je eigen waarde in te vullen"[^>]*><span[^>]*>F</);
    expect(html).toContain('aria-label="Herhalingen, set 1');
  });
  it('the icon Waarom zo is only there when there is a reason, and not in a training to watch along', () => {
    expect(block(bench([row(0, 60)]))).not.toContain('aria-label="Waarom zo"');
    const withReason = { ...bench([row(0, 60)]), reason: 'Zelfde gewicht als vorige keer.' };
    expect(block(withReason)).toContain('aria-label="Waarom zo"');
    expect(block(withReason, { readOnly: true })).not.toContain('aria-label="Waarom zo"');
    // The reason itself is not on the card.
    expect(block(withReason)).not.toContain('Zelfde gewicht als vorige keer.');
  });
  it('the warning is separate from the reason, visible with an amber edge', () => {
    const ex = { ...bench([row(0, 60)]), notice: 'Je vorige gewicht past niet bij je sportschool.' };
    const html = block(ex);
    expect(html).toContain('Je vorige gewicht past niet bij je sportschool.');
    expect(html).not.toContain('aria-label="Waarom zo"');
    expect(html).toMatch(/border-l-2[^>]*data-testid="forge-waarschuwing"/);
    expect(html).toContain('var(--color-warning)');
  });
  it('the header is the name plus a line with the role and the rest', () => {
    const html = block(bench([row(0, 60)]), { role: 'Bijwerk' });
    expect(html).toContain('Bijwerk · </span>Rust 3:00');
    expect(html).not.toContain('tussen sets');
    expect(html).not.toContain('0 van 1 sets');
  });
  it('the sentence of the prescription stays for the screen reader, as description of the table', () => {
    const html = block(bench([row(0, 60), row(1, 60), row(2, 60), row(3, 60)]));
    expect(html).toMatch(/<p id="bp-voorschrift" class="sr-only">4 sets van 6 tot 8 met 2 over<\/p>/);
    expect(html).toContain('aria-describedby="bp-voorschrift"');
  });
  it('the line names a deviating last set and skips own sets and a timed exercise', () => {
    const last = row(2, 60, { target: { weightKg: 60, repsLow: 9, repsHigh: 9, failure: true } });
    expect(prescriptionLine(bench([row(0, 60), row(1, 60), last]))).toBe('2 sets van 6 tot 8 met 2 over, dan 1 set van 9+ tot falen');
    expect(prescriptionLine(bench([row(0, 60), row(1, 60), row(2, 60, { id: 'x:a1' })]))).toBe('2 sets van 6 tot 8 met 2 over');
    expect(prescriptionLine({ ...bench([row(0, 60)]), timed: true })).toBeUndefined();
  });
  it('the column choice is in the draft: a draft without the field opens on the plan', () => {
    expect(columnOfDraft(undefined)).toBe('target');
    expect(columnOfDraft({})).toBe('target');
    expect(columnOfDraft({ column: 'target' })).toBe('target');
    expect(columnOfDraft({ column: 'previous' })).toBe('previous');
    expect(cssSource).toContain('.forge-grid');
  });
  it('a draft with column restores without lost input, for both values', () => {
    const old = {
      v: 1, savedAt: 1_700_000_100_000, startedAt: 1_700_000_000_000, column: 'previous',
      exercises: [bench([row(0, 62.5, { reps: 7, done: true, edited: true, doneAt: 1_700_000_050_000 }), row(1, 57.5, { reps: 9, edited: true })])],
    };
    for (const column of ['previous', 'target'] as const) {
      const restored = draftFromStore(JSON.parse(JSON.stringify({ ...old, column })) as Partial<WorkoutDraft>);
      expect(restored, column).toBeDefined();
      expect(columnOfDraft(restored)).toBe(column);
      // The plan of now says 60 kg; what you did and typed stays.
      const [ex] = resumeDraft(restored!.exercises, restored!.eased, false, [bench([row(0, 60), row(1, 60)])]);
      expect(ex.rows.map((r) => [r.weightKg, r.reps, r.done])).toEqual([[62.5, 7, true], [57.5, 9, false]]);
      const html = block(ex, { column });
      expect(html).toContain('aria-label="Gewicht, set 1: 62,5"');
      expect(html).toContain('aria-label="Herhalingen, set 1: 7"');
      expect(html).toContain('aria-label="Gewicht, set 2: 57,5"');
      expect(html).toContain('aria-label="Herhalingen, set 2: 9"');
    }
  });
  it('a draft from before the field notice keeps its combined reason, a new plan has them separately', () => {
    const old = { ...bench([row(0, 60)]), reason: 'Je vorige gewicht past niet bij je sportschool. Zelfde gewicht als vorige keer.' };
    expect(old).not.toHaveProperty('notice');
    expect(reasonWithOwnCount(old)).toContain('past niet bij je sportschool');
  });
  it('the sheet Waarom zo shows the warning and "Jij doet er 2."', () => {
    const ex = { ...bench([row(0, 60), row(1, 60), row(2, 60)]), reason: 'Je programma vraagt nu 3 sets van 6 tot 8 met 2 over.', notice: 'Past niet bij je sportschool.' };
    const fewer = removeSet(ex, 'r1').ex;
    expect(reasonWithOwnCount(fewer)).toBe('Je programma vraagt nu 3 sets van 6 tot 8 met 2 over. Jij doet er 2.');
    expect(fewer.notice).toBe('Past niet bij je sportschool.');
    expect(menusSource).toContain('ex.notice');
    expect(menusSource).toContain('reasonWithOwnCount(ex)');
  });
});

describe('Kleiner maken and Afronden in one place', () => {
  it('the menu of the training no longer has them, the header does', () => {
    expect(menusSource).not.toContain('title="Kleiner maken"');
    expect(menusSource).not.toContain('title="Afronden"');
  });
});

describe('the name of an exercise in Marcellus', () => {
  it('is in the display typeface, not bold, and wraps instead of disappearing', () => {
    const html = block(bench([row(0, 60)]));
    const name = /<span data-testid="forge-naam" class="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(name).toContain('font-display');
    expect(name).not.toContain('font-semibold');
    expect(name).toContain('break-words');
  });
});

describe('the sheet Set visible', () => {
  it('the set number is a button of 44 by 44 that opens the sheet, in the column of 36 px', () => {
    const html = block(bench([row(0, 60)]));
    const button = /<button[^>]*aria-label="Set 1, opent het blad Set"[^>]*>/.exec(html)?.[0] ?? '';
    expect(button).toMatch(/\bh-11\b/);
    expect(button).toMatch(/\bw-11\b/);
    expect(button).toContain('data-sheet-from');
    expect(button).toContain('data-swipe-ok');
    // 44 minus 2 times the negative margin (-mx-1 is 4 px) is 36 px in the row.
    expect(button).toMatch(/-mx-1\b/);
    expect(cssSource).toMatch(/\.forge-grid \{[^}]*grid-template-columns: 36px /);
  });
  it('in a training to watch along the number is not a working button', () => {
    expect(block(bench([row(0, 60)]), { readOnly: true })).toMatch(/disabled=""[^>]*aria-label="Set 1"/);
  });
});

describe('the plates under a set', () => {
  it('under every working set as text, without a button', () => {
    const html = block(bench([row(0, 60), row(1, 60), row(2, 62.5)]), { showPlates: true });
    expect(html.match(/data-testid="forge-schijven"/g)).toHaveLength(3);
    expect(html).not.toContain('Schijven: per kant');
  });
});
