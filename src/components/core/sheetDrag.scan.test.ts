import { describe, expect, it } from 'vitest';

// A sheet that can be dragged down has `ref={sheetRef}` on its panel (useSheetClose), so that a new sheet cannot
// forget it. A sheet that may not close by dragging is listed below with its reason.
const EXCEPTIONS: Record<string, string> = {
  'src/components/forge/session/InputDock.tsx': 'het toetsenbord van Forge sluit met Klaar of een tik ernaast; slepen zou per ongeluk een getal laten vallen',
};
// A sheet without a grip (SheetGrip) does not show that it can be dragged away.
const GRIP_EXCEPTIONS: Record<string, string> = {
  'src/components/forge/session/InputDock.tsx': 'het toetsenbord van Forge is geen blad om weg te slepen',
};

// All source files as text, relative to src/ (without the Node types).
const SOURCES = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });

describe('sheets follow your finger', () => {
  const text = new Map(Object.entries(SOURCES).map(([path, src]) => [path.replace(/^\//, ''), src]));
  // Also the sheets of Forge, which use `forge-down` when closing.
  const files = [...text.keys()].filter((f) => text.get(f)!.includes('animate-sheet-in') || text.get(f)!.includes('forge-down'));

  it('finds the sheets', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('every sheet has ref={sheetRef} on the panel, or is listed in the exceptions with a reason', () => {
    const missing = files.filter((f) => !text.get(f)!.includes('ref={sheetRef}') && !(f in EXCEPTIONS));
    expect(missing).toEqual([]);
  });

  it('every sheet has the grip (SheetGrip) at the top, or is listed in the exceptions with a reason', () => {
    const missing = files.filter((f) => !text.get(f)!.includes('<SheetGrip />') && !(f in GRIP_EXCEPTIONS));
    expect(missing).toEqual([]);
  });

  it('every exception still exists and gives a reason', () => {
    for (const [file, reason] of Object.entries(EXCEPTIONS)) {
      expect(files).toContain(file);
      expect(reason.length).toBeGreaterThan(10);
    }
  });
});
