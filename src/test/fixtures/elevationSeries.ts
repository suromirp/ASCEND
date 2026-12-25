// Made-up elevation series for engine/route/elevation.ts: one reading per second, fixed noise, no real person or
// place. The shape mimics a flat run and a hill loop as a barometer watch writes it: a slow wave with small ripples.

export interface SeriesSpec {
  minutes: number;
  // Slow waves: amplitude in metres (middle to top) and period in minutes.
  waves: { amplitudeM: number; periodMin: number; phase?: number }[];
  // Barometer ripple in metres (middle to top), slow over about 20 s.
  rippleM?: number;
  seed?: number;
}

function noise(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

export function makeAltitude(spec: SeriesSpec): { timeSec: number[]; altitudeM: number[] } {
  const rand = noise(spec.seed ?? 11);
  const n = spec.minutes * 60;
  const timeSec: number[] = [];
  const altitudeM: number[] = [];
  // The ripple: a new target every 20 s, a straight line between.
  let from = 0;
  let to = (spec.rippleM ?? 0) * rand();
  for (let i = 0; i <= n; i++) {
    if (i > 0 && i % 20 === 0) {
      from = to;
      to = (spec.rippleM ?? 0) * rand();
    }
    const ripple = from + ((to - from) * (i % 20)) / 20;
    let alt = 20;
    for (const w of spec.waves) alt += w.amplitudeM * Math.sin((2 * Math.PI * i) / (w.periodMin * 60) + (w.phase ?? 0));
    timeSec.push(i);
    // A watch writes altitude in steps of 0.2 m.
    altitudeM.push(Math.round((alt + ripple) * 5) / 5);
  }
  return { timeSec, altitudeM };
}

// Six runs: five flat ones of over half an hour to an hour, and one hill loop.
export const SIX_RUNS: { name: string; spec: SeriesSpec }[] = [
  { name: 'vlak 1', spec: { minutes: 32, waves: [{ amplitudeM: 3, periodMin: 16 }, { amplitudeM: 1.2, periodMin: 5, phase: 1 }], rippleM: 0.5, seed: 3 } },
  { name: 'vlak 2', spec: { minutes: 40, waves: [{ amplitudeM: 4, periodMin: 20 }, { amplitudeM: 1.5, periodMin: 6, phase: 2 }], rippleM: 0.5, seed: 5 } },
  { name: 'vlak 3', spec: { minutes: 45, waves: [{ amplitudeM: 5, periodMin: 22 }, { amplitudeM: 1.6, periodMin: 7 }], rippleM: 0.6, seed: 8 } },
  { name: 'vlak 4', spec: { minutes: 52, waves: [{ amplitudeM: 6, periodMin: 26 }, { amplitudeM: 1.4, periodMin: 4, phase: 0.5 }], rippleM: 0.5, seed: 13 } },
  { name: 'vlak 5', spec: { minutes: 58, waves: [{ amplitudeM: 4.5, periodMin: 29 }, { amplitudeM: 1.8, periodMin: 8, phase: 3 }], rippleM: 0.6, seed: 21 } },
  { name: 'heuvellus', spec: { minutes: 50, waves: [{ amplitudeM: 13, periodMin: 10 }, { amplitudeM: 2, periodMin: 3, phase: 1 }], rippleM: 0.6, seed: 34 } },
];
