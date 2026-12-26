import { describe, expect, it } from 'vitest';
import { outdoorSunSentence } from '../route/outdoorSun';
import type { SessionTemplate } from '../../models/training';
import type { WeatherForecast } from '../../models/weather';
import { weatherText } from '../../text/weather';
import { clothingAdvice, clothingForTraining, clothingLinesWithWind, weatherLineForTraining, clothingKind, isHeatSession, type ClothingInput } from './clothing';

const base: ClothingInput = { kind: 'easy_run', minutes: 60, feelsC: 15, windKmh: 10, gustKmh: 15, precipMm: 0, dark: false };
const advise = (over: Partial<ClothingInput>) => clothingAdvice({ ...base, ...over });
const text = (over: Partial<ClothingInput>) => advise(over).lines.join(' ').toLowerCase();

describe('the seven test cases from the report', () => {
  it('1. easy run, feels like 3, dry, 40 minutes: long tights, thermal shirt, thin gloves, cool start', () => {
    const a = advise({ kind: 'easy_run', feelsC: 3, minutes: 40 });
    const t = a.lines.join(' ').toLowerCase();
    expect(t).toContain('thermoshirt met lange mouwen');
    expect(t).toContain('lange tight');
    expect(t).toContain('dunne handschoenen');
    expect(t).not.toContain('oorband');
    expect(t).toContain('de eerste tien minuten voel je het koel');
    expect(a.packLine).toBeUndefined();
  });

  it('2. intervals, feels like 8, dry, 60 minutes: short sleeves and shorts, warm up with a jacket', () => {
    const t = text({ kind: 'intervals', feelsC: 8, minutes: 60 });
    expect(t).toContain('shirt met korte mouwen');
    expect(t).toContain('korte broek');
    expect(t).not.toContain('handschoenen');
    expect(t).toContain('warm op met een jack aan');
  });

  it('3. cycling, feels like 6, dry, 60 minutes: thermal shirt, long trousers, thin gloves, no overshoes', () => {
    const t = text({ kind: 'bike', feelsC: 6, minutes: 60 });
    expect(t).toContain('thermoshirt');
    expect(t).toContain('lange broek');
    expect(t).toContain('dunne handschoenen');
    expect(t).not.toContain('overschoenen');
  });

  it('4. mountain trek, feels like 2, snow, wind 30, 6 hours: wind jacket, headband and gloves, and a backpack sentence', () => {
    const a = advise({ kind: 'mountain', feelsC: 2, minutes: 360, snow: true, windKmh: 30, gustKmh: 40 });
    const t = a.lines.join(' ').toLowerCase();
    expect(t).toContain('windjack');
    expect(t).toContain('dunne handschoenen');
    expect(t).toContain('oorband');
    expect(t).toContain('waterdichte schoenen');
    expect(a.lines.length).toBeLessThanOrEqual(4);
    for (const item of ['warme laag', 'muts', 'handschoenen', 'droog shirt', 'regenjas', 'zonnebril', 'gamaschen']) {
      expect(a.packLine).toContain(item);
    }
    expect(a.packLine).toContain('Boven is het kouder');
  });

  it('5. rest day walk, feels like 12, 40 percent chance of a shower, 45 minutes: thin long shirt and bring a rain jacket', () => {
    const t = text({ kind: 'rest_walk', feelsC: 12, precipProb: 40, minutes: 45 });
    expect(t).toContain('dun shirt met lange mouwen');
    expect(t).toContain('regenjack mee');
    expect(t).not.toContain('tight');
  });

  it('6. running after sunset, feels like 14, dry: short sleeves, shorts and a light', () => {
    const t = text({ kind: 'easy_run', feelsC: 14, dark: true });
    expect(t).toContain('shirt met korte mouwen');
    expect(t).toContain('korte broek');
    expect(t).toContain('lampje');
    expect(t).toContain('reflecterends');
    expect(t).not.toContain('de eerste tien minuten');
  });

  it('7. running, feels like 24, uv index 6, 60 minutes: airy shirt, sunscreen, cap and bring water', () => {
    const t = text({ kind: 'easy_run', feelsC: 24, uvIndex: 6, minutes: 60 });
    expect(t).toContain('luchtig shirt');
    expect(t).toContain('zonnebrand');
    expect(t).toContain('pet');
    expect(t).toContain('water mee');
  });
});

