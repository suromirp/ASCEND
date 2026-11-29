import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './ExerciseBlock';
import { prescriptionLine, type BlockActions } from './forgeWorkoutHelpers';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import type { WorkoutExercise, WorkoutRow } from '../../engine/forgeWorkout';
import { resumeDraft } from '../../engine/forgeInput';
import { columnOfDraft, draftFromStore, type WorkoutDraft } from './forgeDraft';
import { reasonWithOwnCount, removeSet } from '../../engine/forgeRows';
import menusSource from './ForgeMenus.tsx?raw';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// node:fs samengesteld omdat het project geen Node-typen meldt (zoals watch/watch.test.ts).
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const cssSource = nodeFs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

// Besluit 2026-11-26-forge-herinrichting-rest, echt gerenderd zonder DOM. Nagemaakte training.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const row = (i: number, kg: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: `r${i}`, kind: 'work', target: { weightKg: kg, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: kg, reps: 6, done: false, ...over });
const bench = (rows: WorkoutRow[]): WorkoutExercise => ({ slot: 'bp', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, rows, restSec: 180, timed: false });
const block = (ex: WorkoutExercise, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(ExerciseBlock, { ex, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra }));

describe('kolom Plan terug in de rij (besluit 2026-11-29)', () => {
  it('de tweede kolom is standaard het plan per set, met een knop op de kop', () => {
    const html = block(bench([row(0, 60)]));
    expect(html).toMatch(/<button[^>]*role="columnheader"[^>]*aria-label="Toon vorige keer"[^>]*>Plan/);
    expect(html).toContain('60 kg');
    expect(html).toContain('6-8');
    expect(html).not.toContain('Toon plan');
  });
  it('in Vaktaal heet de kop Voorschrift', () => {
    expect(block(bench([row(0, 60)]), { words: 'jargon' })).toMatch(/role="columnheader"[^>]*>Voorschrift/);
  });
  it('met Vorige keer in het concept zegt de kop Vorige en leest de schermlezer Vorige keer', () => {
    const html = block({ ...bench([row(0, 60)]), previous: [{ kind: 'work', weightKg: 55, reps: 9 }] as WorkoutExercise['previous'] }, { column: 'previous' });
    expect(html).toContain('aria-label="Toon plan"');
    expect(html).toContain('<span aria-hidden="true">Vorige</span><span class="sr-only">Vorige keer</span>');
    expect(html).toContain('55 kg × 9');
  });
  it('de kolomkop is een knop van 44 px hoog', () => {
    const html = block(bench([row(0, 60)]));
    const tag = /<button[^>]*role="columnheader"[^>]*>/.exec(html)?.[0] ?? '';
    expect(tag).toMatch(/\bh-11\b/);
  });
  it('tot falen staat als 7+ in Plan en als F in het rondje Over; Herh. blijft een invoervak', () => {
    const fail = row(0, 30, { target: { weightKg: 30, repsLow: 7, repsHigh: 7, failure: true, rir: 0 }, reps: undefined, rir: undefined });
    const html = block(bench([fail]));
    expect(html).toContain('7+');
    expect(html).toMatch(/aria-label="Tot falen, set 1, tik om je eigen waarde in te vullen"[^>]*><span[^>]*>F</);
    expect(html).toContain('aria-label="Herhalingen, set 1');
  });
  it('het icoon Waarom zo staat alleen als er een reden is, en niet in een training om mee te kijken', () => {
    expect(block(bench([row(0, 60)]))).not.toContain('aria-label="Waarom zo"');
    const withReason = { ...bench([row(0, 60)]), reason: 'Zelfde gewicht als vorige keer.' };
    expect(block(withReason)).toContain('aria-label="Waarom zo"');
    expect(block(withReason, { readOnly: true })).not.toContain('aria-label="Waarom zo"');
    // De reden zelf staat niet meer op de kaart.
    expect(block(withReason)).not.toContain('Zelfde gewicht als vorige keer.');
  });
  it('de waarschuwing staat apart van de reden, zichtbaar met een amber rand', () => {
    const ex = { ...bench([row(0, 60)]), notice: 'Je vorige gewicht past niet bij je sportschool.' };
    const html = block(ex);
    expect(html).toContain('Je vorige gewicht past niet bij je sportschool.');
    expect(html).not.toContain('aria-label="Waarom zo"');
    expect(html).toMatch(/border-l-2[^>]*data-testid="forge-waarschuwing"/);
    expect(html).toContain('var(--color-warning)');
  });
  it('de kop is naam plus een regel met de rol en de rust', () => {
    const html = block(bench([row(0, 60)]), { role: 'Bijwerk' });
    expect(html).toContain('Bijwerk · </span>Rust 3:00');
    expect(html).not.toContain('tussen sets');
    expect(html).not.toContain('0 van 1 sets');
  });
  it('de zin van het voorschrift blijft voor de schermlezer, als beschrijving van de tabel', () => {
    const html = block(bench([row(0, 60), row(1, 60), row(2, 60), row(3, 60)]));
    expect(html).toMatch(/<p id="bp-voorschrift" class="sr-only">4 sets van 6 tot 8 met 2 over<\/p>/);
    expect(html).toContain('aria-describedby="bp-voorschrift"');
  });
  it('de regel noemt een afwijkende laatste set en slaat eigen sets en een oefening op tijd over', () => {
    const last = row(2, 60, { target: { weightKg: 60, repsLow: 9, repsHigh: 9, failure: true } });
    expect(prescriptionLine(bench([row(0, 60), row(1, 60), last]))).toBe('2 sets van 6 tot 8 met 2 over, dan 1 set van 9+ tot falen');
    expect(prescriptionLine(bench([row(0, 60), row(1, 60), row(2, 60, { id: 'x:a1' })]))).toBe('2 sets van 6 tot 8 met 2 over');
    expect(prescriptionLine({ ...bench([row(0, 60)]), timed: true })).toBeUndefined();
  });
  it('de kolomkeuze zit in het concept: een concept zonder veld opent op het plan', () => {
    expect(columnOfDraft(undefined)).toBe('target');
    expect(columnOfDraft({})).toBe('target');
    expect(columnOfDraft({ column: 'target' })).toBe('target');
    expect(columnOfDraft({ column: 'previous' })).toBe('previous');
    expect(cssSource).toContain('.forge-grid');
  });
  it('een concept met column herstelt zonder verloren invoer (I-168), voor beide waarden', () => {
    const old = {
      v: 1, savedAt: 1_700_000_100_000, startedAt: 1_700_000_000_000, column: 'previous',
      exercises: [bench([row(0, 62.5, { reps: 7, done: true, edited: true, doneAt: 1_700_000_050_000 }), row(1, 57.5, { reps: 9, edited: true })])],
    };
    for (const column of ['previous', 'target'] as const) {
      const restored = draftFromStore(JSON.parse(JSON.stringify({ ...old, column })) as Partial<WorkoutDraft>);
      expect(restored, column).toBeDefined();
      expect(columnOfDraft(restored)).toBe(column);
      // Het plan van nu zegt 60 kg; wat je deed en typte blijft staan.
      const [ex] = resumeDraft(restored!.exercises, restored!.eased, false, [bench([row(0, 60), row(1, 60)])]);
      expect(ex.rows.map((r) => [r.weightKg, r.reps, r.done])).toEqual([[62.5, 7, true], [57.5, 9, false]]);
      const html = block(ex, { column });
      expect(html).toContain('aria-label="Gewicht, set 1: 62,5"');
      expect(html).toContain('aria-label="Herhalingen, set 1: 7"');
      expect(html).toContain('aria-label="Gewicht, set 2: 57,5"');
      expect(html).toContain('aria-label="Herhalingen, set 2: 9"');
    }
  });
  it('een concept van voor het veld notice houdt zijn samengestelde reden, een nieuw plan heeft ze apart', () => {
    const old = { ...bench([row(0, 60)]), reason: 'Je vorige gewicht past niet bij je sportschool. Zelfde gewicht als vorige keer.' };
    expect(old).not.toHaveProperty('notice');
    expect(reasonWithOwnCount(old)).toContain('past niet bij je sportschool');
  });
  it('het blad Waarom zo toont de waarschuwing en "Jij doet er 2."', () => {
    const ex = { ...bench([row(0, 60), row(1, 60), row(2, 60)]), reason: 'Je programma vraagt nu 3 sets van 6 tot 8 met 2 over.', notice: 'Past niet bij je sportschool.' };
    const fewer = removeSet(ex, 'r1').ex;
    expect(reasonWithOwnCount(fewer)).toBe('Je programma vraagt nu 3 sets van 6 tot 8 met 2 over. Jij doet er 2.');
    expect(fewer.notice).toBe('Past niet bij je sportschool.');
    expect(menusSource).toContain('ex.notice');
    expect(menusSource).toContain('reasonWithOwnCount(ex)');
  });
});

