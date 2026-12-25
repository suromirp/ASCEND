import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ trainingGoals: [], goalMilestones: [] }) }));
vi.mock('../../../state/sheetRow', () => ({ useInSheetRow: () => undefined }));
vi.mock('../../core/SkyBand', () => ({ SkyBand: ({ children }: { children: unknown }) => children }));
vi.mock('../../integrations/ImportWizard', () => ({ ImportWizard: () => null }));
vi.mock('./StartWizard', () => ({ StartWizard: () => null }));

import { StartWelcome } from './StartWelcome';

afterEach(() => vi.unstubAllGlobals());

function welcome(userAgent: string, standalone?: boolean): string {
  vi.stubGlobal('navigator', { userAgent, standalone });
  return renderToStaticMarkup(createElement(StartWelcome, { onHold: () => undefined }));
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const ADVICE = 'Zet ASCEND eerst op je beginscherm';

describe('the welcome', () => {
  it('asks on an iPhone in a browser tab for the home screen first, and lets you go on', () => {
    const html = welcome(IPHONE);
    expect(html.indexOf(ADVICE)).toBeGreaterThan(-1);
    expect(html.indexOf(ADVICE)).toBeLessThan(html.indexOf('Nieuw beginnen'));
  });

  it('names the home screen before anything else on an iPhone', () => {
    const html = welcome(IPHONE);
    expect(html.indexOf(ADVICE)).toBeLessThan(html.indexOf('eerste week'));
    expect(html.match(/<li/g)).toHaveLength(3);
  });

  it('says nothing new from the icon, on Android or on a desktop', () => {
    expect(welcome(IPHONE, true)).not.toContain(ADVICE);
    expect(welcome('Mozilla/5.0 (Linux; Android 15)')).not.toContain(ADVICE);
    expect(welcome('Mozilla/5.0 (Windows NT 10.0)')).not.toContain(ADVICE);
  });
});
