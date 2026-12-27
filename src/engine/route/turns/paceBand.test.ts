import { expect, it } from 'vitest';
import { racePaces } from '../../running/racePaces';
import { paceAim, paceBand, paceOfSpeed } from './paceBand';

const paces = racePaces([{ km: 5, minutes: 25, date: '2026-01-10' } as never]);

it('takes the pace the training asks, with its zone', () => {
  expect(paceAim('tpl_easy_run', paces)).toEqual({ range: paces!.easy, zone: 2, whole: true });
  expect(paceAim('tpl_tempo_run', paces)).toEqual({ range: paces!.threshold, zone: 3, whole: false });
  expect(paceAim('tpl_intervals', paces)).toEqual({ range: paces!.interval, zone: 4, whole: false });
});

it('makes up no pace without a test, a training or a pace of its own', () => {
  expect(paceAim('tpl_easy_run', undefined)).toBeUndefined();
  expect(paceAim(undefined, paces)).toBeUndefined();
  expect(paceAim('tpl_long_hike', paces)).toBeUndefined();
});

it('puts slower left and faster right, and keeps you in sight', () => {
  const range = { fast: 350, slow: 380 };
  const { from, to, at } = paceBand(range, 365);
  expect(from).toBeGreaterThan(0);
  expect(to).toBeLessThan(1);
  expect(at).toBeCloseTo(0.5);
  expect(paceBand(range, 380).at).toBeCloseTo(from);
  expect(paceBand(range, 900).at).toBe(0.03);
  expect(paceBand(range, 150).at).toBe(0.97);
  expect(paceBand(range).at).toBeUndefined();
});

it('gives no pace while you stand still', () => {
  expect(paceOfSpeed(2.5)).toBe(400);
  expect(paceOfSpeed(0)).toBeUndefined();
  expect(paceOfSpeed(0.7)).toBeUndefined();
  expect(paceOfSpeed(undefined)).toBeUndefined();
});
