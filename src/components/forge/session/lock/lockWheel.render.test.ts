// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LockWheel, type Unsaid } from './LockWheel';

// Forty numbers each way, as the real row holds a limited number too.
const around = (value: number) => Array.from({ length: 81 }, (_, i) => value - 40 + i).filter((v) => v >= 0);

function Tile({ start }: { start?: number }) {
  const [value, setValue] = useState(start);
  const [unsaid] = useState<{ current: Unsaid }>(() => ({ current: new Map() }));
  return createElement(LockWheel, { what: 'kg', value, around, show: String, onSet: setValue, onStep: (d) => setValue(Math.max(0, d)), onType: () => undefined, typing: false, unsaid });
}
const kg = () => Number(screen.getByRole('spinbutton').getAttribute('aria-valuenow'));
const hold = async (ms: number) => {
  const more = screen.getByRole('button', { name: 'Meer kg' });
  fireEvent.pointerDown(more, { clientX: 5, clientY: 5 });
  // In small pieces, because the screen is drawn again only after each one.
  for (let gone = 0; gone < ms; gone += 50) await act(async () => { await vi.advanceTimersByTimeAsync(50); });
  fireEvent.pointerUp(more);
  await act(async () => { await vi.advanceTimersByTimeAsync(900); });
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('goes on past the end of the row it began with', async () => {
  render(createElement(Tile, { start: 0 }));
  await hold(12_000);
  expect(kg()).toBeGreaterThan(80);
});

it('goes on from an empty number in one hold', async () => {
  render(createElement(Tile));
  await hold(2_000);
  expect(kg()).toBeGreaterThan(5);
});
