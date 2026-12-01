// ASCEND: het weer van de dag, één script voor drie plekken.
//
// 1. De app: src/engine/dayWeather.ts laadt dit bestand en geeft het types; de strook
//    Weer van de dag bovenaan Vandaag (components/vandaag/DayWeatherStrip.tsx) gebruikt het.
// 2. De service worker: vite.config.ts haalt het binnen met importScripts, vóór
//    public/morning-notice-sw.js, dat er de korte weerzin van de ochtendmelding mee maakt.
// 3. Later de Android-app: een achtergrondtaak kan hetzelfde bestand draaien
//    (docs/onderzoek/dagweer-native.md).
//
// Daarom gewoon JavaScript zonder import of export, zonder DOM en zonder bibliotheek: het
// zet één object neer, `ascendDayWeather`, op wat er globaal is (self in de service worker,
// globalThis in de app). Puur: alleen rekenen, geen netwerk, geen opslag. Het ophalen
// doet de aanroeper, met de adresregel en de vertaling hieronder.
//
// Docs: docs/beslissingen/2026-12-01-dagweer.md. Tests: src/engine/dayWeather.test.ts.

(function (root) {
  'use strict';

  // Wat telt als "de dag": van 7 tot en met 22 uur. Is het al later dan 7, dan de rest van de dag.
  var DAY_FROM_HOUR = 7;
  var DAY_TO_HOUR = 22;
  // Een uur met minstens zoveel neerslag is een nat uur.
  var WET_MM = 0.2;
  // Is meer dan dit deel van de uren nat, dan is de lucht van de dag regen (of sneeuw).
  var WET_SHARE_SKY = 0.5;
  // Vorst: een uur op of onder nul.
  var FROST_C = 0;
  // Zonnebrand in de kledingregel vanaf deze UV-index, als het niet koud is.
  var SUN_UV = 5;
  var SUN_MIN_FEELS_C = 15;
  // Bewaard weer (de voorspelling die de app ophaalde) mag een ochtendmelding nog vullen tot het
  // zo oud is. Dezelfde grens voor de service worker en voor Android (engine/dayWeather.ts).
  var NOTICE_MAX_AGE_HOURS = 36;
  // De onderdelen van Vandaag die het weer gebruiken (models/settings, overviews), alle vier
  // standaard aan. Staan ze alle vier uit, dan gaat er niets naar de weerdienst, ook niet vanuit
  // de service worker. Hetzelfde als needsWeather in engine/overviewSettings.ts (test legt dat vast).
  var WEATHER_PARTS = ['weatherLine', 'dayWeather', 'weatherSwap', 'clothingAdvice'];

  // Kleding voor de dag (geen training): de hoogste gevoelstemperatuur bepaalt de basis,
  // de laagste of er iets bij moet. Gangbare praktijk, geen tabel uit onderzoek; de
  // training heeft zijn eigen advies (engine/clothing.ts).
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
  // 0 helder, 1 half bewolkt, 2 bewolkt.
  function cloudScore(code) {
    if (code <= 1) return 0;
    if (code === 2) return 1;
    return 2;
  }

  // Staat er iets aan dat het weer gebruikt? Een onderdeel staat aan tenzij het uit is gezet.
  function usesWeather(overviews) {
    var o = overviews && typeof overviews === 'object' ? overviews : {};
    return WEATHER_PARTS.some(function (key) {
      return typeof o[key] === 'boolean' ? o[key] : true;
    });
  }

  // Uren (oplopend) naar aaneengesloten stukken: [7, 8, 21] wordt [{7, 9}, {21, 22}].
  function partsOf(list) {
    var parts = [];
    list.forEach(function (hour) {
      var last = parts[parts.length - 1];
      if (last && last.to === hour) last.to = hour + 1;
      else parts.push({ from: hour, to: hour + 1 });
    });
    return parts;
  }

  // Eén stuk zonder "uur" erachter: "tot 9", "vanaf 20", "21" (één uur), "14 tot 17".
  function partText(p, from, to, single) {
    if (p.from <= from) return 'tot ' + p.to;
    if (p.to >= to + 1) return 'vanaf ' + p.from;
    if (single && p.to - p.from === 1) return String(p.from);
    return p.from + ' tot ' + p.to;
  }

  // Uren als tekst. Eén stuk: "tot 9 uur", "vanaf 20 uur", "de hele dag", "14 tot 17 uur".
  // Twee stukken met een droog (of vorstvrij) gat: "7 tot 9, 21 uur". Meer stukken: van het
  // eerste tot het laatste uur, met "wisselend", want zo vaak aan en uit leest niemand.
  function spanText(span, from, to) {
    var parts = Array.isArray(span.parts) && span.parts.length > 0 ? span.parts : [span];
    if (parts.length === 1) {
      var p = parts[0];
      if (p.from <= from && p.to >= to + 1) return 'de hele dag';
      return partText(p, from, to, false) + ' uur';
    }
    if (parts.length === 2) return partText(parts[0], from, to, true) + ', ' + partText(parts[1], from, to, true) + ' uur';
    return parts[0].from + ' tot ' + parts[parts.length - 1].to + ' uur, wisselend';
  }

  // Het weer van één dag uit de uren van een voorspelling (de vorm van models/weather.ts:
  // time 'YYYY-MM-DDTHH:00', tempC, feelsC, precipMm, precipProb, code, uvIndex).
  // `now` op dezelfde dag: alleen de rest van de dag. Niets als er geen uren zijn.
  function summarizeDay(hours, date, now) {
    var from = DAY_FROM_HOUR;
    if (now && localDate(now) === date) from = Math.max(from, now.getHours());
    var to = DAY_TO_HOUR;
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
    // Van het eerste tot na het laatste uur, met de losse stukken als er een gat in zit.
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
      // Neerslag: de natte uren (zie span), in hele mm (minstens 1 als er iets valt).
      rain: wetSpan && { from: wetSpan.from, to: wetSpan.to, parts: wetSpan.parts, mm: Math.max(1, Math.round(mm)), snow: snow, prob: prob || undefined },
      frost: span(frost),
      uvMax: Math.round(uvMax),
    };
  }

  var SKY_WORD = {
    zon: 'Zonnig',
    halfbewolkt: 'Half bewolkt',
    bewolkt: 'Bewolkt',
    mist: 'Mistig',
    regen: 'Regen',
    sneeuw: 'Sneeuw',
    onweer: 'Onweer',
  };

  // Een graad als tekst, onder nul met een echt min-teken (U+2212): dat breekt niet af van het
  // getal en staat in het lettertype even breed als een cijfer, zonder spleet.
  function degrees(n) {
    return n < 0 ? '\u2212' + Math.abs(n) : String(n);
  }

  function tempText(s) {
    return s.minC === s.maxC ? degrees(s.maxC) + '°' : degrees(s.minC) + ' tot ' + degrees(s.maxC) + '°';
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

  // Het tijdstip waarop het weer is opgehaald, in de tijd van het toestel: "06:40", of
  // "ma 21:10" als dat niet op de dag zelf was.
  function clock(iso, date) {
    var d = new Date(iso);
    if (!isFinite(d.getTime())) return undefined;
    var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return localDate(d) === date ? time : WEEKDAY_SHORT[d.getDay()] + ' ' + time;
  }

  // De weerzin van de ochtendmelding: kort, het droge feit eerst, met het tijdstip.
  // "Half bewolkt, 6 tot 11°. Regen 14 tot 17 uur, 3 mm. Vorst tot 9 uur. Weer van 06:40."
  function noticeText(s, fetchedAt) {
    var r = rainText(s);
    // Is de lucht zelf regen of sneeuw, dan zegt de neerslagzin dat al: geen woord twee keer.
    var wetSky = r && (s.sky === 'regen' || s.sky === 'sneeuw');
    var parts = [wetSky ? tempText(s) + '.' : SKY_WORD[s.sky] + ', ' + tempText(s) + '.'];
    if (r) parts.push(r + '.');
    var f = frostText(s);
    if (f) parts.push(f + '.');
    var c = clock(fetchedAt, s.date);
    if (c) parts.push('Weer van ' + c + '.');
    return parts.join(' ');
  }

  // Eén regel kleding voor de dag (niet voor een training).
  function dayClothing(s) {
    var C = CLOTHING;
    var hi = s.feelsMaxC, lo = s.feelsMinC, base;
    if (hi < C.winterBelow) base = 'Winterjas, muts en handschoenen.';
    else if (hi < C.thickBelow) base = lo < C.hatBelow ? 'Dikke jas, muts en handschoenen.' : 'Dikke jas.';
    else if (hi < C.jacketBelow) base = 'Jas of dikke trui.';
    else if (hi < C.sweaterBelow) base = lo < C.coolMorningBelow ? 'Trui of licht jack, op de koude uren een jas.' : 'Trui of licht jack.';
    else if (hi < C.shirtBelow) base = lo < C.coolHoursBelow ? 'T-shirt, met een trui voor de koele uren.' : 'T-shirt.';
    else base = 'Luchtig, en drink genoeg.';
    var extra = [];
    if (s.rain && s.rain.snow) extra.push('Schoenen met grip.');
    else if (s.rain) extra.push('Regenjas mee.');
    else if (s.frost) extra.push('Let op gladheid.');
    if (s.uvMax >= SUN_UV && hi >= SUN_MIN_FEELS_C) extra.push('Zonnebrand.');
    return [base].concat(extra).join(' ');
  }

  // ---- ophalen: het adres en de vertaling van het antwoord --------------------------
  // Alleen wat de dag nodig heeft, voor één dag, met de plek afgerond op twee decimalen
  // (ongeveer een kilometer), net als integrations/openMeteo.ts.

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

  // Het antwoord van Open-Meteo naar uren in de vorm van models/weather.ts. Een uur zonder
  // temperatuur valt weg; een onleesbaar antwoord geeft een lege lijst.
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
    skyWord: function (sky) { return SKY_WORD[sky]; },
    spanText: function (span, s) { return spanText(span, s.fromHour, s.toHour); },
    tempText: tempText,
    rainText: rainText,
    frostText: frostText,
    noticeText: noticeText,
    dayClothing: dayClothing,
    dayForecastUrl: dayForecastUrl,
    hoursFromOpenMeteo: hoursFromOpenMeteo,
  };
})(typeof self !== 'undefined' ? self : globalThis);
