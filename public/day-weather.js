// The weather of the day, one script for the app, the service worker (morning notice) and later Android.
// Plain JavaScript without import, DOM or library: it sets `ascendDayWeather` on the global. Pure; the caller
// fetches. Tests: src/engine/weather/dayWeather.test.ts.

(function (root) {
  'use strict';

  // "The day" is 7 to 22 h; later than 7 means the rest of the day.
  var DAY_FROM_HOUR = 7;
  var DAY_TO_HOUR = 22;
  // An hour with at least this much precipitation is a wet hour.
  var WET_MM = 0.2;
  // When more than this share of hours is wet, the day's sky is rain (or snow).
  var WET_SHARE_SKY = 0.5;
  // Frost: an hour at or below zero.
  var FROST_C = 0;
  // Sunburn advice from this UV index, when it is not cold.
  var SUN_UV = 5;
  var SUN_MIN_FEELS_C = 15;
  // A stored forecast may fill a morning notice up to this age. The same limit for the service worker and Android.
  var NOTICE_MAX_AGE_HOURS = 36;
  // The parts of Vandaag that use the weather, all on by default. All off: nothing goes to the weather service,
  // not from the service worker either. Same as needsWeather in the app (a test checks).
  var WEATHER_PARTS = ['weatherLine', 'dayWeather', 'weatherSwap', 'clothingAdvice'];

  // Clothing for the day (not for a training): the highest feels-like temperature sets the base, the lowest whether
  // to add. Common practice, not from research; training has its own advice (engine/weather/clothing.ts).
  var CLOTHING = {
    winterBelow: 0,
    thickBelow: 8,
    jacketBelow: 14,
    sweaterBelow: 19,
    shirtBelow: 25,
    hatBelow: 3,
    coolMorningBelow: 10,
    coolHoursBelow: 13,
  };

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function localDate(now) {
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : undefined;
  }

  function isThunder(code) {
    return code >= 95 && code <= 99;
  }
  function isSnow(code) {
    return (code >= 71 && code <= 77) || code === 85 || code === 86;
  }
  function isFog(code) {
    return code === 45 || code === 48;
  }
  // 0 clear, 1 partly cloudy, 2 cloudy.
  function cloudScore(code) {
    if (code <= 1) return 0;
    if (code === 2) return 1;
    return 2;
  }

  // Is anything that uses the weather on? A part is on unless switched off.
  function usesWeather(overviews) {
    var o = overviews && typeof overviews === 'object' ? overviews : {};
    return WEATHER_PARTS.some(function (key) {
      return typeof o[key] === 'boolean' ? o[key] : true;
    });
  }

  // Ascending hours to runs: [7, 8, 21] becomes [{7, 9}, {21, 22}].
  function partsOf(list) {
    var parts = [];
    list.forEach(function (hour) {
      var last = parts[parts.length - 1];
      if (last && last.to === hour) last.to = hour + 1;
      else parts.push({ from: hour, to: hour + 1 });
    });
    return parts;
  }

  // The words. The service worker uses these; the app may pass its own set in another language (src/text/weather).
  var WORDS = {
    sky: { zon: 'Zonnig', halfbewolkt: 'Half bewolkt', bewolkt: 'Bewolkt', mist: 'Mistig', regen: 'Regen', sneeuw: 'Sneeuw', onweer: 'Onweer' },
    until: function (hour) { return 'tot ' + hour; },
    from: function (hour) { return 'vanaf ' + hour; },
    at: function (hour) { return String(hour); },
    between: function (from, to) { return from + ' tot ' + to; },
    hours: function (span) { return span + ' uur'; },
    nowAndThen: function (span) { return span + ' uur, wisselend'; },
    allDay: 'de hele dag',
    temperatures: function (low, high) { return low + ' tot ' + high + '°'; },
    clothes: {
      winter: 'Winterjas, muts en handschoenen.',
      thickCold: 'Dikke jas, muts en handschoenen.',
      thick: 'Dikke jas.',
      jacket: 'Jas of dikke trui.',
      sweaterCold: 'Trui of licht jack, op de koude uren een jas.',
      sweater: 'Trui of licht jack.',
      shirtCool: 'T-shirt, met een trui voor de koele uren.',
      shirt: 'T-shirt.',
      light: 'Luchtig, en drink genoeg.',
      grip: 'Schoenen met grip.',
      rain: 'Regenjas mee.',
      ice: 'Let op gladheid.',
      sunscreen: 'Zonnebrand.',
    },
  };

  // One run without "uur" after it: "tot 9", "vanaf 20", "21" (one hour), "14 tot 17".
  function partText(p, from, to, single, w) {
    if (p.from <= from) return w.until(p.to);
    if (p.to >= to + 1) return w.from(p.from);
    if (single && p.to - p.from === 1) return w.at(p.from);
    return w.between(p.from, p.to);
  }

  // Hours as text. One run: "tot 9 uur", "vanaf 20 uur", "de hele dag", "14 tot 17 uur". Two runs with a gap:
  // "7 tot 9, 21 uur". More: first to last hour with "wisselend".
  function spanText(span, from, to, words) {
    var w = words || WORDS;
    var parts = Array.isArray(span.parts) && span.parts.length > 0 ? span.parts : [span];
    if (parts.length === 1) {
      var p = parts[0];
      if (p.from <= from && p.to >= to + 1) return w.allDay;
      return w.hours(partText(p, from, to, false, w));
    }
    if (parts.length === 2) return w.hours(partText(parts[0], from, to, true, w) + ', ' + partText(parts[1], from, to, true, w));
    return w.nowAndThen(w.between(parts[0].from, parts[parts.length - 1].to));
  }

  // One day's weather from forecast hours (models/weather.ts: time 'YYYY-MM-DDTHH:00', tempC, feelsC, precipMm,
  // precipProb, code, uvIndex). `now` on the same day: only the rest of it. `hoursSpan` { from, to }: those hours, both
  // included, instead of the day from 7 to 22 h. Nothing without hours.
  function summarizeDay(hours, date, now, hoursSpan) {
    var from = hoursSpan ? hoursSpan.from : DAY_FROM_HOUR;
    if (now && localDate(now) === date) from = Math.max(from, now.getHours());
    var to = hoursSpan ? hoursSpan.to : DAY_TO_HOUR;
    if (from > to) return undefined;
    var day = (Array.isArray(hours) ? hours : []).filter(function (h) {
      if (!h || typeof h.time !== 'string' || h.time.slice(0, 10) !== date) return false;
      var hour = Number(h.time.slice(11, 13));
      return hour >= from && hour <= to && num(h.tempC) !== undefined;
    });
    if (day.length === 0) return undefined;

    var minC = Infinity, maxC = -Infinity, feelsMinC = Infinity, feelsMaxC = -Infinity, uvMax = 0;
    var wet = [], frost = [], fog = 0, thunder = false, snowWet = 0, cloud = 0, dry = 0, mm = 0, prob = 0;
    day.forEach(function (h) {
      var hour = Number(h.time.slice(11, 13));
      var feels = num(h.feelsC) !== undefined ? h.feelsC : h.tempC;
      var code = num(h.code) !== undefined ? h.code : 0;
      var p = Math.max(0, num(h.precipMm) || 0);
      minC = Math.min(minC, h.tempC);
      maxC = Math.max(maxC, h.tempC);
      feelsMinC = Math.min(feelsMinC, feels);
      feelsMaxC = Math.max(feelsMaxC, feels);
      uvMax = Math.max(uvMax, num(h.uvIndex) || 0);
      if (h.tempC <= FROST_C) frost.push(hour);
      if (isThunder(code)) thunder = true;
      if (p >= WET_MM) {
        wet.push(hour);
        mm += p;
        prob = Math.max(prob, num(h.precipProb) || 0);
        if (isSnow(code)) snowWet++;
      } else {
        dry++;
        if (isFog(code)) fog++;
        cloud += cloudScore(code);
      }
    });

    var snow = wet.length > 0 && snowWet * 2 >= wet.length;
    var sky;
    if (thunder) sky = 'onweer';
    else if (wet.length > WET_SHARE_SKY * day.length || dry === 0) sky = snow ? 'sneeuw' : 'regen';
    else if (fog * 2 >= dry) sky = 'mist';
    else {
      var avg = cloud / dry;
      sky = avg < 0.6 ? 'zon' : avg < 1.4 ? 'halfbewolkt' : 'bewolkt';
    }

    var first = day[0].time.slice(11, 13);
    var last = day[day.length - 1].time.slice(11, 13);
    // From the first hour to after the last, with the separate runs when there is a gap.
    var span = function (list) {
      if (list.length === 0) return undefined;
      return { from: list[0], to: list[list.length - 1] + 1, parts: partsOf(list) };
    };
    var wetSpan = span(wet);
    return {
      date: date,
      fromHour: Number(first),
      toHour: Number(last),
      minC: Math.round(minC),
      maxC: Math.round(maxC),
      feelsMinC: Math.round(feelsMinC),
      feelsMaxC: Math.round(feelsMaxC),
      sky: sky,
      // Precipitation: the wet hours in whole mm (at least 1 if any falls).
      rain: wetSpan && { from: wetSpan.from, to: wetSpan.to, parts: wetSpan.parts, mm: Math.max(1, Math.round(mm)), snow: snow, prob: prob || undefined },
      frost: span(frost),
      uvMax: Math.round(uvMax),
    };
  }

  // A temperature as text, below zero with a true minus sign (U+2212): it does not wrap off the number and is as
  // wide as a digit.
  function degrees(n) {
    return n < 0 ? '\u2212' + Math.abs(n) : String(n);
  }

  function tempText(s, words) {
    return s.minC === s.maxC ? degrees(s.maxC) + '°' : (words || WORDS).temperatures(degrees(s.minC), degrees(s.maxC));
  }

  function rainText(s) {
    if (!s.rain) return undefined;
    return (s.rain.snow ? 'Sneeuw ' : 'Regen ') + spanText(s.rain, s.fromHour, s.toHour) + ', ' + s.rain.mm + ' mm';
  }

  function frostText(s) {
    if (!s.frost) return undefined;
    return 'Vorst ' + spanText(s.frost, s.fromHour, s.toHour);
  }

  var WEEKDAY_SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

  // When the weather was fetched, in device time: "06:40", or "ma 21:10" if not that day.
  function clock(iso, date) {
    var d = new Date(iso);
    if (!isFinite(d.getTime())) return undefined;
    var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return localDate(d) === date ? time : WEEKDAY_SHORT[d.getDay()] + ' ' + time;
  }

  // The morning notice's weather sentence: short, dry fact first, with the time.
  // "Half bewolkt, 6 tot 11°. Regen 14 tot 17 uur, 3 mm. Vorst tot 9 uur. Weer van 06:40."
  function noticeText(s, fetchedAt) {
    var r = rainText(s);
    // If the sky itself is rain or snow, the precipitation sentence already says so.
    var wetSky = r && (s.sky === 'regen' || s.sky === 'sneeuw');
    var parts = [wetSky ? tempText(s) + '.' : WORDS.sky[s.sky] + ', ' + tempText(s) + '.'];
    if (r) parts.push(r + '.');
    var f = frostText(s);
    if (f) parts.push(f + '.');
    var c = clock(fetchedAt, s.date);
    if (c) parts.push('Weer van ' + c + '.');
    return parts.join(' ');
  }

  // One line of clothing for the day (not for a training).
  function dayClothing(s, words) {
    var W = (words || WORDS).clothes;
    var C = CLOTHING;
    var hi = s.feelsMaxC, lo = s.feelsMinC, base;
    if (hi < C.winterBelow) base = W.winter;
    else if (hi < C.thickBelow) base = lo < C.hatBelow ? W.thickCold : W.thick;
    else if (hi < C.jacketBelow) base = W.jacket;
    else if (hi < C.sweaterBelow) base = lo < C.coolMorningBelow ? W.sweaterCold : W.sweater;
    else if (hi < C.shirtBelow) base = lo < C.coolHoursBelow ? W.shirtCool : W.shirt;
    else base = W.light;
    var extra = [];
    if (s.rain && s.rain.snow) extra.push(W.grip);
    else if (s.rain) extra.push(W.rain);
    else if (s.frost) extra.push(W.ice);
    if (s.uvMax >= SUN_UV && hi >= SUN_MIN_FEELS_C) extra.push(W.sunscreen);
    return [base].concat(extra).join(' ');
  }

  // Fetching: the address and translation of the answer. Only what one day needs, with the place rounded to two
  // decimals (about a kilometre), as integrations/openMeteo.ts does.

  var FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function dayForecastUrl(place) {
    return FORECAST_URL +
      '?latitude=' + round2(place.lat) +
      '&longitude=' + round2(place.lon) +
      '&hourly=temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,uv_index' +
      '&timezone=auto&forecast_days=1';
  }

  // Open-Meteo's answer to hours as in models/weather.ts. An hour without temperature is dropped; an unreadable
  // answer gives an empty list.
  function hoursFromOpenMeteo(raw) {
    var h = raw && raw.hourly;
    if (!h || !Array.isArray(h.time)) return [];
    var col = function (key) {
      return Array.isArray(h[key]) ? h[key] : [];
    };
    var temp = col('temperature_2m'), feels = col('apparent_temperature'), precip = col('precipitation');
    var prob = col('precipitation_probability'), code = col('weather_code'), uv = col('uv_index');
    var out = [];
    h.time.forEach(function (time, i) {
      var t = num(temp[i]);
      if (typeof time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time) || t === undefined) return;
      out.push({
        time: time,
        tempC: t,
        feelsC: num(feels[i]) !== undefined ? feels[i] : t,
        precipMm: Math.max(0, num(precip[i]) || 0),
        precipProb: num(prob[i]),
        code: num(code[i]) || 0,
        uvIndex: num(uv[i]),
      });
    });
    return out;
  }

  root.ascendDayWeather = {
    RULES: { DAY_FROM_HOUR: DAY_FROM_HOUR, DAY_TO_HOUR: DAY_TO_HOUR, WET_MM: WET_MM, WET_SHARE_SKY: WET_SHARE_SKY, FROST_C: FROST_C, CLOTHING: CLOTHING, NOTICE_MAX_AGE_HOURS: NOTICE_MAX_AGE_HOURS, WEATHER_PARTS: WEATHER_PARTS },
    usesWeather: usesWeather,
    localDate: localDate,
    summarizeDay: summarizeDay,
    WORDS: WORDS,
    skyWord: function (sky, words) { return (words || WORDS).sky[sky]; },
    spanText: function (span, s, words) { return spanText(span, s.fromHour, s.toHour, words); },
    tempText: tempText,
    rainText: rainText,
    frostText: frostText,
    noticeText: noticeText,
    dayClothing: dayClothing,
    dayForecastUrl: dayForecastUrl,
    hoursFromOpenMeteo: hoursFromOpenMeteo,
  };
})(typeof self !== 'undefined' ? self : globalThis);
