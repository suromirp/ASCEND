import { describe, expect, it } from 'vitest';
import { noteFor } from './derive';
import { settingsHelp } from '../../../data/settingsHelp';

describe('week budget without strength', () => {
  it('names strength in the note with strength on, not with strength off', () => {
    expect(noteFor('weekbudget', true)).toContain('2 keer kracht');
    const helpOff = noteFor('weekbudget', false);
    expect(helpOff).not.toMatch(/kracht/i);
    expect(helpOff).toContain('150 minuten');
  });
  it('gives Richting the same note in both states, without times strength', () => {
    expect(noteFor('richting', false)).toBe(noteFor('richting', true));
    expect(noteFor('richting', false)).not.toMatch(/keer kracht/);
  });
  it('names times strength in the help of Richting only with strength on', () => {
    expect(JSON.stringify(settingsHelp('richting', true, true))).toContain('2 keer kracht');
    const helpOff = settingsHelp('richting', true, false)!;
    expect(JSON.stringify(helpOff)).not.toMatch(/keer kracht|kracht voorop/);
    expect(helpOff.points).toHaveLength(3);
  });
  it('gives a setting without a variant the same note', () => {
    expect(noteFor('golven', false)).toBe(noteFor('golven', true));
  });
  it('names strength in the help with strength on, not with strength off', () => {
    const helpOn = settingsHelp('weekbudget', true, true)!;
    expect(JSON.stringify(helpOn)).toContain('2 keer kracht');
    const helpOff = settingsHelp('weekbudget', true, false)!;
    expect(JSON.stringify(helpOff)).not.toMatch(/kracht/i);
    expect(helpOff.points).toHaveLength(3);
  });
});
