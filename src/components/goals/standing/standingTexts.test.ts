import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { RhythmCard, RhythmSheet } from './RhythmCard';
import { LegFatigueInfoSheet } from '../../body/LegFatigueInfoSheet';
import { IntensityMixCard } from './IntensityMixCard';
import { intensityInfo } from './standingChartData';
import { StandingSummary } from './StandingSummary';
import type { Rhythm } from '../../../engine/goals/standingRhythm';
import type { IntensityMix } from '../../../engine/goals/standing';

// Sheets render through a portal to document.body. Without a DOM they render in place.
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: unknown }) => children }));

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => undefined;

describe('Je stand, the texts of the parts', () => {
  it('the sheet Ritme explains the little dots and the count', () => {
    const out = html(createElement(RhythmSheet, { onClose: noop }));
    expect(out).toContain('Wat je hier ziet');
    expect(out).toContain('Elke kolom is een week, elk stipje een geplande training.');
    expect(out).toContain('Mint is gedaan, grijs is niet gedaan, een open rondje komt deze week nog.');
    expect(out).toContain('Deze week telt nog niet mee.');
  });

  it('the sheet Benen says what the number is and where the limits are', () => {
    const out = html(createElement(LegFatigueInfoSheet, { onClose: noop }));
    expect(out).toContain('Hoe fris zijn je benen?');
    expect(out).toContain('Het getal bij Benen is een schatting');
    expect(out).toContain('Fris genoeg voor een testloop.');
    expect(out).toContain('Gebruik hem als kompas, niet als weegschaal.');
  });

  it('the card Ritme: the judgment and the sentence, or honestly that there is still too little', () => {
    const week = { weekStart: '2026-10-19', done: 3, planned: 4, missed: 1, open: 0, current: false };
    const enough: Rhythm = { enough: true, status: 'nearly', verdict: 'Bijna op schema', sentence: 'Laatste 2 weken: 6 van 8 gedaan.', fact: '6 van 8', weeks: [week, { ...week, weekStart: '2026-10-26' }] };
    const out = html(createElement(RhythmCard, { rhythm: enough, mainPast: false }));
    expect(out).toContain('Bijna op schema');
    expect(out).toContain('Laatste 2 weken: 6 van 8 gedaan.');
    const few: Rhythm = { enough: false, fact: 'nog niets', weeks: [week] };
    expect(html(createElement(RhythmCard, { rhythm: few, mainPast: false }))).toContain('Na twee volle weken zie je hier je ritme.');
    expect(html(createElement(RhythmCard, { rhythm: few, mainPast: true }))).toContain('Na je hoofddoel staat er niets meer gepland.');
  });

  it('the three lines: label, word and fact per line, the amber dot only for let op', () => {
    const line = { id: 'belasting', label: 'Belasting', word: 'Zwaar', fact: 'wordt 475, gewoonlijk 300', to: '/stand/belasting', warn: true };
    const raw = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(StandingSummary, { lines: [line, { ...line, id: 'ritme', label: 'Ritme', word: 'Achter', fact: '5 van 8', to: '/stand/ritme', warn: false }] })));
    const out = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(out).toContain('Belasting Zwaar wordt 475, gewoonlijk 300');
    expect(out).toContain('Ritme Achter 5 van 8');
    expect(raw.match(/--color-warning/g)).toHaveLength(1);
    expect(raw).toContain('aria-label="Belasting: Zwaar, wordt 475, gewoonlijk 300, let op. Open Belasting."');
    // The fact breaks without a single number left alone on the second line at 360 px.
    expect(raw).toMatch(/text-pretty[^>]*>wordt 475, gewoonlijk 300</);
  });

  it('Intensiteit: every line of the legend has a dot in the tint of its part of the bar', () => {
    const mix: IntensityMix = {
      sessions: { easy: 6, middle: 2, hard: 1 }, minutes: { easy: 300, middle: 60, hard: 40 }, totalMinutes: 400,
      measuredSessions: 9, plannedSessions: 0, unit: 'minutes', easyShare: 0.75, easyTooHard: [], easyNearLimit: [], total: 9,
    };
    const raw = renderToStaticMarkup(createElement(IntensityMixCard, { mix }));
    expect(raw.match(/rounded-full align-middle/g)).toHaveLength(3);
    // Each part stays whole: dot, number, word and minutes do not break apart.
    expect(raw.match(/<span class="whitespace-nowrap">/g)).toHaveLength(3);
    for (const o of ['0.4', '0.7', '1']) expect(raw).toContain(`opacity:${o}`);
    const out = html(createElement(IntensityMixCard, { mix }));
    expect(out).toContain('75% rustig (300 min)');
    // What was counted and the 80% are behind the info button, not on the card.
    expect(out).not.toContain('Goede duursporters');
    expect(out).not.toContain('Uit je hartslag.');
    const info = intensityInfo(mix).join(' ');
    expect(info).toContain('De streep op de balk staat op 80% rustig');
    expect(info).toContain('Uit je hartslag.');
  });
});

describe('Bergaf is called Bergaf everywhere', () => {
  it('the sheet Bergaf says nowhere Dalen or Afdaling as a word for the subject', async () => {
    const { DescentBody } = await import('./DescentCard');
    const weeks = [{ weekStart: '2026-10-05', metres: 120, biggestDay: 120 }, { weekStart: '2026-10-12', metres: 0, biggestDay: 0 }];
    for (const out of [html(createElement(DescentBody, { weeks })), html(createElement(DescentBody, { weeks: [{ weekStart: '2026-10-05', metres: 0, biggestDay: 0 }], routeDayDescent: 600 }))]) {
      expect(out).not.toMatch(/\bDalen\b|Afdaling/);
    }
  });
});
