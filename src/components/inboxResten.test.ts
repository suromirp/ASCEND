// I-401 en I-367: wat zich zonder scherm laat toetsen.
import { describe, expect, it } from 'vitest';
import adviceRaw from './FirstAdviceHost.tsx?raw';
import extraRaw from './forge/ExtraSheets.tsx?raw';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('inbox resten', () => {
  it('I-401: Bekijk voorstel staat niet naast Akkoord als het blad de lijst al toont', () => {
    expect(code(adviceRaw)).toMatch(/!listShown && <SecondaryButton/);
  });

  it('I-367: Oefening erbij zegt hoeveel er niet staan', () => {
    expect(code(extraRaw)).toMatch(/en nog \{hidden\} andere/);
  });
});