describe('the fixed order and the rule for what drops', () => {
  it('puts torso, hands and head, outer layer, sun or dark in that order, four lines at most', () => {
    const a = advise({ kind: 'easy_run', feelsC: 2, windKmh: 30, gustKmh: 45, dark: true });
    expect(a.lines).toHaveLength(4);
    expect(a.lines[0].toLowerCase()).toContain('thermoshirt');
    expect(a.lines[1].toLowerCase()).toContain('handschoenen');
    expect(a.lines[2].toLowerCase()).toContain('windjack');
    expect(a.lines[3].toLowerCase()).toContain('hoofdlamp');
  });

  it('with too many lines drops the sun first, then the head, never the torso', () => {
    // Cycling in the dark, freezing with rain: torso, hands and head, rain, feet and dark make
    // five.
    const five = advise({ kind: 'bike', feelsC: -2, precipMm: 2, dark: true, minutes: 60 });
    expect(five.lines.length).toBeLessThanOrEqual(4);
    expect(five.lines[0].toLowerCase()).toContain('thermoshirt');
    expect(five.lines.join(' ').toLowerCase()).toContain('licht voor en achter');
    // Sun and darkness only meet on a hike into the dark with UV: the sun drops first.
    const sunAndDark = advise({ kind: 'mountain', feelsC: -2, snow: true, precipMm: 1, uvIndex: 4, dark: true, minutes: 300 });
    expect(sunAndDark.lines.length).toBeLessThanOrEqual(4);
    expect(sunAndDark.lines[0].toLowerCase()).toContain('thermoshirt');
    expect(sunAndDark.lines.join(' ').toLowerCase()).not.toContain('zonnebril');
  });

  it('below a feel of minus 5 asks to cover bare skin', () => {
    expect(text({ kind: 'easy_run', feelsC: -8 })).toContain('bedek blote huid');
    expect(text({ kind: 'easy_run', feelsC: 0 })).not.toContain('bedek blote huid');
  });

  it('gives one line on a pleasant day', () => {
    expect(advise({ kind: 'long_run', feelsC: 12, minutes: 90 }).lines).toEqual(['Shirt en korte broek, meer is niet nodig.']);
  });
});

