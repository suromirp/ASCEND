import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import type { KnownFact } from '../../../engine/planning/influence';
import { InfluenceBlock } from './InfluenceBlock';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ saveInfluence: async () => undefined }) }));

const fact: KnownFact = { reason: 'zware_beendag', title: 'Zware beendag', source: 'Beenkracht A, uit je logboek' };
const html = (facts: KnownFact[]) => renderToStaticMarkup(createElement(InfluenceBlock, { target: { date: '2026-10-24' }, entry: undefined, facts, mode: 'day' }));

describe('InfluenceBlock', () => {
  it('shows a fact as a plain line, without button, check or circle', () => {
    const out = html([fact]);
    expect(out).toContain('Dit is al bekend');
    expect(out).toContain('Zware beendag');
    expect(out).toContain('Beenkracht A, uit je logboek');
    expect(out).not.toContain('Tik als het klopt');
    expect(out).not.toContain('role="checkbox"');
    expect(out).not.toContain('<svg');
    // A known fact is told, so no button may hold its title.
    expect(out).not.toMatch(/<button[^>]*>[^<]*Zware beendag/);
  });

  it('shows no block with facts if there are none', () => {
    expect(html([])).not.toContain('Dit is al bekend');
  });
});
