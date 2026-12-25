import { describe, expect, it } from 'vitest';
import { askForLocation, locateIfGranted, locateOnce } from './locationSwitch';
import { LocateError } from '../../utils/geolocation';

const ok = () => Promise.resolve({ lat: 46.12, lon: 6.93 });

describe('turning Je locatie on', () => {
  it('succeeds with a place', async () => {
    const r = await askForLocation({ requestPermission: () => Promise.resolve('granted'), locate: ok });
    expect(r).toEqual({ status: 'found', position: { lat: 46.12, lon: 6.93 } });
  });

  it('succeeds in the browser, where the window only comes with the question for your place', async () => {
    const r = await askForLocation({ requestPermission: () => Promise.resolve(undefined), locate: ok });
    expect(r.status).toBe('found');
  });

  it('stops without searching when the permission is refused', async () => {
    let asked = false;
    const r = await askForLocation({ requestPermission: () => Promise.resolve('denied'), locate: () => { asked = true; return ok(); } });
    expect(r).toEqual({ status: 'failed', reason: 'denied' });
    expect(asked).toBe(false);
  });

  it('passes on the reason of the browser', async () => {
    const r = await askForLocation({ requestPermission: () => Promise.resolve(undefined), locate: () => Promise.reject(new LocateError('unsupported')) });
    expect(r).toEqual({ status: 'failed', reason: 'unsupported' });
  });

  it('gives up after the limit of ten seconds', async () => {
    const r = await askForLocation({ requestPermission: () => Promise.resolve('granted'), locate: () => new Promise(() => undefined), limitMs: 20 });
    expect(r).toEqual({ status: 'failed', reason: 'timeout' });
  });

  it('an unexpected error is not available, never an exception', async () => {
    const r = await askForLocation({ requestPermission: () => Promise.reject(new Error('stuk')), locate: ok });
    expect(r).toEqual({ status: 'failed', reason: 'unavailable' });
  });
});

describe('your place for your stage', () => {
  it('gives a place or a reason, also when the device does not answer', async () => {
    expect(await locateOnce({ locate: ok })).toEqual({ status: 'found', position: { lat: 46.12, lon: 6.93 } });
    expect(await locateOnce({ locate: () => Promise.reject(new LocateError('denied')) })).toEqual({ status: 'failed', reason: 'denied' });
    expect(await locateOnce({ locate: () => new Promise(() => undefined), limitMs: 20 })).toEqual({ status: 'failed', reason: 'timeout' });
  });
});

describe('your place without you asking for it', () => {
  it('is only determined with a permission that is already there', async () => {
    let asked = 0;
    const locate = () => { asked++; return ok(); };
    expect(await locateIfGranted({ getPermission: () => Promise.resolve('prompt'), locate })).toEqual({ status: 'skipped' });
    expect(await locateIfGranted({ getPermission: () => Promise.resolve('denied'), locate })).toEqual({ status: 'skipped' });
    expect(await locateIfGranted({ getPermission: () => Promise.resolve('unknown'), locate })).toEqual({ status: 'skipped' });
    expect(await locateIfGranted({ getPermission: () => Promise.reject(new Error('stuk')), locate })).toEqual({ status: 'skipped' });
    expect(asked).toBe(0);
    expect((await locateIfGranted({ getPermission: () => Promise.resolve('granted'), locate })).status).toBe('found');
    expect(asked).toBe(1);
  });
});