describe('wind, rain and sun', () => {
  it('gives a thin wind jacket with wind of 20 or gusts of 40 and T below 16', () => {
    expect(text({ kind: 'easy_run', feelsC: 3, windKmh: 20 })).toContain('windjack');
    expect(text({ kind: 'easy_run', feelsC: 3, gustKmh: 40 })).toContain('windjack');
    expect(text({ kind: 'easy_run', feelsC: 3, windKmh: 19, gustKmh: 39 })).not.toContain('windjack');
  });

  it('leaves out the wind jacket on intervals with T above 8', () => {
    expect(text({ kind: 'intervals', feelsC: 4, windKmh: 30 })).not.toContain('windjack');
  });

  it('on a walk puts the wind jacket in the backpack when it is warm enough', () => {
    expect(text({ kind: 'ruck_walk', feelsC: 14, windKmh: 30 })).toContain('windjack in de rugzak');
  });

  it('in rain dresses a runner who is warm enough differently from a walker', () => {
    expect(text({ kind: 'easy_run', feelsC: 8, precipMm: 2 })).toContain('waterafstotend jack');
    expect(text({ kind: 'easy_run', feelsC: 16, precipMm: 2 })).toContain('pet met klep');
    expect(text({ kind: 'ruck_walk', feelsC: 12, precipMm: 2 })).toContain('regenjas aan');
  });

  it('counts a chance of 60 percent as rain and 30 to 60 as a shower', () => {
    expect(text({ kind: 'ruck_walk', feelsC: 12, precipProb: 60 })).toContain('regenjas aan');
    expect(text({ kind: 'ruck_walk', feelsC: 12, precipProb: 45 })).toContain('regenjas in de rugzak');
    expect(text({ kind: 'ruck_walk', feelsC: 12, precipProb: 20 })).not.toContain('regenjas');
  });

  it('names something dry for afterwards with rain, cold and more than an hour', () => {
    expect(text({ kind: 'ruck_walk', feelsC: 4, precipMm: 3, minutes: 90 })).toContain('iets droogs');
    expect(text({ kind: 'ruck_walk', feelsC: 4, precipMm: 3, minutes: 50 })).not.toContain('iets droogs');
    expect(text({ kind: 'ruck_walk', feelsC: 10, precipMm: 3, minutes: 90 })).not.toContain('iets droogs');
  });

  it('gives a cyclist rain trousers or overshoes in long rain', () => {
    expect(text({ kind: 'bike', feelsC: 12, precipMm: 3, minutes: 60 })).toContain('regenbroek');
    expect(text({ kind: 'bike', feelsC: 12, precipMm: 3, minutes: 30 })).not.toContain('regenbroek');
  });

  it('gives overshoes for cycling below a feel of 4', () => {
    expect(text({ kind: 'bike', feelsC: 3 })).toContain('overschoenen');
  });

  it('asks for sunscreen only from uv 3 and 45 minutes', () => {
    expect(text({ kind: 'easy_run', feelsC: 15, uvIndex: 3, minutes: 45 })).toContain('zonnebrand');
    expect(text({ kind: 'easy_run', feelsC: 15, uvIndex: 3, minutes: 30 })).not.toContain('zonnebrand');
    expect(text({ kind: 'easy_run', feelsC: 15, uvIndex: 2, minutes: 60 })).not.toContain('zonnebrand');
  });

  it('always gives a mountain trek with snow sunglasses', () => {
    expect(text({ kind: 'mountain', feelsC: 0, snow: true, uvIndex: 1 })).toContain('zonnebril');
  });
});

describe('donker', () => {
  it('gives a cyclist a front and rear light, a runner a small light and a trek a head torch with a spare', () => {
    expect(text({ kind: 'bike', feelsC: 14, dark: true })).toContain('licht voor en achter');
    expect(text({ kind: 'easy_run', feelsC: 14, dark: true })).toContain('lampje');
    expect(text({ kind: 'mountain', feelsC: 14, dark: true })).toContain('reservebatterij');
  });
});

describe('the backpack sentence', () => {
  it('only comes with a long walk with a backpack or a mountain trek', () => {
    expect(advise({ kind: 'ruck_walk', feelsC: 8, minutes: 120 }).packLine).toContain('warme laag');
    expect(advise({ kind: 'ruck_walk', feelsC: 8, minutes: 90 }).packLine).toBeUndefined();
    expect(advise({ kind: 'easy_run', feelsC: 8, minutes: 200 }).packLine).toBeUndefined();
  });

  it('follows the thresholds 14, 10 and 6', () => {
    const at = (feelsC: number) => advise({ kind: 'ruck_walk', feelsC, minutes: 180 }).packLine ?? '';
    expect(at(20)).toBe('');
    expect(at(13)).toContain('warme laag');
    expect(at(13)).not.toContain('droog shirt');
    expect(at(9)).toContain('droog shirt');
    expect(at(9)).not.toContain('muts');
    expect(at(5)).toContain('muts, handschoenen');
  });

  it('on a mountain trek always names the warm layer, the wind jacket, the rain coat and the sunglasses', () => {
    const p = advise({ kind: 'mountain', feelsC: 20, minutes: 360 }).packLine ?? '';
    for (const item of ['warme laag', 'windjack', 'regenjas', 'zonnebril']) expect(p).toContain(item);
  });
});

