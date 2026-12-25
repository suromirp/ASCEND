import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

// The trek screens without a trek as goal: a direct address gives one line of explanation and
// the way to Ascend, not an empty screen.
let trek = false;
vi.mock('./useHasTrekGoal', () => ({ useHasTrekGoal: () => trek }));

const { TrekOnly } = await import('./TrekOnly');

const at = (path: string) => renderToStaticMarkup(
  createElement(MemoryRouter, { initialEntries: [path] },
    createElement(Routes, null,
      createElement(Route, { element: createElement(TrekOnly) },
        createElement(Route, { path: '/etappes', element: createElement('p', null, 'ETAPPES-SCHERM') }),
        createElement(Route, { path: '/reis/paklijst', element: createElement('p', null, 'PAKLIJST-SCHERM') })))),
);

describe('TrekOnly', () => {
  it('without a trek: help and a button to Ascend, not the screen', () => {
    trek = false;
    for (const path of ['/etappes', '/reis/paklijst']) {
      const html = at(path);
      expect(html, path).not.toContain('SCHERM');
      expect(html, path).toContain('Dit scherm hoort bij een tocht.');
      expect(html, path).toContain('Naar Ascend');
    }
  });

  it('with a trek: the screen itself', () => {
    trek = true;
    expect(at('/etappes')).toContain('ETAPPES-SCHERM');
    expect(at('/reis/paklijst')).toContain('PAKLIJST-SCHERM');
  });
});
