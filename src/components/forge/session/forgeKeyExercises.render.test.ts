import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import { OverTimeNote } from './ForgeTimers';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { WorkoutExercise, WorkoutRow } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { BlockActions } from './forgeWorkoutHelpers';
import type { ExercisePriority } from '../../../models/training';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
// The button with the drawing reads the app data, so it is left out here.
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// Rendered without a DOM, with a made-up training.
// Keyed by file name: the sources sit in the folders of forge/.
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../{session,program,muscles,exercises}/**/*.tsx'], { query: '?raw', import: 'default', eager: true })).map(([p, s]) => [`./${p.split('/').pop()}`, s]),
);
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const row = (i: number, kg: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: kg, repsLow: 5, repsHigh: 5, rir: 2 }, weightKg: kg, reps: 5, done: false, ...over });
const squat = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 'sq', exerciseId: 'back-squat', name: 'Back Squat', known: true, rows, restSec: 180, timed: false });

function block(ex: WorkoutExercise, extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(createElement(ExerciseBlock, {
    ex, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra,
  }));
}

describe('the role of the exercise', () => {
  it('is at the front of the line under the name, once', () => {
    const html = block(squat([row(0, 60)]), { role: 'Kern' });
    expect(html).toContain('data-testid="forge-rol">Kern · </span>');
    expect(html.match(/forge-rol/g)).toHaveLength(1);
  });
  it('the role comes from roleLabel in ForgeWorkout, nowhere an own list of role names in a component', () => {
    expect(SOURCES['./ForgeWorkout.tsx']).toContain('role={roleLabel(priorityOf(ex.slot))}');
    for (const [file, src] of Object.entries(SOURCES)) expect(src, file).not.toMatch(/'Bijwerk'|"Bijwerk"/);
  });
});

describe('plates per set', () => {
  it('off by default: no plate line and no empty line under a set that fits', () => {
    const html = block(squat([row(0, 60), row(1, 60)]));
    expect(html).not.toContain('per kant');
    expect(html).not.toContain('Schijven:');
    expect(html).not.toContain('ml-10 h-5');
  });
  it('on: per side under every working set', () => {
    const html = block(squat([row(0, 60), row(1, 60)]), { showPlates: true });
    expect(html.match(/per kant/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('off: that a weight does not fit exactly is still shown, only for that set', () => {
    const html = block(squat([row(0, 60), row(1, 60.3)]));
    expect(html.match(/>kan niet precies/g)).toHaveLength(1);
    expect(html).not.toMatch(/>per kant/);
    expect(html.match(/ml-10 h-5/g)).toHaveLength(1);
  });
});

describe('Hoeveel over? with the target preselected', () => {
  it('the target is preselected muted, the other choices plain', () => {
    const html = block(squat([row(0, 60, { done: true, rir: 2, rirAssumed: true }), row(1, 60)]), { quickRirRow: 'r0' });
    expect(html).toContain('2 over, set 1, het doel, staat al');
    expect(html.match(/data-aim="true"/g)).toHaveLength(1);
  });
});

describe('the line under the clock', () => {
  const prio: Record<string, ExercisePriority> = { a: 'core', c: 'accessory' };
  const exercises = [{ slot: 'a', rows: [{ kind: 'work', done: true }] }, { slot: 'c', rows: [{ kind: 'work', done: false }] }];
  const note = (startedAt: number, pauses: { from: number; to?: number }[] = []) =>
    renderToStaticMarkup(createElement(OverTimeNote, { startedAt, pauses, reference: 60, exercises, priorityOf: (s: string) => prio[s] }));
  const min = 60_000;

  it('appears after the reference in active time, with an appearance that stands still in Rustig and Uit', () => {
    const html = note(Date.now() - 64 * min);
    expect(html).toContain('Je zit op 64 minuten. Wat nog komt is bijwerk. Stoppen kan.');
    expect(html).toContain('mx-row-in');
    expect(html).not.toMatch(/animate-/);
  });
  it('a pause past the reference: the line only comes at active time', () => {
    const now = Date.now();
    expect(note(now - 64 * min, [{ from: now - 30 * min, to: now - 20 * min }])).toBe('');
    expect(note(now - 74 * min, [{ from: now - 30 * min, to: now - 20 * min }])).toContain('Je zit op 64 minuten.');
  });
  it('during a pause it is not there', () => {
    const now = Date.now();
    expect(note(now - 90 * min, [{ from: now - 5 * min }])).toBe('');
  });
  it('not started: nothing', () => {
    expect(renderToStaticMarkup(createElement(OverTimeNote, { startedAt: null, pauses: [], reference: 60, exercises, priorityOf: (s: string) => prio[s] }))).toBe('');
  });
  it('the header does not show it when only looking, readOnly or pause', () => {
    expect(SOURCES['./ForgeHeader.tsx']).toContain('{!readOnly && !preview && !paused && <OverTimeNote');
  });
});

describe('the reason behind the icon', () => {
  it('a long reason is no longer on the card; the icon Waarom zo opens the sheet, where it is shown in full', () => {
    const reason = 'Vorige keer haalde je alle herhalingen met twee in reserve, dus vandaag een stap zwaarder; voelt het zwaar, dan mag je terug naar het vorige gewicht.';
    const html = block({ ...squat([row(0, 60)]), reason });
    expect(html).not.toContain(reason);
    expect(html).toContain('aria-label="Waarom zo"');
    expect(SOURCES['./ForgeMenus.tsx']).toContain('reasonWithOwnCount(ex)');
  });
});