describe('hittegewenning', () => {
  it('gets no advice to go airier', () => {
    const t = text({ kind: 'easy_run', feelsC: 28, uvIndex: 7, heatSession: true });
    expect(t).not.toContain('luchtig');
    expect(t).not.toContain('singlet');
    expect(t).not.toContain('korte broek');
    expect(t).toContain('bewust warm');
  });

  it('recognises a heat session by id or name', () => {
    expect(isHeatSession({ id: 'tpl_heat_block', name: 'Training' })).toBe(true);
    expect(isHeatSession({ id: 'x', name: 'Hittegewenning, loop met extra kleding' })).toBe(true);
    expect(isHeatSession({ id: 'tpl_easy_run', name: 'Rustige duurloop' })).toBe(false);
  });
});

describe('your own adjustment', () => {
  it('makes it lighter when you run warm and heavier when you feel cold', () => {
    expect(text({ kind: 'easy_run', feelsC: 3 })).toContain('thermoshirt met lange mouwen');
    expect(text({ kind: 'easy_run', feelsC: 3, adjustC: 2 })).toContain('dun shirt met lange mouwen');
    expect(text({ kind: 'easy_run', feelsC: 1, adjustC: -4 })).toContain('dun vest of fleece');
  });
});

describe('taal', () => {
  it('contains no thought dashes', () => {
    const all = [
      advise({ kind: 'mountain', feelsC: -8, snow: true, windKmh: 40, precipMm: 2, dark: true, uvIndex: 5, minutes: 400 }),
      advise({ kind: 'bike', feelsC: 1, precipMm: 2, dark: true }),
      advise({ kind: 'intervals', feelsC: 5, heatSession: true }),
    ];
    for (const a of all) expect([...a.lines, a.packLine ?? ''].join(' ')).not.toMatch(/[\u2013\u2014]/);
  });
});

const template = (over: Partial<SessionTemplate>): SessionTemplate => ({ id: 'tpl_easy_run', name: 'Rustige duurloop', type: 'cardio', durationVariants: { full: 40 }, ...over });

function forecast(over: { feelsC?: number; code?: number; uv?: number } = {}): WeatherForecast {
  const hours = Array.from({ length: 24 }, (_, h) => ({
    time: `2026-11-03T${String(h).padStart(2, '0')}:00`,
    tempC: 8,
    feelsC: over.feelsC ?? 3,
    precipMm: 0,
    precipProb: 5,
    windKmh: 10,
    gustKmh: 15,
    code: over.code ?? 0,
    uvIndex: over.uv ?? 0,
  }));
  return { fetchedAt: '2026-11-03T08:00:00.000Z', place: { name: 'Teststad', lat: 52, lon: 5 }, hours, days: [{ date: '2026-11-03', sunrise: '2026-11-03T07:20', sunset: '2026-11-03T16:50' }] };
}

describe('clothingKind and clothingForTraining', () => {
  it('gives strength and recovery no advice', () => {
    expect(clothingKind(template({ id: 'tpl_upper_a', type: 'strength' }))).toBeUndefined();
    expect(clothingKind(template({ id: 'tpl_herstel', type: 'recovery' }))).toBeUndefined();
    const r = clothingForTraining({ forecast: forecast(), template: template({ id: 'tpl_upper_a', type: 'strength' }), logs: [], date: '2026-11-03', durationMinutes: 45 });
    expect(r).toBeUndefined();
  });

  it('gives no advice without weather data', () => {
    expect(clothingForTraining({ forecast: undefined, template: template({}), logs: [], date: '2026-11-03', durationMinutes: 40 })).toBeUndefined();
    // A day outside the forecast.
    expect(clothingForTraining({ forecast: forecast(), template: template({}), logs: [], date: '2026-12-25', durationMinutes: 40 })).toBeUndefined();
  });

  it('knows the kind of training of its own templates and falls back on the sport for others', () => {
    expect(clothingKind(template({ id: 'tpl_intervals' }))).toBe('intervals');
    expect(clothingKind(template({ id: 'tpl_mountain_hike', type: 'hiking', sport: 'hiking' }))).toBe('mountain');
    expect(clothingKind(template({ id: 'eigen', type: 'cardio', sport: 'cycling' }))).toBe('bike');
    expect(clothingKind(template({ id: 'eigen', type: 'hiking' }))).toBe('ruck_walk');
  });

  it('turns a cold day into advice with what you put on, and includes the sunset', () => {
    // 18:00 on a weekday, 40 minutes: done at 18:40, and the sun set at 16:50.
    const a = clothingForTraining({ forecast: forecast(), template: template({}), logs: [], date: '2026-11-03', durationMinutes: 40 });
    expect(a).toBeDefined();
    const t = a!.lines.join(' ').toLowerCase();
    expect(t).toContain('thermoshirt');
    expect(t).toContain('lampje');
  });

  it('gives a heat session no airier advice', () => {
    const a = clothingForTraining({ forecast: forecast({ feelsC: 28 }), template: template({ id: 'tpl_hitte', name: 'Hittegewenning' }), logs: [], date: '2026-11-03', durationMinutes: 40 });
    expect(a!.lines.join(' ').toLowerCase()).not.toContain('luchtig');
  });
});

