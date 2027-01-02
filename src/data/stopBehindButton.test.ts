import { describe, expect, it } from 'vitest';
import { placeBrief, placeBriefKeys } from './placeBrief';
import { SESSION_STYLE } from './sessionStyle';

describe('stop rules that stand only behind the button', () => {
  const quiet = Object.keys(SESSION_STYLE).filter((id) => SESSION_STYLE[id].stopBehindButton);
  it('are those of the easy and the long run', () => {
    expect(quiet.sort()).toEqual(['tpl_easy_run', 'tpl_long_run']);
  });
  it('never hold a sign of pain, in any way of doing the training', () => {
    for (const id of quiet) {
      const lists = [SESSION_STYLE[id].stopSignals, ...placeBriefKeys().filter((k) => k.templateId === id).map((k) => placeBrief(id, k.place)?.stopSignals ?? [])];
      for (const line of lists.flat()) expect(line).not.toMatch(/pijn/);
    }
  });
});