describe('Kleiner maken en Afronden op één plek', () => {
  it('het menu van de training heeft ze niet meer, de kop wel', () => {
    expect(menusSource).not.toContain('title="Kleiner maken"');
    expect(menusSource).not.toContain('title="Afronden"');
  });
});

describe('de naam van een oefening in Marcellus', () => {
  it('staat in de display-letter, niet vet, en breekt af in plaats van weg te vallen', () => {
    const html = block(bench([row(0, 60)]));
    const naam = /<span data-testid="forge-naam" class="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(naam).toContain('font-display');
    expect(naam).not.toContain('font-semibold');
    expect(naam).toContain('break-words');
  });
});

describe('het blad Set zichtbaar', () => {
  it('het setnummer is een knop van 44 bij 44 die het blad opent, in de kolom van 36 px', () => {
    const html = block(bench([row(0, 60)]));
    const knop = /<button[^>]*aria-label="Set 1, opent het blad Set"[^>]*>/.exec(html)?.[0] ?? '';
    expect(knop).toMatch(/\bh-11\b/);
    expect(knop).toMatch(/\bw-11\b/);
    expect(knop).toContain('data-sheet-from');
    expect(knop).toContain('data-swipe-ok');
    // 44 min 2 keer de negatieve marge (-mx-1 = 4 px) = 36 px in de rij.
    expect(knop).toMatch(/-mx-1\b/);
    expect(cssSource).toMatch(/\.forge-grid \{[^}]*grid-template-columns: 36px /);
  });
  it('in een training om mee te kijken is het nummer geen werkende knop', () => {
    expect(block(bench([row(0, 60)]), { readOnly: true })).toMatch(/disabled=""[^>]*aria-label="Set 1"/);
  });
});

describe('de schijven onder een set', () => {
  it('onder elke werkset als tekst, zonder knop', () => {
    const html = block(bench([row(0, 60), row(1, 60), row(2, 62.5)]), { showPlates: true });
    expect(html.match(/data-testid="forge-schijven"/g)).toHaveLength(3);
    expect(html).not.toContain('Schijven: per kant');
  });
});
