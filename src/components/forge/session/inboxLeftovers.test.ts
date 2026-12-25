// What can be tested without a screen.
import { describe, expect, it } from 'vitest';
import adviceRaw from '../../today/FirstAdviceHost.tsx?raw';
import extraRaw from './ExtraSheets.tsx?raw';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('inbox leftovers', () => {
  it('Bekijk voorstel is not next to Akkoord if the sheet already shows the list', () => {
    expect(code(adviceRaw)).toMatch(/!listShown && <SecondaryButton/);
  });

  it('Oefening erbij says how many are not there', () => {
    expect(code(extraRaw)).toMatch(/en nog \{hidden\} andere/);
  });
});
