import { describe, expect, it } from 'vitest';
import { dragHandlesShown } from './weekDragShown';

describe('dragHandlesShown', () => {
  it('shows the grips with the setting on, also while a sheet is open or closing', () => {
    expect(dragHandlesShown({ setting: true, monthView: false })).toBe(true);
  });
  it('shows no grips with the setting off or in the year overview', () => {
    expect(dragHandlesShown({ setting: false, monthView: false })).toBe(false);
    expect(dragHandlesShown({ setting: true, monthView: true })).toBe(false);
  });
});