describe('a pleasant day', () => {
  it('starts only at 15 degrees: below that there are still long sleeves', () => {
    // Running: T is the felt temperature plus 6.
    expect(advise({ kind: 'easy_run', feelsC: 14 }).lines).toEqual(['Shirt en korte broek, meer is niet nodig.']);
    expect(text({ kind: 'easy_run', feelsC: 9 })).toContain('shirt met korte mouwen');
    // T = 14.
    const cool = advise({ kind: 'bike', feelsC: 12 });
    expect(cool.lines.join(' ')).not.toContain('meer is niet nodig');
    expect(cool.lines.join(' ').toLowerCase()).toContain('dun shirt met lange mouwen');
  });
  it('for walking and mountain treks names only the shirt', () => {
    expect(advise({ kind: 'ruck_walk', feelsC: 12, minutes: 60 }).lines).toEqual(['Shirt, meer is niet nodig.']);
    expect(advise({ kind: 'mountain', feelsC: 12, minutes: 60 }).lines).toEqual(['Shirt, meer is niet nodig.']);
  });
});

describe('nothing double in the backpack', () => {
  it('does not name the wind jacket in the outer layer when the backpack sentence already names it', () => {
    const a = advise({ kind: 'ruck_walk', feelsC: 20, minutes: 120, windKmh: 30 });
    expect(a.packLine).toContain('windjack');
    expect(a.lines.join(' ').toLowerCase()).not.toContain('windjack');
  });
  it('does not name the rain coat in the outer layer on a mountain trek with a shower', () => {
    const a = advise({ kind: 'mountain', feelsC: 12, minutes: 240, precipProb: 40 });
    expect(a.packLine).toContain('regenjas');
    expect(a.lines.join(' ').toLowerCase()).not.toContain('regenjas');
  });
  it('keeps the outer layer line when there is no backpack sentence', () => {
    const a = advise({ kind: 'ruck_walk', feelsC: 20, minutes: 60, windKmh: 30 });
    expect(a.packLine).toBeUndefined();
    expect(a.lines.join(' ').toLowerCase()).toContain('windjack in de rugzak');
  });
});

describe('the dark in the weather line', () => {
  const run = (clothingOn: boolean, id = 'tpl_easy_run') =>
    weatherLineForTraining({ forecast: forecast(), template: template({ id }), logs: [], date: '2026-11-03', durationMinutes: 40, clothingOn });
  it('only says "donker vanaf" when the clothing advice is on and itself says something about the dark', () => {
    const on = run(true)!;
    expect(on).toContain('donker vanaf 16:50');
    expect(on).not.toContain('lampje');
  });
  it('keeps "neem een lampje mee" when the clothing advice is off', () => {
    expect(run(false)).toContain('neem een lampje mee');
  });
  it('keeps "neem een lampje mee" for a training without clothing advice', () => {
    const strength = weatherLineForTraining({ forecast: forecast(), template: template({ id: 'tpl_upper_a', type: 'strength' }), logs: [], date: '2026-11-03', durationMinutes: 40, clothingOn: true });
    expect(strength === undefined || strength.includes('lampje')).toBe(true);
  });
  it('gives only one light sentence for cycling', () => {
    const line = run(true, 'tpl_bike')!;
    expect(line).not.toContain('lampje');
  });
});

