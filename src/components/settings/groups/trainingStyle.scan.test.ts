import { describe, expect, it } from 'vitest';
import src from './TrainingStyleSheet.tsx?raw';
import { saveWithLimit } from '../../forge/session/stepUndo';

describe('the sheet Calisthenics per training', () => {
  it('Liever niet is left of Akkoord; after Akkoord Ongedaan maken', () => {
    const no = src.indexOf('>Liever niet</button>');
    const yes = src.indexOf('>Akkoord</button>');
    expect(no).toBeGreaterThan(0);
    expect(yes).toBeGreaterThan(no);
    expect(src).toContain('>Ongedaan maken</TextButton>');
  });

  it('uses the sheet of the settings and the usual Segmented, with 44 px', () => {
    expect(src).toContain("from '../Sheet'");
    expect(src).toMatch(/<Segmented\s+tall/);
  });

  it('writes only through the engine and one save with a time limit', () => {
    expect(src).toContain('withStyleAccepted(');
    expect(src).toContain('withStyleUndone(');
    expect(src.match(/updateSettings\(/g)?.length).toBe(2);
    expect(src.match(/saveWithLimit\(/g)?.length).toBe(2);
  });

  it('no loose colour, no dash, no own animation, nothing under 12 px', () => {
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(src).not.toMatch(/[\u2013\u2014]/);
    expect(src).not.toMatch(/animate-|transition/);
    expect(src).not.toMatch(/text-\[(\d|1[01])px\]|text-\[11/);
  });
});

describe('an error halfway', () => {
  it('a save that fails or is too late gives failed; there is only one save, so nothing half', async () => {
    expect(await saveWithLimit(() => Promise.reject(new Error('stuk')), 50)).toBe('failed');
    expect(await saveWithLimit(() => new Promise(() => undefined), 20)).toBe('failed');
    expect(await saveWithLimit(() => Promise.resolve(), 50)).toBe('done');
  });

  it('Ongedaan maken stays if it did not succeed', () => {
    expect(src).toContain("state === 'undoFailed'");
    expect(src).toContain("state !== 'undone' && (");
  });
});
