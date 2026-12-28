// Checks across screens, read from the text map. To add one, add an object with `name` and `check(k, screens)`
// to INVARIANTS: `k(screen)` gives a screen's text, the function returns the violations.
// node scripts/app-map/invariants.mjs [folder]    (default docs/app-map)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const read = (folder, screen) => { const p = join(folder, screen + '.md'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const all = (t, re) => [...t.matchAll(re)];

// ASCEND as subject of a sentence (2026-11-14-ascend-not-as-subject.md): screen text puts the dry fact first.
// This count may only go down; above the ceiling the comparison fails, below it lower the ceiling.
// Recognised per line of the map (labels and aria too): "ASCEND <verb>", "<verb> ASCEND" (inversion) and
// "<conjunction> ASCEND". A verb is one from WERKWOORDEN or a word ending in -t, or -te/-de, that is not a known
// other word.
// Never counted: the brand, the backup folder "ASCEND", compounds ("ASCEND-blok"), "door/van ASCEND", phone
// permissions, and "het" for the app, which cannot be told apart without parsing. Every screen in the folder counts.
export const ASCEND_SUBJECT_CEILING = 0;
const VERBS = new Set(['kan', 'kon', 'mag', 'mocht', 'zal', 'zou', 'wil', 'wilde', 'moet', 'is', 'was', 'heeft', 'had', 'vond', 'deed', 'ging', 'zag', 'wist', 'nam', 'gaf', 'bleef', 'zet', 'weet', 'ziet', 'doet', 'gaat', 'staat', 'laat', 'houdt', 'vraagt', 'plant', 'kiest', 'leert', 'legt', 'zoekt', 'rekent', 'schat', 'bouwt', 'stelt']);
const NOT_VERBS = new Set(['niet', 'dat', 'met', 'tot', 'het', 'wat', 'uit', 'ooit', 'net', 'want', 'licht', 'recht', 'echt', 'meest', 'best', 'eerst', 'laatst', 'vast', 'toest', 'altijd', 'pas']);
const CONJUNCTIONS = new Set(['die', 'dat', 'wat', 'als', 'zodat', 'omdat', 'waarmee', 'waarin', 'waarop', 'waar', 'terwijl', 'tenzij', 'of', 'voordat', 'nadat', 'zodra']);
// Past tense on -te or -de, except adjectives ending so.
const NOT_PAST_TENSE = new Set(['beste', 'eerste', 'laatste', 'grootste', 'volgende', 'vaste', 'goede', 'oude', 'grote', 'late', 'juiste', 'zelfde', 'rustige', 'gewenste', 'hele', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende', 'achtste', 'echte', 'lichte', 'zware', 'harde', 'snelste', 'langste', 'nieuwe', 'andere', 'gemiddelde', 'geplande', 'gedane']);
const isPastTense = (w) => /^[a-zë]{2,}(te|de)$/.test(w) && !NOT_PAST_TENSE.has(w);
const isVerb = (w) => !!w && (VERBS.has(w) || (/^[a-zë]{2,}t$/.test(w) && !NOT_VERBS.has(w)) || isPastTense(w));
export function ascendAsSubject(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (/toestemming/i.test(line)) continue;
    for (const m of line.matchAll(/(?:^|[^\w-])(\p{L}+)?\s*\bASCEND\b(?![-/])(?:\s+(\p{L}+))?/gu)) {
      const before = (m[1] ?? '').toLowerCase(), after = (m[2] ?? '').toLowerCase();
      if (/\[link: ASCEND\]|ASCEND, naar Vandaag/.test(line) && !after) continue;
      if (['door', 'van', 'bij', 'map', 'naar'].includes(before) && !isVerb(after)) continue;
      if (/(Documents|Documenten|Interne opslag)\s*[>/]\s*ASCEND/.test(line)) continue;
      if (isVerb(after) || isVerb(before) || CONJUNCTIONS.has(before)) out.push(line.trim());
    }
  }
  return out;
}

// Fixed sentences for the count itself: [sentence, expected]. check() runs them first, so a change to the
// recognition cannot silently miss or overcount. node scripts/app-map/invariants.mjs --self-test
export const SELF_TEST = [
  ['Tot het eind plant ASCEND niets.', 1],
  ['ASCEND mag je locatie niet gebruiken.', 1],
  ['Daarom zette ASCEND hem op overgeslagen.', 1],
  ['Die maakte ASCEND zelf.', 1],
  ['ASCEND vond geen betere verdeling.', 1],
  ['ASCEND maakte een kopie.', 1],
  ['Kies een bestand dat ASCEND zelf heeft gemaakt.', 1],
  ['Van de ruimte die ASCEND mag gebruiken', 1],
  ['[link: ASCEND] (aria: ASCEND, naar Vandaag)', 0],
  ['Welkom bij ASCEND', 0],
  ['Aangepast door ASCEND', 0],
  ['de map ASCEND in Documents is niet te bereiken', 0],
  ['Interne opslag > Documents > ASCEND', 0],
  ['week 4 van dit ASCEND-blok', 0],
  ['ASCEND: duur, afstand en hoe zwaar het voelde.', 0],
  ['Je gegevens in ASCEND zijn niet geraakt.', 0],
  ['Gebruikte je ASCEND al eerder?', 0],
  ['Geef ASCEND toestemming voor je locatie.', 0],
];
export function selfTest() {
  return SELF_TEST.flatMap(([sentence, n]) => { const g = ascendAsSubject(sentence).length; return g === n ? [] : [`"${sentence}": ${g} counted, ${n} expected`]; });
}

// The visible words of a screen on the text map (see the invariant on words on Ascend).
export function wordsOnScreen(t) {
  return t.split('\n').slice(1)
    .filter((r) => !/^Address: /.test(r) && !/^--- /.test(r) && !/^\[label: /.test(r) && !/^\[button: Verplaats /.test(r) && !/^\[link: Meer: /.test(r))
    .map((r) => r.replace(/\s*\(aria: [^)]*\)/g, '').replace(/^\[(button|link|field|choice)[^:]*: /, '').replace(/\]$/, ''))
    .join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export const INVARIANTS = [
  {
    // With a late start, tasks whose time has passed sit together under "Nu regelen", never under a past month. The
    // map's clock is in each screen's heading.
    name: 'Reisplanner: no month already past as a heading, past tasks under Nu regelen',
    check: (k, _screens, allScreens) => {
      const out = [];
      // The app's month headings are Dutch, the clock in the header of the map is English.
      const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
      const CLOCK_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      for (const s of allScreens.filter((x) => x === 'journey' || x.startsWith('journey-'))) {
        const t = k(s);
        const clock = t.match(/Clock: (\d+) (\w+) (\d{4})/);
        if (!clock) continue;
        const now = Number(clock[3]) * 12 + CLOCK_MONTHS.indexOf(clock[2]);
        for (const m of all(t, new RegExp(`^(${MONTHS.join('|')}) (\\d{4})$`, 'gm'))) {
          if (Number(m[2]) * 12 + MONTHS.indexOf(m[1]) < now) out.push(`${s}: the heading "${m[0]}" lies before the clock`);
        }
        if (/was aan de beurt tot/.test(t) && !/^Nu regelen$/m.test(t)) out.push(`${s}: a past task without the heading Nu regelen`);
        if (/nog open\]/.test(t)) out.push(`${s}: a task says nog open instead of when it was due`);
      }
      return out;
    },
  },
  {
    // "Aangepast door ASCEND": the number on the row equals the day rows with "aangepast" and the lines in its sheet.
    // No row means zero.
    name: 'Aangepast door ASCEND: number on the row, lines in the sheet and day rows with the word are equal',
    check: (k, screens) => {
      const out = [];
      const shownCount = (t) => { const m = t.match(/^\[button: Aangepast door ASCEND(\d+) trainingen?\b.*\]$/m); return m ? Number(m[1]) : 0; };
      for (const s of screens.filter((x) => /^week(-|$)/.test(x) && !/sheet$/.test(x) && x !== 'week-review' && !x.startsWith('week-review-'))) {
        const t = k(s);
        const n = shownCount(t);
        const rows = all(t, /^\[button: (?!Verplaats of ruil ).*· aangepast.*\]$/gm).length;
        if (n !== rows) out.push(`${s}: the row says ${n}, ${rows} day rows with "aangepast"`);
      }
      const sheet = k('week-adjusted-sheet');
      if (sheet) {
        const lines = all(sheet, /^\[button: .*(?:van \w+ \d+ naar \w+ \d+|(?:erbij|weer|lichter|andere invulling|andere lengte|vervalt) op \w+ \d+)\]$/gm).length;
        const n = shownCount(k('week-adjusted'));
        if (lines !== n) out.push(`week-adjusted says ${n}, the sheet has ${lines} lines`);
        if (n === 0) out.push('week-adjusted does not show the row Aangepast door ASCEND');
      }
      return out;
    },
  },
  {
    name: 'No NaN, undefined or null on screen',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^.*\b(NaN|undefined|null)\b.*$/gm).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // map.mjs measures page width per screen and writes "[too wide: ...]" only when it overflows.
    name: 'No screen wider than the window',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^\[too wide: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // map.mjs counts eyebrows in view at 360 by 640 and writes "[headings above the fold: ...]" only above three.
    name: 'At most three headings above the fold',
    check: (k, _screens, allScreens) => allScreens.flatMap((s) => all(k(s), /^\[headings above the fold: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    name: 'No "0 min" at a done training',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^.*\bgedaan\b.*\b0 min\b.*$|^.*\b0 min\b.*\bgedaan\b.*$/gim).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // "x van y gedaan" of this week must match on Week and the week review. Stand no longer counts this week.
    name: 'Trainings done this week: Vandaag, Week and Weekterugblik equal',
    check: (k) => {
      const doneCount = (t) => {
        const m = t.match(/\b(\d+)\s*(?:van|\/)\s*(\d+)\s+(?:trainingen\s+)?gedaan/i) ?? t.match(/\b(\d+)\/(\d+)\s*\n\s*gedaan/i);
        return m ? `${m[1]} van ${m[2]}` : null;
      };
      const sources = { today: doneCount(k('today')), week: doneCount(k('week')), 'week-review': doneCount(k('week-review')) };
      const values = Object.values(sources).filter(Boolean);
      return new Set(values).size > 1 ? [`count differs: ${JSON.stringify(sources)}`] : [];
    },
  },
  {
    // "Ritme" on Stand counts like the coach on Ascend (engine/route/onCourse.ts#recentAdherence): same weeks, same
    // "x van y". Checked only when both show the count.
    name: 'Ritme on Stand counts the same as the coach on Ascend',
    check: (k) => {
      const out = [];
      for (const [standing, ascend] of [['standing-rhythm', 'ascend'], ['standing-rhythm-no-goal', 'ascend-no-goal']]) {
        const r = k(standing).match(/Laatste (\d+) weken?: (\d+) van (\d+) gedaan/);
        const c = k(ascend).match(/Laatste (\d+) weken?: (\d+) van (\d+) trainingen/);
        if (r && c && r.slice(1).join(' ') !== c.slice(1).join(' ')) out.push(`${standing} says "${r[0]}", ${ascend} says "${c[0]}"`);
      }
      return out;
    },
  },
  {
    // The one progress number "Klaar voor je doel" is on Ascend only.
    name: 'Klaar voor je doel only on Ascend, not on Stand',
    check: (k) => ['standing', 'standing-no-goal', 'standing-numbers', 'standing-numbers-no-goal', 'standing-trek', 'standing-beginner', 'standing-legs', 'standing-load', 'standing-rhythm', 'standing-running', 'standing-influence', 'standing-rhythm-no-goal', 'standing-holiday', 'standing-sick', 'standing-watch', 'standing-sleep'].flatMap((s) => all(k(s), /^.*Klaar voor (?:je doel|de GR5).*$/gm).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // Every screen behind "Je stand" (StandingScreenId) is in the map; the list in map.mjs is kept by hand.
    name: 'Every screen behind Je stand is in the map',
    check: (k, _screens, allScreens) => {
      const source = readFileSync(join(ROOT, 'src', 'pages', 'StandingDetail.tsx'), 'utf8');
      const block = source.match(/const TITLES: Record<StandingScreenId, string> = \{([\s\S]*?)\n\};/);
      if (!block) return ['StandingDetail.tsx: the list TITLES cannot be read, adjust this invariant'];
      const ids = [...block[1].matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
      return ids.filter((id) => !allScreens.some((s) => new RegExp(`^Address: \`#/stand/${id}\``, 'm').test(k(s)))).map((id) => `/stand/${id} is not in the map`);
    },
  },
  {
    // The Logbook is what you did: no denominator from the plan and no "Gemist".
    name: 'Logboek without denominator and without Gemist',
    check: (k) => all(k('logbook'), /^.*(?:\b\d+ van \d+\b|\bGemist\b).*$/gm).map((m) => `logbook: "${m[0].trim()}"`),
  },
  {
    // The Logbook heading never says "niets" or "geen trainingen" when the list below holds a log
    // (engine/history/logbookMonth.ts#emptyMonthTitle). A log in the list is a button with day, month and name.
    name: 'The Logboek heading never says nothing when the list below has a log',
    check: (k, screens) => screens.filter((s) => /^logbook(-|$)/.test(s)).flatMap((s) => {
      const t = k(s);
      const heading = (t.split(/^--- card 1 ---$/m)[1] ?? '').split(/^--- card \d+ ---$/m)[0];
      const logs = all(t, /^\[button: \d{1,2}(?:jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)\S.*\]$/gm).length;
      if (logs === 0) return [];
      return all(heading, /^.*(?:\bniets\b|\bgeen trainingen\b).*$/gim).map((m) => `${s}: the heading says "${m[0].trim()}" with ${logs} ${logs === 1 ? 'log' : 'logs'} in the list`);
    }),
  },
  {
    name: 'Week number and phase equal on Vandaag, Week and Stand',
    check: (k) => {
      const out = [];
      const numbers = {}, phases = {};
      for (const s of ['today', 'week', 'standing']) {
        const t = k(s);
        const m = t.match(/\bweek\s+(\d+)\b(?!\s*(?:van|\/))/i);
        if (m) numbers[s] = m[1];
        const f = t.match(/\b(opbouw|basis|piek|taper|herstel|onderhoud|afbouw|testweek)\w*\b/i);
        if (f) phases[s] = f[1].toLowerCase();
      }
      if (new Set(Object.values(numbers)).size > 1) out.push(`week number differs: ${JSON.stringify(numbers)}`);
      if (new Set(Object.values(phases)).size > 1) out.push(`phase differs: ${JSON.stringify(phases)}`);
      return out;
    },
  },
  {
    // Show rather than explain: the words on Ascend under the goal stay below the limit per state. Counts visible text,
    // without file heading, card borders, meter labels, aria text and names of icon-only buttons.
    name: 'Words on Ascend under the goal (race goal 70, without goal 50, Algemeen sterk 110)',
    check: (k) => {
      const limits = { ascend: 70, 'ascend-no-goal': 50, 'ascend-general': 110 };
      const out = [];
      for (const [s, max] of Object.entries(limits)) {
        const t = k(s);
        if (!t) { out.push(`${s} is missing from the map`); continue; }
        const n = wordsOnScreen(t);
        if (n > max) out.push(`${s} has ${n} words, the target is ${max}`);
      }
      return out;
    },
  },
  {
    // The predicted time on Vandaag and Ascend may differ by at most a minute.
    name: 'Predicted time equal on Vandaag and Ascend (within a minute)',
    check: (k) => {
      const toMinutes = (t) => { const d = t.split(':').map(Number); return d.length === 3 ? d[0] * 60 + d[1] + d[2] / 60 : d[0] + d[1] / 60; };
      const today = k('today').match(/in ongeveer (\d+) minuten/);
      // The hero card shows the expected time once, as value of the row "Snelheid": "57:20, doel 47:00".
      const ascend = k('ascend').match(/^(\d+(?::\d{2}){1,2}), doel \d/m);
      if (!today) return [];
      // A race goal with a "Snelheid" row without a readable time is an error in map or text, not a silent pass.
      if (!ascend) return /^Snelheid/m.test(k('ascend') ?? '') && /doel \d/.test(k('ascend') ?? '') ? ['Ascend has the row Snelheid but the expected time ("57:20, doel 47:00") cannot be read'] : [];
      const v = Number(today[1]), a = toMinutes(ascend[1]);
      return Math.abs(v - a) > 1 ? [`Vandaag says "ongeveer ${v} minuten", Ascend says "${ascend[1]}" at Snelheid (${Math.abs(v - a).toFixed(1)} min difference)`] : [];
    },
  },
  {
    // Run in detail: heading, pace and (for a test) "Hele run: ..." are about the same distance and time.
    name: 'Run in detail: heading, pace and total time agree',
    check: (k) => {
      const t = k('run-in-detail');
      if (!t) return [];
      const sec = (x) => x.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
      const heading = t.match(/^\d{1,2} \w+ · (\d+(?::\d{2}){1,2})(?: · \w+)?$/im);
      const total = t.match(/^([\d,.]+) ?km\n+totaal$/im);
      if (!heading || !total) return ['the heading with the total time or the total distance is missing'];
      const km = Number(total[1].replace(',', '.'));
      const out = [];
      const pace = t.match(/^(\d+:\d{2}) ?\/km\n+tempo$/im);
      if (!pace) out.push('the pace at the top is missing');
      else if (km > 0) {
        const expected = sec(heading[1]) / km;
        // Pace counts without standing still; the distance is rounded to two digits.
        if (Math.abs(sec(pace[1]) - expected) > Math.max(3, expected * 0.015)) out.push(`pace ${pace[1]} per km does not fit ${total[1]} km in ${heading[1]} (${Math.round(expected)} s per km)`);
      }
      const whole = t.match(/Hele run: ([\d,.]+) km in (\d+(?::\d{2}){1,2})/);
      if (whole && (sec(whole[2]) !== sec(heading[1]) || Math.abs(Number(whole[1].replace(',', '.')) - km) > 0.011)) out.push(`the top says ${total[1]} km in ${heading[1]}, "Hele run" says ${whole[1]} km in ${whole[2]}`);
      return out;
    },
  },
  {
    // Sentences about a test run belong to a test training; on another training's screen they may not appear. The name
    // is the heading under "Sluiten".
    name: 'No sentence about a test run at a training that is not a test',
    check: (k) => {
      const out = [];
      for (const s of ['run-in-detail', 'training-sheet']) {
        const t = k(s);
        const heading = t.match(/^#{2,3} (.+)$/m);
        if (!heading || /\b(test|wedstrijd)/i.test(heading[1])) continue;
        for (const m of all(t, /^.*\b(testloop|telt (?:niet )?mee|beste 5 km|snelste 5 km)\b.*$/gim)) out.push(`${s} (${heading[1]}): "${m[0].trim()}"`);
      }
      return out;
    },
  },
  {
    // map.mjs counts filled mint buttons per screen (or open sheet) and writes a line only above one.
    name: 'At most one filled mint button per screen',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^\[filled mint buttons: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // map.mjs counts visible cards before the mission on Vandaag and writes a line only when too many. At most the
    // agreed number; illness cards are always allowed and counted.
    name: 'At most the agreed number of cards above the mission',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^\[above the mission: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // A notice on Vandaag is one row with an arrow to a sheet; "Begrepen", "Niet nu" and "Back-up maken" are in the
    // sheet. The map writes "[notice with button: ...]" when a notice card has a button without data-sheet-from.
    name: 'A notice on Vandaag has no button on the screen',
    check: (k, screens) => screens.flatMap((s) => all(k(s), /^\[notice with button: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // Every week in Week shows a rest day: the fixed one, a Herstel row, a holiday, or "Rustdag deze week" with the
    // reason when the fixed day is taken. An empty "Vrij" day with no rest anywhere counted a day silently.
    name: 'A Week with a taken rest day shows a free day as rest day',
    check: (k, screens) => screens.filter((s) => s === 'week' || s.startsWith('week-')).flatMap((s) => {
      const t = k(s);
      if (!t) return [];
      const out = [];
      const free = /^Vrij$/m.test(t);
      const rest = /^Rustdag( deze week)?$|^\[button: (Rustdag|Hersteldag)|^Vakantie$/m.test(t);
      if (free && !rest) out.push(`${s}: an empty day is called Vrij, but no day of the week is called Rustdag`);
      for (const m of all(t, /^Rustdag deze week\n(.*)$/gm)) if (!/je rustdag op \w+ is bezet/.test(m[1])) out.push(`${s}: "Rustdag deze week" without a reason ("${m[1].trim()}")`);
      return out;
    }),
  },
  {
    // The key session fits the goal: strength only with "Sterker worden" as goal or direction; for a race or trek never
    // leg or upper body strength, even if longest.
    name: 'The key session on Ascend is not strength training, except with Sterker worden',
    // Per card, not per screen: a "Sterker worden" card elsewhere does not excuse another goal's line.
    check: (k, screens) => screens.filter((s) => s.startsWith('ascend')).flatMap((s) =>
      k(s).split(/^--- card \d+ ---$/m).flatMap((card, i) => {
        if (/Sterker worden/.test(card)) return [];
        return all(card, /^(?:Volgende sleuteltraining · .*|\[button: Sleuteltraining.*\])$/gm)
          .filter((m) => /\b(Benen [AB]|Bovenlichaam [AB]|Eigen gewicht)\b/.test(m[0]))
          .map((m) => `${s}, card ${i}: "${m[0].trim()}"`);
      })),
  },
  {
    // While "Tempo bij zone 2" has no statement, no screen says you run faster or get fitter at the same heart rate.
    name: 'No faster or fitter while Tempo bij zone 2 says nothing yet',
    check: (k, screens) => {
      const out = [];
      for (const [standing, rest] of [['standing-numbers', screens.filter((s) => !s.includes('no-goal'))], ['standing-numbers-no-goal', screens.filter((s) => s.includes('no-goal'))]]) {
        const card = k(standing).split(/^--- card \d+ ---$/m).find((t) => /^Tempo bij zone 2$/m.test(t));
        if (!card || !/Nog geen loopjes|Eerste schatting: rond|Nog te veel verschil tussen je lopen/.test(card)) continue;
        for (const s of rest) {
          for (const m of all(k(s), /^.*(?:past bij fitter worden|Een goed teken: bij dezelfde hartslag|Je loopt bij dezelfde hartslag sneller|Efficiëntie: Beter).*$/gm)) {
            out.push(`${s}: "${m[0].trim()}", while Tempo bij zone 2 on ${standing} has no statement yet`);
          }
        }
      }
      return out;
    },
  },
  {
    // The Briefing is the one screen beforehand: zone, talk test, duration and watch appear once each. Stop rules do
    // not count.
    name: 'Briefing: zone, talk test, duration and watch once each',
    check: (k) => {
      const t = k('briefing');
      if (!t) return [];
      // Only what you see: without stop rules and aria labels.
      const visible = t.split(/^Stop of schakel terug als$/im)[0].split('\n').filter((r) => !r.startsWith('[label: ')).join('\n').replace(/ \(aria: [^)]*\)/g, '');
      const out = [];
      const count = (re) => all(visible, re).length;
      for (const [what, re] of [['zone', /Zone \d/g], ['talk test', /praten/gi], ['watch', /horloge/gi]]) {
        // A button is read as one word ("per kmZone 2praten kan"), so without the edge of a word.
        const n = count(re);
        if (n !== 1) out.push(`briefing: ${what} appears ${n} times`);
      }
      const duration = visible.match(/^(\d+)\nmin$/m);
      if (!duration) out.push('briefing: the duration is not found');
      else {
        const n = count(new RegExp(`\\b${duration[1]} ?min(uten)?\\b`, 'g')) + count(new RegExp(`^${duration[1]}$`, 'gm'));
        if (n > 1) out.push(`briefing: the duration (${duration[1]}) appears ${n} times`);
      }
      return out;
    },
  },
  {
    // The total at the top of the Briefing is the end of the timeline below.
    name: 'Briefing: the total is the end of the timeline',
    check: (k, screens) => screens.filter((s) => s.startsWith('briefing')).flatMap((s) => {
      const t = k(s);
      const total = t.match(/^(\d+)\nmin(?:uten)?$/m);
      // The timeline is one button in the map: "[button: Opwarmen...035 minZ1...]" (the axis from 0 to the end).
      const end = t.match(/^\[button: [^\]]*?\D0(\d+) min(?:Z\d|\])/m);
      if (total && !end && /aria: De stappen van deze training/.test(t)) return [`${s}: the timeline is found, but not its end`];
      if (!total || !end) return [];
      return total[1] === end[1] ? [] : [`${s}: ${total[1]} minuten totaal at the top, the timeline ends at ${end[1]} min`];
    }),
  },
  {
    // No sentence twice on one screen of the Briefing, compared without "Dit ".
    name: 'Briefing: no sentence twice',
    check: (k, screens) => screens.filter((s) => s.startsWith('briefing')).flatMap((s) => {
      const sentences = k(s).split('\n').filter((line) => !line.startsWith('['))
        .flatMap((line) => line.split(/(?<=\.)\s+/)).map((z) => z.trim().toLowerCase().replace(/^dit /, '')).filter((z) => z.length > 12);
      return [...new Set(sentences.filter((z, i) => sentences.indexOf(z) !== i))].map((z) => `${s}: "${z}" appears twice`);
    }),
  },
  {
    // The evening before: at 20:30 the card is below the mission and names tomorrow's training as "Morgen" on the
    // mission card does. On a screen at 08:00 it is absent.
    name: 'De avond ervoor: below the mission, names tomorrow\'s training, only in the evening',
    check: (k, screens) => {
      const out = [];
      const cards = (t) => t.split(/^--- card \d+ ---$/m).slice(1);
      const t = k('today-evening');
      if (!t) return ['today-evening is missing from the map'];
      const list = cards(t);
      const evening = list.findIndex((c) => /^De avond ervoor$/m.test(c));
      // The mission card is the one with eyebrow "Vandaag" and a heading (###).
      const mission = list.findIndex((c) => /^Vandaag$/m.test(c) && /^### /m.test(c));
      if (evening < 0) out.push('today-evening: the card De avond ervoor is not there');
      if (mission < 0) out.push('today-evening: the mission card is not there');
      if (evening >= 0 && mission >= 0) {
        if (evening <= mission) out.push(`today-evening: De avond ervoor (card ${evening + 1}) is not below the mission (card ${mission + 1})`);
        // Per training a row that opens its story: name, hour, "later" or "5 uur later", minutes.
        const rows = [...list[evening].matchAll(/^\[button: (.+?)(?:(?:\d{2}:\d{2}|later|\d+ uur later) · )*(\d+) min/gm)];
        const tomorrow = list[mission].match(/^(?:\[button: )?Morgen: (.+?), (?:samen )?(\d+)\smin\b/m);
        if (rows.length === 0) out.push('today-evening: De avond ervoor names no training of tomorrow');
        else if (!tomorrow) out.push('today-evening: the mission card names no training of tomorrow, so the evening card cannot be checked');
        else {
          const names = rows.map((r) => r[1]).join(', ').replace(/, ([^,]*)$/, ' en $1');
          const min = rows.reduce((sum, r) => sum + Number(r[2]), 0);
          if (names !== tomorrow[1] || min !== Number(tomorrow[2])) out.push(`today-evening: the card says "${names}, ${min} min", the mission card "${tomorrow[1]}, ${tomorrow[2]} min"`);
        }
      }
      for (const s of screens.filter((x) => x.startsWith('today') && x !== 'today-evening' && x !== 'today-run')) {
        if (/^De avond ervoor$/m.test(k(s))) out.push(`${s}: De avond ervoor is there at 08:00`);
      }
      return out;
    },
  },
  {
    // See ASCEND_SUBJECT_CEILING above. Runs over all screens in the folder, not only SCREENS.
    name: 'ASCEND as subject: not above the ceiling',
    check: (k, screens, allScreens = screens) => {
      const places = allScreens.flatMap((s) => ascendAsSubject(k(s)).map((r) => `${s}: "${r}"`));
      if (places.length > ASCEND_SUBJECT_CEILING) return [`${places.length} places, the ceiling is ${ASCEND_SUBJECT_CEILING}: ${places.join('; ')}`];
      if (places.length < ASCEND_SUBJECT_CEILING) console.log(`ASCEND as subject: ${places.length} places, below the ceiling of ${ASCEND_SUBJECT_CEILING}. Lower ASCEND_SUBJECT_CEILING in scripts/app-map/invariants.mjs.`);
      return [];
    },
  },
  {
    // "Vervallen" has one source (engine/history/sessionStatus.ts#isPausedDay): what Vandaag calls vervallen is never
    // called missed on the week screen of the same state.
    name: 'What is vervallen on Vandaag is nowhere called gemist in Week of the same state',
    check: (k, screens) => {
      const out = [];
      let tested = 0;
      const shortDay = { maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo', donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za', zondag: 'Zo' };
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const v of screens.filter((x) => x === 'today' || x.startsWith('today-'))) {
        const w = v === 'today' ? 'week' : `week-${v.slice('today-'.length)}`;
        if (!screens.includes(w)) continue;
        const line = k(v).match(/^(.+) (?:vervalt|vervallen): je meldde .*$/m);
        if (!line) continue;
        tested++;
        const week = k(w);
        const items = all(line[1], /(?:^|, | en )(.+?) van (maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag) (\d{1,2}) [a-z]+/g);
        if (items.length === 0) out.push(`${v}: the card Vervallen names no readable training`);
        for (const [, name, day, nr] of items) {
          const row = new RegExp(`^\\[button: ${esc(name)}${shortDay[day]} ${nr}·.*gemist.*\\]$`, 'im');
          if (row.test(week)) out.push(`${v} calls ${name} of ${day} ${nr} vervallen, ${w} calls it gemist`);
        }
      }
      // Never silently empty: without a today screen with a "Vervallen" line this checks nothing; the state sick-earlier
      // provides it.
      if (tested === 0) out.push('no today screen with a week screen has a line Vervallen: the invariant checks nothing (state sick-earlier is missing or the card is gone)');
      return out;
    },
  },
  {
    // A training left open is still running (isDraftOpen): the "niet afgerond" pill's training is "loopt nog" in Week,
    // not missed, absent under "Gemist" and not asked about with "Niet gedaan?".
    name: 'A training that is still running is nowhere called gemist',
    check: (k) => {
      const out = [];
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pill = k('week-draft').match(/Training (.+?), niet afgerond/);
      // Never silently empty: without the pill of the state draft this checks nothing.
      if (!pill) return ['week-draft has no pill "niet afgerond": the invariant checks nothing (state draft is missing or the pill is gone)'];
      const name = pill[1];
      const rows = k('week-draft').split('\n').filter((r) => new RegExp(`^\\[button: ${esc(name)}`).test(r));
      if (!rows.some((r) => /loopt nog/.test(r))) out.push(`week-draft: no row of ${name} with "loopt nog"`);
      for (const r of rows) if (/gemist/i.test(r)) out.push(`week-draft calls ${name} gemist: ${r}`);
      const missed = k('week-review-draft').match(/^Gemist\n(.+)$/m);
      if (missed && missed[1].includes(name)) out.push(`week-review-draft names ${name} under Gemist`);
      const today = k('today-draft');
      if (new RegExp(`Niet gedaan\\?[\\s\\S]{0,200}${esc(name)}`).test(today) || new RegExp(`${esc(name)} van [a-z]+ \\d+ [a-z]+[\\s\\S]{0,80}Niet gedaan`).test(today)) out.push(`today-draft asks Niet gedaan? about ${name}`);
      return out;
    },
  },
  {
    // One derivation for missed: the number on "Je hebt n training gemist" equals the day rows saying missed, on every
    // week screen with that row. Skipped or lapsed rows do not count, and the review names the same trainings.
    name: 'The card Je hebt n training gemist counts the day rows that say gemist',
    check: (k, screens, allScreens = screens) => {
      const out = [];
      const dayRow = /^\[button: (?!Verplaats of ruil)(.+?)(?:Vandaag|(?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*\]$/;
      const saysMissed = (r) => /· gemist(?:[,·]|\]|$)|Gemist\]$/.test(r);
      const rows = (t) => t.split('\n').filter((r) => dayRow.test(r));
      for (const w of allScreens.filter((x) => x === 'week' || (x.startsWith('week-') && !x.endsWith('-sheet')))) {
        const t = k(w);
        if (!/\[button: Week opnieuw plannen/.test(t)) continue;
        const card = t.match(/(?:Je hebt\s|Deze week\s)(?:deze week\s)?(\d+)\straining(?:en)?\sgemist/);
        const n = card ? Number(card[1]) : 0;
        const missed = rows(t).filter(saysMissed).length;
        if (missed !== n) out.push(`${w}: the card says ${n} gemist, ${missed} day rows say gemist`);
      }
      // Never silently empty: the state no-gym has a missed run, a lapsed gym training and a skipped row.
      const t = k('week-no-gym');
      const r = rows(t);
      if (!r.some(saysMissed)) out.push('week-no-gym has no row that says gemist: the invariant checks nothing');
      if (!r.some((x) => /vervallen/i.test(x))) out.push('week-no-gym has no vervallen row (the gym training)');
      if (!r.some((x) => /overgeslagen/i.test(x))) out.push('week-no-gym has no overgeslagen row');
      for (const x of r.filter((y) => /overgeslagen/i.test(y))) if (saysMissed(x)) out.push(`week-no-gym: an overgeslagen row says gemist: ${x}`);
      const review = k('week-review-no-gym').match(/^Gemist\n(.+)$/m);
      const names = review ? review[1].replace(/\.\s.*$/, '').split(/, | en /).filter(Boolean) : [];
      const missedNames = r.filter(saysMissed).map((x) => x.match(dayRow)[1]);
      if (names.length !== missedNames.length) out.push(`week-review-no-gym names ${names.length} under Gemist, Week ${missedNames.length}`);
      for (const nm of names) if (!missedNames.includes(nm)) out.push(`week-review-no-gym calls ${nm} gemist, Week does not`);
      return out;
    },
  },
  {
    // Strength off: the weekly budget counts none, and the "Je week" card, its sheet, the row and sheet "Zonder doel"
    // and "Weekbudget" say nothing about strength.
    name: 'Strength off: no strength in the week budget',
    check: (k) => {
      const out = [];
      // The heading (# title) names the state and does not count. A sentence saying strength is off is fine.
      const withoutHeading = (t) => t.split('\n').filter((r) => !r.startsWith('# ')).join('\n');
      // Only what belongs to "Je week": the card's button on Ascend. Stand is read as a whole.
      const yourWeek = (t) => t.split('\n').filter((r) => /^\[button: .*Je week/.test(r)).join('\n');
      // On the goals page: the row "Zonder doel", from its button to the next.
      const row = (t, name) => { const m = t.match(new RegExp(`^\\[button: ${name}\\b.*\\]$\\n(?:(?!\\[button: ).*\\n)*`, 'm')); return m ? m[0] : ''; };
      const parts = [
        ['ascend-no-strength', yourWeek(k('ascend-no-strength'))],
        ['standing-no-strength', withoutHeading(k('standing-no-strength'))],
        ['ascend-your-week-no-strength', withoutHeading(k('ascend-your-week-no-strength'))],
        ['settings-goal-no-strength', row(k('settings-goal-no-strength'), 'Zonder doel')],
        ['settings-sheet-bundle-no-goal-no-strength', withoutHeading(k('settings-sheet-bundle-no-goal-no-strength'))],
        ['settings-sheet-week-budget-no-strength', withoutHeading(k('settings-sheet-week-budget-no-strength'))],
      ];
      // The strength row on Ascend: with a running block it says strength is off, without a block it is absent.
      const block = k('ascend-no-strength').split('\n').filter((r) => /^\[button: Kracht(?![a-z])/.test(r));
      if (block.length !== 1 || !/Kracht staat uit in je planning/.test(block[0])) out.push(`ascend-no-strength: the row Kracht does not say strength is off (${block.join(' | ') || 'no row'})`);
      const noBlock = k('ascend-no-strength-no-block');
      if (!noBlock.trim()) out.push('ascend-no-strength-no-block: empty (state no-strength-no-block is missing or the screen is gone)');
      else if (/^\[button: Kracht(?![a-z])/m.test(noBlock)) out.push('ascend-no-strength-no-block: the row Kracht is there without a block');
      for (const [s, t] of parts) {
        // Never silently empty: without the screen or card this checks nothing.
        if (!t.trim()) { out.push(`${s}: empty or without Je week or the row Zonder doel (state no-strength is missing or the screen is gone)`); continue; }
        for (const m of all(t, /^.*kracht.*$/gim)) {
          if (/zonder kracht|krachttraining staat uit/i.test(m[0])) continue;
          out.push(`${s}: "${m[0].trim()}"`);
        }
      }
      return out;
    },
  },
  {
    // The strength block: the fact line on Ascend equals that atop the block sheet and on the settings row in Forge.
    name: 'The fact line of the Krachtblok is equal on Ascend, in the sheet and in Instellingen',
    check: (k) => {
      const out = [];
      const rowOf = (screen, title) => (k(screen).split('\n').map((r) => r.match(new RegExp(`^\\[button: ${title}(.+)\\]$`))).find(Boolean) ?? [])[1];
      const ascend = rowOf('ascend', 'Kracht(?![a-z])');
      const sheet = k('ascend-strength-block').split('\n').map((r) => r.trim());
      // Never silently empty: without the row or sheet this checks nothing.
      if (!ascend) return ['ascend: the row Kracht with a fact line is missing'];
      if (!sheet.some((r) => r.startsWith('Krachtblok') || r.includes('Krachtblok'))) return ['ascend-strength-block: the sheet is missing or not called Krachtblok'];
      if (!sheet.includes(ascend)) out.push(`ascend-strength-block: the fact line "${ascend}" of the row on Ascend is not at the top of the sheet`);
      // In settings the fact line is its own line under the title, not in the button's name.
      const fr = k('settings-forge').split('\n').map((r) => r.trim());
      const forge = fr[fr.indexOf('Krachtblok') + 1] || undefined;
      if (!forge) out.push('settings-forge: the row Krachtblok with a fact line is missing');
      else if (forge !== ascend) out.push(`settings-forge: the row Krachtblok says "${forge}", Ascend "${ascend}"`);
      return out;
    },
  },
  {
    // The block screen says "Nu: <fact line>." in the row of the current block and "Klaar" says the block's own line;
    // unchanged, that is literally the line of the strength row on Ascend.
    name: 'The fact line of the Krachtblok is equal on the block screen and Klaar',
    check: (k) => {
      const out = [];
      const ascend = (k('ascend').split('\n').map((r) => r.match(/^\[button: Kracht(?![a-z])(.+)\]$/)).find(Boolean) ?? [])[1];
      if (!ascend) return ['ascend: the row Kracht with a fact line is missing'];
      const expected = { 'strength-block': `Nu: ${ascend}.`, 'strength-block-done': ascend };
      for (const [screen, line] of Object.entries(expected)) {
        const lines = k(screen).split('\n').map((r) => r.trim());
        // Never silently empty: without the screen this checks nothing.
        if (lines.filter(Boolean).length < 3) out.push(`${screen}: the screen is missing from the map`);
        else if (!lines.some((r) => r.includes(line))) out.push(`${screen}: the line "${line}" is missing`);
      }
      return out;
    },
  },
  {
    // The week review balances: besides "Gemist" it names "Overgeslagen" (counts in "van n") and "Vervallen" (does not),
    // with the same trainings as the rows in Week.
    name: 'The week review names overgeslagen and vervallen as Week does',
    check: (k) => {
      const out = [];
      const dayRow = /^\[button: (?!Verplaats of ruil)(.+?)(?:Vandaag|(?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*\]$/;
      const rows = k('week-no-gym').split('\n').filter((r) => dayRow.test(r));
      const review = k('week-review-no-gym');
      for (const [word, line] of [['overgeslagen', /^Overgeslagen: (.+)$/gm], ['vervallen', /^Vervallen: (.+), telt niet mee$/gm]]) {
        const inWeek = rows.filter((r) => new RegExp(`· ${word}`).test(r)).map((r) => r.match(dayRow)[1]);
        // "Overgeslagen" can be two lines: what counts and what was in a pause ("..., telt niet mee").
        const lines = [...review.matchAll(line)].map((x) => x[1]);
        const m = lines.length ? [null, lines.join('; ')] : null;
        // Never silently empty: the state has at least one row of each.
        if (inWeek.length === 0) { out.push(`week-no-gym has no row that says ${word}: the invariant checks nothing`); continue; }
        if (!m) { out.push(`week-review-no-gym does not name ${word}, Week does (${inWeek.join(', ')})`); continue; }
        for (const nm of inWeek) if (!m[1].includes(nm)) out.push(`week-review-no-gym does not name ${nm} under ${word}, Week does`);
        // And the reverse: what the review names that way, Week says too.
        const allNames = rows.map((r) => r.match(dayRow)[1]);
        for (const nm of allNames) if (m[1].includes(nm) && !inWeek.includes(nm)) out.push(`week-review-no-gym names ${nm} under ${word}, Week does not`);
      }
      return out;
    },
  },
  {
    // The card in Week and the catch-up advice do not count past each other: the card says "deze week", the advice
    // names days and no count. Missed has one direction: the card says not to double up, and the review of a running
    // week points to "Week opnieuw plannen".
    name: 'Gemist: one count per screen and one direction',
    check: (k, screens, allScreens = screens) => {
      const out = [];
      let cards = 0;
      for (const s of allScreens) {
        const t = k(s);
        for (const r of t.split('\n')) if (/(?:^|\W)\d+ trainingen gemist:/.test(r)) out.push(`${s}: a title counts gemist itself: ${r}`);
        const card = t.match(/\[button: Week opnieuw plannen([^\n\]]*gemist[^\n\]]*)/);
        if (card) {
          cards++;
          if (!/^Deze week \d+ training(?:en)? gemist/.test(card[1])) out.push(`${s}: the card does not say which week it counts: ${card[1]}`);
          if (!/niet dubbel/i.test(card[1])) out.push(`${s}: the card does not say you do not do it double: ${card[1]}`);
        }
        if (s.startsWith('week-review') && /^### Je week tot nu$/m.test(t)) {
          const g = t.match(/^Gemist\n(.+)$/m);
          if (g && !/Week opnieuw plannen/.test(g[1])) out.push(`${s}: Gemist in a running week does not point to Week opnieuw plannen: ${g[1]}`);
        }
      }
      if (cards === 0) out.push('no screen with the card Je hebt n training gemist: the invariant checks nothing (state no-gym)');
      return out;
    },
  },
  {
    // A training done on another day stays on its planned day in Week and says where it was done ("gedaan di 27"),
    // never the row's own day.
    name: 'Done on another day names that day, never its own day',
    check: (k, screens, allScreens = screens) => {
      const out = [];
      let seen = 0;
      for (const s of allScreens.filter((x) => x === 'week' || x.startsWith('week-'))) {
        for (const r of k(s).split('\n')) {
          const m = r.match(/^\[button: .+?((?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*· gedaan ?([a-z]{2} \d{1,2})/);
          if (!m) continue;
          seen++;
          if (m[1].toLowerCase() === m[2]) out.push(`${s}: a row says done on its own day: ${r}`);
        }
      }
      if (seen === 0) out.push('no row "gedaan <day>" in Week: the invariant checks nothing (state no-gym)');
      return out;
    },
  },
];

const SCREENS = [
  'today', 'week', 'standing', 'ascend', 'logbook', 'settings', 'week-review', 'year-view', 'training-sheet', 'briefing', 'briefing-hill', 'briefing-treadmill-incline', 'briefing-stairmaster', 'briefing-treadmill',
  'data', 'body', 'body-spot', 'today-watch', 'today-evening', 'run-in-detail', 'today-holiday', 'week-holiday',
  'today-no-goal', 'week-no-goal', 'ascend-no-goal', 'standing-no-goal', 'today-sick', 'week-sick', 'today-sick-earlier', 'week-sick-earlier',
  'ascend-general', 'ascend-skill', 'week-review-proposal', 'standing-numbers', 'standing-numbers-no-goal', 'standing-trek', 'standing-beginner', 'standing-legs', 'standing-load', 'standing-rhythm', 'standing-running', 'standing-influence', 'standing-watch', 'standing-sleep',
  'standing-rhythm-no-goal', 'standing-holiday', 'standing-sick', 'week-adjusted', 'week-adjusted-sheet', 'logbook-recovery',
  'today-draft', 'week-draft', 'week-review-draft', 'week-no-gym', 'week-review-no-gym',
];

export function check(folder = join(ROOT, 'docs', 'app-map')) {
  const failed = selfTest();
  if (failed.length) return failed.map((text) => ({ name: 'Self test of ASCEND as subject', text }));
  const cache = {};
  const k = (s) => (cache[s] ??= read(folder, s));
  // Every screen in the folder, also one not in SCREENS. The README is no screen.
  const allScreens = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.slice(0, -3)).sort() : [];
  return INVARIANTS.flatMap((i) => i.check(k, SCREENS, allScreens).map((text) => ({ name: i.name, text })));
}

export function report(violations) {
  console.log(`\nINVARIANTS VIOLATED (${violations.length}):`);
  for (const s of violations) console.log(`  - ${s.name}: ${s.text}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--self-test')) { const f = selfTest(); if (f.length) { console.log(f.join('\n')); process.exit(2); } console.log(`Self test: ${SELF_TEST.length} sentences are right.`); process.exit(0); }
  const s = check(process.argv[2] ? resolve(process.argv[2]) : undefined);
  if (s.length) { report(s); process.exit(2); }
  console.log('Invariants: no violations.');
}
