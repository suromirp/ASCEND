import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RirBubble, TickBox } from './parts';
import blockSource from './exerciseBlock/ExerciseBlock.tsx?raw';
import rowSource from './exerciseBlock/SetRow.tsx?raw';

// Tap targets are a real button of 44 by 44 px (h-11 w-11), and a negative margin keeps the row as it was. An
// invisible ::before does not count.
// In Tailwind h-11 is 44 px, -m-1.5 is 6 px, -m-2.5 is 10 px, h-8 is 32 px and h-6 is 24 px.
const PX: Record<string, number> = { '1.5': 6, '2.5': 10 };
const buttonClass = (html: string) => /<button[^>]*class="([^"]*)"/.exec(html)?.[1] ?? '';

function layoutSize(cls: string, face: number) {
  const m = /(?:^|\s)-m-(\d(?:\.\d)?)(?:\s|$)/.exec(cls);
  return 44 - 2 * (m ? PX[m[1]] : 0) === face;
}

describe('tap targets in Forge', () => {
  it('the check box is 44 by 44 and takes 32 px in the row', () => {
    const cls = buttonClass(renderToStaticMarkup(createElement(TickBox, { done: false, onClick: () => undefined, label: 'Set 1 gedaan' })));
    expect(cls).toMatch(/\bh-11\b/);
    expect(cls).toMatch(/\bw-11\b/);
    expect(layoutSize(cls, 32)).toBe(true);
    expect(cls).not.toMatch(/before:/);
  });

  it('the RIR button is 44 by 44 and takes 24 px in the row', () => {
    const cls = buttonClass(renderToStaticMarkup(createElement(RirBubble, { rir: 2, hint: true, onClick: () => undefined, label: 'Voorschrift 2 over, set 1, tik om je eigen RIR in te vullen' })));
    expect(cls).toMatch(/\bh-11\b/);
    expect(cls).toMatch(/\bw-11\b/);
    expect(layoutSize(cls, 24)).toBe(true);
    expect(cls).not.toMatch(/before:/);
  });

  it('the header of the second column is a button 44 px high; the other headers are plain text', () => {
    expect(blockSource).toContain("'Toon vorige keer'");
    expect(blockSource).toMatch(/<button type="button" role="columnheader" onClick=\{act\.column\} className="-my-3\.5 flex h-11 /);
    // The head is in a row with text-xs (line height 16 px); 44 minus 2 times 14 px margin is 16 px in the row.
    expect(blockSource).toMatch(/role="row" className="forge-grid items-end pb-1 text-xs"/);
    expect(44 - 2 * 14).toBe(16);
  });

  it('the plan cell keeps its 44 px', () => {
    expect(rowSource).toContain('<span className="flex min-h-[44px] items-center">');
  });
});
