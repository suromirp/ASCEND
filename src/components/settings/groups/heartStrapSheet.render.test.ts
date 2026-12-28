// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { FoundStrap, HeartStrap, StrapCheck, StrapState } from '../../../integrations/heartStrap';

const phone = vi.hoisted(() => ({ port: null as unknown }));
vi.mock('../../../integrations/heartStrap', () => ({ heartStrap: () => phone.port }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { heartRate: { lthr: 170, maxHr: 190 } } }) }));

import { heartStrapText as t } from '../../../text/heartStrap';
import { HeartStrapSheet } from './HeartStrapSheet';

let root: Root;
let check: StrapCheck;
let tell: ((state: StrapState) => void) | undefined;
let offer: ((strap: FoundStrap) => void) | undefined;
let endSearch: ((why?: 'bluetooth') => void) | undefined;
const letGo = vi.fn();
const pair = vi.fn<HeartStrap['pair']>();
const ask = vi.fn<HeartStrap['ask']>();
const turnOn = vi.fn<HeartStrap['turnOn']>();
const STRAP: FoundStrap = { id: 'AA:BB:CC:DD:EE:01', name: 'Band 01', rssi: -60 };

const text = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label);
const tap = (label: string) => act(async () => button(label)!.click());
const show = (state: StrapState) => act(async () => tell!(state));
const open = () => act(async () => root.render(createElement(MemoryRouter, null, createElement(HeartStrapSheet, { onClose: () => undefined }))));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  check = { radio: true, bluetooth: true, permission: 'granted', place: true };
  tell = offer = endSearch = undefined;
  letGo.mockReset();
  pair.mockReset().mockImplementation(async (strap) => { check = { ...check, name: strap.name }; });
  ask.mockReset().mockResolvedValue('granted');
  turnOn.mockReset().mockResolvedValue(true);
  phone.port = {
    check: async () => check,
    ask,
    turnOn,
    find: (onFound) => new Promise((resolve) => { offer = onFound; endSearch = resolve; }),
    stopFind: async () => endSearch?.(),
    pair,
    forget: async () => { check = { ...check, name: undefined }; },
    follow: (listener) => { tell = listener; return letGo; },
  } satisfies HeartStrap;
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

it('finds a strap, pairs it with a tap and shows the heart rate with its zone', async () => {
  await open();
  await tap(t.find);
  expect(button(t.finding)!.disabled).toBe(true);
  await act(async () => { offer!(STRAP); offer!({ ...STRAP, rssi: -50 }); });
  expect(document.querySelectorAll('[data-row^="band-"]')).toHaveLength(1);
  await tap(STRAP.name);
  expect(pair).toHaveBeenCalledWith(STRAP);
  await show({ phase: 'searching' });
  expect(text()).toContain(t.seeking);
  await show({ phase: 'on', bpm: 146 });
  expect(text()).toContain('146');
  expect(text()).toContain(t.zone(2));
  expect(text()).toContain(t.connected);
});

it('never keeps an old number in sight after a drop', async () => {
  check.name = STRAP.name;
  await open();
  await show({ phase: 'on', bpm: 146 });
  await show({ phase: 'searching', lost: true });
  expect(text()).not.toContain('146');
  expect(text()).toContain(t.lost);
  await show({ phase: 'on' });
  expect(text()).toContain(t.noBeat);
});

it('asks for the permission and Bluetooth first, and says what a no means', async () => {
  check = { ...check, permission: 'ask', bluetooth: false };
  ask.mockResolvedValueOnce('denied');
  await open();
  await tap(t.find);
  expect(text()).toContain(t.denied);
  expect(turnOn).not.toHaveBeenCalled();
  turnOn.mockResolvedValueOnce(false);
  await tap(t.find);
  expect(text()).toContain(t.bluetoothOff);
  expect(offer).toBeUndefined();
  await tap(t.find);
  expect(offer).toBeDefined();
});

it('a search without a strap and one that broke off both say so, and can be tried again', async () => {
  await open();
  await tap(t.find);
  await act(async () => endSearch!());
  expect(text()).toContain(t.noneFound);
  await tap(t.find);
  expect(text()).not.toContain(t.noneFound);
  await act(async () => endSearch!('bluetooth'));
  expect(text()).toContain(t.bluetoothOff);
  expect(button(t.find)!.disabled).toBe(false);
});

it('unpairing goes back to the start, and the strap is let go', async () => {
  check.name = '';
  await open();
  expect(text()).toContain(t.nameless);
  await tap(t.forget);
  expect(letGo).toHaveBeenCalledTimes(1);
  expect(button(t.find)).toBeDefined();
});

it('closing the sheet lets the strap go', async () => {
  check.name = STRAP.name;
  await open();
  await act(async () => root.render(null));
  expect(letGo).toHaveBeenCalledTimes(1);
});

it('a refusal stands there once and goes when Bluetooth comes on after all', async () => {
  check = { ...check, name: STRAP.name, bluetooth: false };
  turnOn.mockResolvedValue(false);
  await open();
  await show({ phase: 'bluetooth' });
  await tap(t.turnOn);
  expect(text().split(t.bluetoothOff)).toHaveLength(2);
  await show({ phase: 'on', bpm: 146 });
  expect(text()).not.toContain(t.bluetoothOff);
});

it('what Android refused goes when it was allowed in the phone settings', async () => {
  check = { ...check, name: STRAP.name, permission: 'ask' };
  ask.mockResolvedValue('denied');
  await open();
  await show({ phase: 'permission' });
  await tap(t.allow);
  expect(text()).toContain(t.denied);
  await show({ phase: 'searching' });
  expect(text()).not.toContain(t.denied);
});

it('an older Android with its location off says why the strap is not found', async () => {
  check = { ...check, name: STRAP.name, byPlace: true, place: false };
  await open();
  await show({ phase: 'searching' });
  expect(text()).toContain(t.placeOff);
});

it('a phone that did not answer can be asked again', async () => {
  const port = phone.port as HeartStrap;
  const answer = port.check;
  port.check = () => Promise.reject(new Error('no answer'));
  await open();
  expect(text()).toContain(t.failed);
  port.check = answer;
  await tap(t.again);
  expect(text()).not.toContain(t.failed);
  expect(button(t.find)).toBeDefined();
});
