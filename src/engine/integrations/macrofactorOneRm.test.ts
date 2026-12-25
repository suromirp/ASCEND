import { describe, expect, it } from 'vitest';
import { isOneRmSheetName, mergeOneRmResults, oneRmFromMacroFactor, readOneRmRows } from './macrofactorOneRm';
import type { Cell } from './sheetTable';

// Made-up sheets in the shape of "Exercises - 1-RM": a Date column, then one column per exercise with the unit in its
// heading, and empty cells on the days an exercise was not trained.

describe('isOneRmSheetName', () => {
  it('recognises the 1-RM sheet by its name and leaves 3-RM and 10-RM alone', () => {
    for (const name of ['Exercises - 1-RM', '1RM', '1 RM', 'exercises 1rm', 'Exercises - 1-RM.csv', 'One Rep Max']) expect(isOneRmSheetName(name), name).toBe(true);
    for (const name of ['Exercises - 3-RM', 'Exercises - 10-RM', '11-RM', 'Exercises - Heaviest Weight', 'Weight Trend', '', undefined]) expect(isOneRmSheetName(name), String(name)).toBe(false);
  });
});

describe('readOneRmRows', () => {
  const rows: Cell[][] = [
    ['Date', 'Back Squat (kg)', 'Hanging Leg Raise (kg)', 'Fantasie Oefening (kg)'],
    ['2026-10-05', 100, '', ''],
    ['2026-10-12', 102.456, 40, ''],
    ['2026-10-19', '', 41.5, 60],
  ];

  it('gives per exercise the series of date and kg, oldest first, with empty cells skipped', () => {
    const result = readOneRmRows(rows)!;
    expect(result.skippedCells).toBe(0);
    expect(result.exercises).toEqual([
      { name: 'Back Squat', points: [{ date: '2026-10-05', kg: 100 }, { date: '2026-10-12', kg: 102.46 }] },
      { name: 'Hanging Leg Raise', points: [{ date: '2026-10-12', kg: 40 }, { date: '2026-10-19', kg: 41.5 }] },
      { name: 'Fantasie Oefening', points: [{ date: '2026-10-19', kg: 60 }] },
    ]);
  });

  it('looks for the header below a title row and reads the columns by name, not by place', () => {
    const result = readOneRmRows([['MacroFactor export'], ['Hanging Leg Raise (kg)', 'Date'], [40, '2026-10-12']])!;
    expect(result.exercises).toEqual([{ name: 'Hanging Leg Raise', points: [{ date: '2026-10-12', kg: 40 }] }]);
  });

  it('converts pounds to kilos', () => {
    const result = readOneRmRows([['Date', 'Back Squat (lbs)'], ['2026-10-05', 225]])!;
    expect(result.exercises[0].points).toEqual([{ date: '2026-10-05', kg: 102.06 }]);
  });

  it('reads a number with a comma and a date with a time', () => {
    const result = readOneRmRows([['Date', 'Back Squat (kg)'], ['2026-10-05 07:30', '100,5']])!;
    expect(result.exercises[0].points).toEqual([{ date: '2026-10-05', kg: 100.5 }]);
  });

  it('counts what was there but could not be read, and skips it', () => {
    const result = readOneRmRows([['Date', 'Back Squat (kg)'], ['2026-10-05', 100], ['2026-10-06', -5], ['2026-10-07', 'veel'], ['geen datum', 90], ['2026-10-09', 5000]])!;
    expect(result.exercises[0].points).toEqual([{ date: '2026-10-05', kg: 100 }]);
    expect(result.skippedCells).toBe(4);
  });

  it('a header that occurs twice is one exercise, and the last value of a day counts', () => {
    const result = readOneRmRows([['Date', 'Back Squat (kg)', 'back squat (kg)'], ['2026-10-05', 100, ''], ['2026-10-05', '', 101]])!;
    expect(result.exercises).toEqual([{ name: 'Back Squat', points: [{ date: '2026-10-05', kg: 101 }] }]);
  });

  it('leaves out an exercise without a single usable value', () => {
    expect(readOneRmRows([['Date', 'Back Squat (kg)', 'Leeg (kg)'], ['2026-10-05', 100, '']])!.exercises.map((e) => e.name)).toEqual(['Back Squat']);
  });

  it('returns nothing for a table without a date column', () => {
    expect(readOneRmRows([['Oefening', 'Gewicht'], ['Back Squat', 100]])).toBeUndefined();
    expect(readOneRmRows([['Date']])).toBeUndefined();
    expect(readOneRmRows([])).toBeUndefined();
  });
});

describe('mergeOneRmResults and oneRmFromMacroFactor', () => {
  const a = readOneRmRows([['Date', 'Back Squat (kg)'], ['2026-10-05', 100], ['2026-10-12', 101]])!;
  const b = readOneRmRows([['Date', 'Back Squat (kg)', 'Hanging Leg Raise (kg)'], ['2026-10-12', 102, 40], ['2026-10-19', 103, '']])!;

  it('merges two sheets: the days together, the later value wins', () => {
    const merged = mergeOneRmResults(a, b);
    expect(merged.exercises.find((e) => e.name === 'Back Squat')?.points).toEqual([
      { date: '2026-10-05', kg: 100 },
      { date: '2026-10-12', kg: 102 },
      { date: '2026-10-19', kg: 103 },
    ]);
    expect(merged.exercises).toHaveLength(2);
    expect(mergeOneRmResults(undefined, b)).toBe(b);
  });

  it('stores per exercise the series with the source MacroFactor', () => {
    expect(oneRmFromMacroFactor(a)).toEqual([{ exerciseName: 'Back Squat', source: 'macrofactor', points: [{ date: '2026-10-05', kg: 100 }, { date: '2026-10-12', kg: 101 }] }]);
  });
});
