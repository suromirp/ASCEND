import { describe, expect, it } from 'vitest';
import bodySpot from '../../../pages/BodySpot.tsx?raw';
import bodyCheckSheet from './BodyCheckSheet.tsx?raw';

// A warning about care never sits behind a tap or in a folded part: the urgent text of a spot and the list "Naar een
// fysio of je huisarts bij" are always open, on the page of the spot and in the sheet.
describe('care on Lichaam is never behind a tap', () => {
  const sources = { 'pages/BodySpot.tsx': bodySpot, 'components/body/complaints/BodyCheckSheet.tsx': bodyCheckSheet };

  it('no collapse around the care texts', () => {
    for (const [file, text] of Object.entries(sources)) {
      expect(text, file).not.toMatch(/aria-expanded/);
      expect(text, file).not.toMatch(/mx-unfold/);
      expect(text, file).not.toMatch(/\binert=/);
      expect(text, file).not.toMatch(/(physio|fysio)Open/);
      expect(text, file).not.toMatch(/<details|<summary/);
    }
  });

  it('the emergency text and the list are shown without a tap condition', () => {
    expect(bodySpot).toMatch(/\{care\.direct && \(/);
    expect(bodySpot).toMatch(/care\.physioAll\.map/);
    expect(bodyCheckSheet).toMatch(/\{s\.direct && </);
    expect(bodyCheckSheet).toMatch(/\{s\.physio\.length > 0 && \(/);
    for (const text of Object.values(sources)) expect(text).toContain('Naar een fysio of je huisarts bij');
  });
});
