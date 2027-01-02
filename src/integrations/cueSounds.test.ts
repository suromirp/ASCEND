import { expect, it } from 'vitest';
import { resolveCueChoice } from '../engine/route/turns/cueChoice';
import { cueAudio, cueSounds, longerSounds, stepSounds, wavOf } from './cueSounds';

const fetchImpl = (async () => new Response(new Uint8Array(4))) as typeof fetch;
const decode = async () => ({ numberOfChannels: 1, length: 2, getChannelData: () => new Float32Array([0, 2]) });

it('makes a wav the phone can play: stereo, 16 bits, and never louder than it can be', () => {
  const view = new DataView(wavOf(new Float32Array([0.5, -2]), new Float32Array([0, 2])).buffer);
  expect([view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)]).toEqual([1, 2, 22_050, 16, 8]);
  expect([view.getInt16(44, true), view.getInt16(46, true), view.getInt16(48, true), view.getInt16(50, true)]).toEqual([16_384, 0, -32_767, 32_767]);
});

it('gives a tone, a word in the ear of that side with the tone behind it, or nothing', async () => {
  const options = { fetchImpl, decode };
  expect(Object.keys(await cueAudio(resolveCueChoice({ kind: 'tone' }), 'left', options))).toEqual(['wav']);
  expect(await cueAudio(resolveCueChoice({ kind: 'word' }), 'right-left', options)).toMatchObject({ say: 'Rechts, dan links', sayAt: 'Over {m} meter rechts, dan links', pan: 1, wav: expect.any(String) });
  expect(await cueAudio(resolveCueChoice({ kind: 'word' }), 'off', options)).not.toHaveProperty('sayAt');
  expect(await cueAudio(resolveCueChoice({ kind: 'word' }), 'wrongWay', options)).toMatchObject({ say: 'Je loopt de route de verkeerde kant op. Keer om.', wav: expect.any(String) });
  expect(await cueAudio(resolveCueChoice({ kind: 'silent' }), 'left', options)).toEqual({});
  expect(Object.keys(await cueSounds(resolveCueChoice(undefined), options))).toHaveLength(18);
  expect(await cueAudio(resolveCueChoice({ kind: 'tone' }), 'roundStraight', options)).toEqual({});
  expect(await cueAudio(resolveCueChoice({ kind: 'word' }), 'roundRight', options)).toMatchObject({ say: 'Rotonde, rechts', pan: 1, wav: expect.any(String) });
});

it('a missing file has no wav, so that the start can refuse it', async () => {
  expect(await cueAudio(resolveCueChoice(undefined), 'left', { fetchImpl: async () => new Response('', { status: 404 }), decode })).toEqual({});
});

it('says each step of the training, also with a tone, and nothing in silence', () => {
  const steps = [{ part: 'warmup', seconds: 600, zone: 1 }, { part: 'test', seconds: 240, zone: 3, pace: { fast: 372, slow: 388 } }, { part: 'work', seconds: 90, zone: 4 }, { part: 'race', zone: 4 }] as const;
  const made = stepSounds(resolveCueChoice({ kind: 'tone' }), steps, { on: { wav: 'x' } });
  expect(Object.values(made).map((s) => s?.say)).toEqual([
    'Loop rustig in, 10 minuten',
    'Nu de test. Loop gelijk, 4 minuten, op 6 minuten 20 per kilometer',
    'Loop nu snel, 1 minuut 30 seconden',
    'Nu je testloop. Tik als je klaar bent',
    'Je training zit erop',
  ]);
  expect(made.step0?.wav).toBe('x');
  expect(stepSounds(resolveCueChoice({ kind: 'silent' }), steps, {})).toEqual({});
});

it('says which time it is where a block begins again, and not on the way back', () => {
  const turn = { n: 3, of: 9 };
  const made = stepSounds(resolveCueChoice({ kind: 'word' }), [{ part: 'up', seconds: 60, zone: 4, turn }, { part: 'down', seconds: 120, zone: 1, turn }, { part: 'stride', seconds: 20, zone: 3, turn: { n: 1, of: 6 } }], {});
  expect(Object.values(made).map((s) => s?.say)).toEqual(['Nu hard bergop, 3 van 9, 1 minuut', 'Nu terug naar beneden, 2 minuten', 'Versnel nu soepel, 1 van 6, 20 seconden', 'Je training zit erop']);
});

it('says a much longer new route in words, also with a tone, and nothing in silence', () => {
  const made = longerSounds(resolveCueChoice({ kind: 'tone' }), { on: { wav: 'on' }, around: { wav: 'back' } });
  expect(Object.entries(made).map(([key, s]) => [key, s?.wav, s?.sayAt])).toEqual([
    ['longer', 'on', 'Je nieuwe route is {m} meter langer.'],
    ['aroundLonger', 'back', 'Keer om. Je nieuwe route is {m} meter langer.'],
    ['aroundBack', 'back', 'Keer om. Over {m} meter ben je weer op je route.'],
  ]);
  expect(longerSounds(resolveCueChoice({ kind: 'silent' }), {})).toEqual({});
});
