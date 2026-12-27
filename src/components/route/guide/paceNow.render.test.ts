import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { PaceAim } from '../../../engine/route/turns/paceBand';
import { PaceNow } from './PaceNow';

const HR = { lthr: 170, maxHr: 190 };
const EASY: PaceAim = { range: { fast: 350, slow: 380 }, zone: 2, whole: true };
const show = (props: object) => {
  const html = renderToStaticMarkup(createElement(PaceNow, { speedMps: 2.74, aim: EASY, back: '15:42', bpm: undefined, beaten: false, unsure: false, hr: HR, ...props }));
  return { html, text: html.replace(/<[^>]+>/g, '') };
};

it('without a heart rate the bar is that of your pace', () => {
  const { text } = show({});
  expect(text).toContain('Je training5:50 tot 6:20');
  expect(text).toContain('rustiger');
  expect(text).not.toContain('Hartslag');
});

it('with a heart rate the bar shows the zones, with the rim around the one of your training', () => {
  const { html, text } = show({ bpm: 146 });
  expect(text).toContain('Hartslag146');
  expect(text).toContain('12345');
  expect(text).not.toContain('rustiger');
  expect(html).toContain('Je hartslag is 146. Zone 2.');
  expect(html.match(/box-shadow/g)).toHaveLength(1);
  expect(show({ bpm: 146, aim: undefined }).html).not.toContain('box-shadow');
});

it('without zones the heart rate stands beside the bar of your pace', () => {
  const { text } = show({ bpm: 146, hr: undefined });
  expect(text).toContain('Hartslag146');
  expect(text).toContain('rustiger');
});

it('lights no zone while the strap does not feel skin', () => {
  // The heart and the lit part of the bar carry the plain colour of the zone.
  const lit = (html: string) => html.match(/(fill="|background:)var\(--color-effort-2\)/g)?.length ?? 0;
  expect(lit(show({ bpm: 146 }).html)).toBe(2);
  expect(lit(show({ bpm: 146, unsure: true }).html)).toBe(0);
});

it('a strap that dropped out keeps its place only where no other bar takes over', () => {
  const { html, text } = show({ aim: undefined, beaten: true });
  expect(text).toContain('Hartslag--');
  expect(text).toContain('12345');
  expect(html).not.toContain('guide-pin');
  expect(show({ beaten: true }).text).toBe(show({}).text);
});
