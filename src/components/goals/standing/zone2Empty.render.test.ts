import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Without a run the card is one short line, without room held for a chart.
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ sessionLogs: [], templates: [], program: undefined, settings: {} }) }));
vi.mock('../../planning/influence/useExcludedLogIds', () => ({ useExcludedLogIds: () => new Set<string>() }));

const { AerobicTrendCard } = await import('../../running/AerobicTrendCard');

describe('Tempo bij zone 2 without a run', () => {
  it('one line, without the height of the chart', () => {
    const html = renderToStaticMarkup(createElement(AerobicTrendCard));
    expect(html).toContain('Nog geen loopjes. Elke week met een loop wordt hier een stip.');
    expect(html).toContain('data-zone2-empty');
    expect(html).not.toContain('min-height');
  });
});
