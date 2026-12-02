import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { cappedMinutes, capsTemplate, parseSessionCap, sessionCapLine, setSessionCap } from './sessionCap';
import { capForTemplate } from './forgeTimeCap';
import { resolveEffectiveFullDuration, withDurationScope } from './substitutions';

const templates = buildDefaultProgramData().templates;
const byId = (id: string) => templates.find((t) => t.id === id)!;

describe('tijd per training (I-247)', () => {
  afterEach(() => setSessionCap(undefined));

  it('kent alleen 30, 45, 60, 75 en 90', () => {
    expect(parseSessionCap(30)).toBe(30);
    expect(parseSessionCap(0)).toBeUndefined();
    expect(parseSessionCap(40)).toBeUndefined();
    expect(parseSessionCap('60')).toBeUndefined();
  });

  it('kort een training in, nooit een wedstrijd, test of ijktocht', () => {
    const exempt = templates.filter((t) => !capsTemplate(t));
    for (const t of exempt) expect(cappedMinutes(200, t, 30)).toBe(200);
    expect(cappedMinutes(77, byId('tpl_long_run'), 30)).toBe(30);
    expect(cappedMinutes(25, byId('tpl_long_run'), 30)).toBe(25);
    expect(cappedMinutes(77, byId('tpl_long_run'), 0)).toBe(77);
  });

  it('Week leest de grens via het register, en een eigen vaste lengte blijft', () => {
    const long = byId('tpl_long_run');
    const free = resolveEffectiveFullDuration(long, '2026-12-06', null);
    expect(free).toBeGreaterThan(30);
    expect(withDurationScope({ sessionCap: 30 }, () => resolveEffectiveFullDuration(long, '2026-12-06', null))).toBe(30);
    expect(withDurationScope({ sessionCap: 30 }, () => resolveEffectiveFullDuration(long, '2026-12-06', null, 70))).toBe(70);
    // Na het voorbeeld is het register weer zoals het was.
    expect(resolveEffectiveFullDuration(long, '2026-12-06', null)).toBe(free);
  });

  it('Forge neemt de laagste van zijn eigen grens en de tijd per training', () => {
    const upper = byId('tpl_upper_a');
    expect(capForTemplate(upper, { strength: 0, legs: 0 }, 0)).toBe(0);
    expect(capForTemplate(upper, { strength: 0, legs: 0 }, 45)).toBe(45);
    expect(capForTemplate(upper, { strength: 60, legs: 0 }, 45)).toBe(45);
    expect(capForTemplate(upper, { strength: 45, legs: 0 }, 60)).toBe(45);
    expect(capForTemplate(byId('tpl_long_run'), { strength: 45, legs: 45 }, 30)).toBe(0);
  });

  it('zegt in één zin wat niet past, en niets als niets ingekort wordt', () => {
    expect(sessionCapLine(30, [], true)).toBeUndefined();
    expect(sessionCapLine(0, [{ name: 'Lange duurloop', wanted: 77 }], true)).toBeUndefined();
    expect(sessionCapLine(30, [{ name: 'Rustige duurloop', wanted: 40 }, { name: 'Lange duurloop', wanted: 77 }], true))
      .toBe('Je doel vraagt trainingen tot 77 minuten (Lange duurloop); met 30 minuten per training blijft het plan daaronder, en dat maakt je doel lastiger te halen.');
    expect(sessionCapLine(45, [{ name: 'Benen A', wanted: 60 }], false)).toBe('Met 45 minuten per training blijven je trainingen korter dan het plan ze wil (Benen A tot 60 minuten).');
  });
});
