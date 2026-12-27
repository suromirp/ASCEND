// The loop, place and training are made up; no real place names.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup as renderStatic } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { PlaceAdvice } from '../../engine/route/placeAdvice';
import { adviceLineView, ADVICE_TEXT } from '../../engine/route/placeAdviceUi';
import { PlaceAdviceLine } from '../route/PlaceAdviceLine';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [], templates: [], weather: {} }) }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));

const renderToStaticMarkup = (el: ReactNode) => renderStatic(createElement(MemoryRouter, null, el));

const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive: PlaceAdvice = { kind: 'advice', state: 'drive', rule: '0', spot, reason: 'Reden achter de i.' } as PlaceAdvice;

describe('the advice line', () => {
  it('an own choice: the line says that you chose yourself, without i', () => {
    const html = renderToStaticMarkup(createElement(PlaceAdviceLine, { view: adviceLineView(drive, { label: 'Hardlopen, buiten op een heuvel' })!, onWhy: () => undefined }));
    expect(html).toContain('Je doet het deze keer zo: Hardlopen, buiten op een heuvel.');
    expect(html).not.toContain(`aria-label="${ADVICE_TEXT.why}"`);
  });
  it('the line itself carries the i that opens the sheet Waarom dit advies', () => {
    const html = renderToStaticMarkup(createElement(PlaceAdviceLine, { view: adviceLineView(drive)!, onWhy: () => undefined }));
    expect(html).toContain('data-advice-line');
    expect(html).toContain(ADVICE_TEXT.why);
  });
});