// The Weather page shows the clothing advice with the UV sentence under it; they may not repeat
// or contradict each other.
describe('sunscreen: clothing advice and UV sentence on the page Weer', () => {
  const sun = (durationMinutes: number) => clothingForTraining({ forecast: forecast({ feelsC: 20, uv: 5 }), template: template({}), logs: [], date: '2026-11-03', durationMinutes });
  it('from 45 minutes the advice names the sunscreen, then the UV sentence says only the number', () => {
    const advice = sun(60);
    expect(advice?.lines.some((l) => l.includes('Zonnebrand'))).toBe(true);
    expect(advice?.sunscreenShown).toBe(true);
    expect(outdoorSunSentence({ on: true, outdoor: true, uvIndex: 5, elevationM: undefined, sunscreenSaid: !!advice?.sunscreenShown, minutes: 60, full: true })).toBe('UV 5.');
  });
  it('under 45 minutes the advice names no sunscreen and neither does the UV sentence', () => {
    const advice = sun(30);
    expect(advice?.lines.some((l) => /zonnebrand/i.test(l))).toBe(false);
    expect(advice?.sunscreenShown).toBeUndefined();
    expect(outdoorSunSentence({ on: true, outdoor: true, uvIndex: 5, elevationM: undefined, sunscreenSaid: !!advice?.sunscreenShown, minutes: 30, full: true })).toBe('UV 5.');
  });
});

describe('clothingLinesWithWind', () => {
  const advice = { lines: ['Lange broek en een shirt met lange mouwen.', 'Dun windjack aan.'], wind: 'wind 22 km/u' };
  it('Weer off: the first line starts with the wind', () => {
    expect(clothingLinesWithWind(advice, false)).toEqual(['Wind 22 km/u. Lange broek en een shirt met lange mouwen.', 'Dun windjack aan.']);
  });
  it('Weer on or no wind: the lines stay as they are', () => {
    expect(clothingLinesWithWind(advice, true)).toBe(advice.lines);
    expect(clothingLinesWithWind({ lines: advice.lines }, false)).toBe(advice.lines);
  });
});

describe('the clothes as pictures', () => {
  it('name the same clothes as the sentences, for every kind and weather', () => {
    const kinds: ClothingInput['kind'][] = ['easy_run', 'long_run', 'intervals', 'race', 'ruck_walk', 'rest_walk', 'bike', 'mountain'];
    const loose: string[] = [];
    for (const kind of kinds) for (let feelsC = -14; feelsC <= 30; feelsC += 2) for (const wet of [false, true]) for (const windKmh of [5, 45]) {
      const a = clothingAdvice({ kind, feelsC, minutes: 60, precipMm: wet ? 2 : 0, windKmh, gustKmh: windKmh, dark: false });
      // On a pleasant day the sentence names no trousers.
      if (a.lines[0] === weatherText.clothes.pleasant || a.lines[0] === weatherText.clothes.pleasantWalk) continue;
      const said = a.lines.join(' ').toLowerCase();
      const words = weatherText.clothes;
      const outer = { windJacket: words.windJacketOn, warmUpJacket: 'jack aan', rainCap: words.rainCapOnly };
      for (const item of a.wear) {
        if (item === 'rainJacket') {
          if (![words.rainThinJacket, words.rainJacketOn, words.rainBikeLong].some((w) => said.includes(w.toLowerCase()))) loose.push(`${kind} ${feelsC}: ${item}`);
          continue;
        }
        const word = item in outer ? outer[item as keyof typeof outer] : words[item as Exclude<typeof item, keyof typeof outer | 'rainJacket'>];
        if (!said.includes(word.toLowerCase())) loose.push(`${kind} ${feelsC} ${wet} ${windKmh}: ${item}`);
      }
    }
    expect(loose).toEqual([]);
  });
});
