import { describe, expect, it } from 'vitest';
import { CHOICES } from '../../data/settingsChoices';
import { DUCK_MAX_MS, listenNotice, preTickDelay, preTickStillDue, restCueDuckMs, PRE_TICK_SECONDS, readRestSound, readRestVolume, REST_SOUND_FILES, REST_SOUND_GROUPS, REST_SOUNDS, restCue, vibrateInstead } from './restSounds';

describe('the nine rest sounds', () => {
  it('every sound is exactly once under one heading, in the order of the wish', () => {
    const grouped = REST_SOUND_GROUPS.flatMap((g) => g.sounds);
    expect(grouped).toEqual([...REST_SOUNDS]);
    expect(new Set(grouped).size).toBe(9);
    expect(REST_SOUND_GROUPS.map((g) => g.title)).toEqual(['Bergen', 'Rome', 'Noorden', 'Oosten', 'Overig']);
  });

  it('the choice in the settings has the same nine, with Heldere bel as advice (Koebel out after listening)', () => {
    expect(CHOICES.rustgeluid.options.map((o) => o.value)).toEqual([...REST_SOUNDS]);
    expect(CHOICES.rustgeluid.advice).toBe('clearbell');
    expect(CHOICES.rustgeluid.options.map((o) => o.label)).not.toContain('Koebel');
    expect(CHOICES.rustvolume.options.map((o) => o.value)).toEqual(['soft', 'normal', 'clear']);
    expect(CHOICES.rustvolume.advice).toBe('normal');
  });

  it('every registered recording is really in public/sounds/ (otherwise it always sounds like the bright bell)', () => {
    const present = Object.keys(import.meta.glob('../../../public/sounds/*.mp3')).map((k) => k.replace('../../../public/', ''));
    for (const path of Object.values(REST_SOUND_FILES)) expect(present, path).toContain(path);
  });

  it('texts without dashes and without capital-letter buttons', () => {
    const all = [CHOICES.rustgeluid, CHOICES.rustvolume].flatMap((d) => [d.title, d.line ?? '', ...d.options.flatMap((o) => [o.label, o.note ?? ''])]);
    for (const t of all) expect(t).not.toMatch(/[–—]/);
    expect(listenNotice('blocked')).not.toMatch(/[–—]/);
    expect(listenNotice('fallback')).not.toMatch(/[–—]/);
  });
});

describe('readRestSound: reading a saved value defensively', () => {
  it('a new choice stays', () => {
    for (const s of REST_SOUNDS) expect(readRestSound(s)).toBe(s);
  });
  it('the six old choices and Koebel go to the closest new one', () => {
    expect(readRestSound('chime')).toBe('clearbell');
    expect(readRestSound('bell')).toBe('clearbell');
    expect(readRestSound('gong')).toBe('templebell');
    expect(readRestSound('boxing')).toBe('clearbell');
    // A sound that no longer exists.
    expect(readRestSound('cowbell')).toBe('clearbell');
    expect(readRestSound('whistle')).toBe('clearbell');
    expect(readRestSound('beep')).toBe('clearbell');
  });
  it('junk is undefined, also a name of Object', () => {
    for (const r of ['trompet', 'toString', '__proto__', '', 3, null, undefined, {}]) expect(readRestSound(r)).toBeUndefined();
    expect(readRestVolume('luid')).toBeUndefined();
    expect(readRestVolume('clear')).toBe('clear');
  });
});

describe('restCue: which sound', () => {
  it('a new exercise sounds different, unless that is off', () => {
    expect(restCue(true, true)).toBe('exercise');
    expect(restCue(true, false)).toBe('set');
    expect(restCue(false, true)).toBe('set');
    expect(restCue(undefined, true)).toBe('set');
  });
});

describe('preTickDelay: the soft tick 10 seconds before the end', () => {
  const now = 1_000_000;
  it('off: no tick', () => {
    expect(preTickDelay({ endsAt: now + 90_000, total: 90 }, now, false)).toBeNull();
  });
  it('on: 10 seconds before the end', () => {
    expect(preTickDelay({ endsAt: now + 90_000, total: 90 }, now, true)).toBe(80_000);
    expect(PRE_TICK_SECONDS).toBe(10);
  });
  it('a short rest of 15 seconds or less: no tick right after ticking off', () => {
    expect(preTickDelay({ endsAt: now + 15_000, total: 15 }, now, true)).toBeNull();
    expect(preTickDelay({ endsAt: now + 16_000, total: 16 }, now, true)).toBe(6_000);
  });
  it('already past (the app was away): no more; just past: at once', () => {
    expect(preTickDelay({ endsAt: now + 5_000, total: 90 }, now, true)).toBeNull();
    expect(preTickDelay({ endsAt: now + 9_500, total: 90 }, now, true)).toBe(0);
  });
});

describe('preTickStillDue: checking again when it goes off', () => {
  const end = 1_000_000;
  it('on time or up to a second late: yes', () => {
    expect(preTickStillDue(end, end - 10_000)).toBe(true);
    expect(preTickStillDue(end, end - 9_000)).toBe(true);
  });
  it('the app was away and comes back after the moment, or after the end: never', () => {
    expect(preTickStillDue(end, end - 8_999)).toBe(false);
    expect(preTickStillDue(end, end)).toBe(false);
    expect(preTickStillDue(end, end + 60_000)).toBe(false);
  });
});

describe('restCueDuckMs: how long other audio goes quieter', () => {
  const voice = { length: 2.2, ring: 5.1 };
  it('as long as the sound lasts plus 400 ms; for a next exercise the repeat added', () => {
    expect(restCueDuckMs(voice, 'set')).toBe(5500);
    expect(restCueDuckMs(voice, 'exercise')).toBe(Math.round((2.2 + 0.12 + 5.1) * 1000) + 400);
    expect(restCueDuckMs(voice, 'pre')).toBe(600);
  });
  it('never longer than the limit', () => {
    expect(restCueDuckMs({ length: 9, ring: 9 }, 'exercise')).toBe(DUCK_MAX_MS);
  });
});

describe('never silence without notice', () => {
  it('only sound and the phone does not allow it: then it vibrates', () => {
    expect(vibrateInstead({ sound: true, vibrate: false }, 'blocked')).toBe(true);
    expect(vibrateInstead({ sound: true, vibrate: true }, 'blocked')).toBe(false);
    expect(vibrateInstead({ sound: true, vibrate: false }, 'played')).toBe(false);
    expect(vibrateInstead({ sound: true, vibrate: false }, 'fallback')).toBe(false);
  });
  it('Uit for sound: never anything in its place', () => {
    expect(vibrateInstead({ sound: false, vibrate: false }, 'blocked')).toBe(false);
  });
  it('Luister says so if it did not sound as chosen', () => {
    expect(listenNotice('played')).toBeNull();
    expect(listenNotice('blocked')).toMatch(/geen geluid/);
    expect(listenNotice('fallback')).toMatch(/heldere bel/);
  });
});
