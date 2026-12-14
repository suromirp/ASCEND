// Controles over meerdere schermen heen, gelezen uit de tekstkaart.
// Een invariant toevoegen: voeg een object toe aan INVARIANTEN met een `naam` en een functie
// `controleer(k, schermen)`. `k(scherm)` geeft de tekst van een scherm; de functie geeft een lijst
// met schendingen terug (tekst), leeg als alles klopt.
//   node scripts/app-kaart/invarianten.mjs [map]    (standaard docs/app-kaart)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const lees = (map, scherm) => { const p = join(map, scherm + '.md'); return existsSync(p) ? readFileSync(p, 'utf8') : ''; };
const alle = (t, re) => [...t.matchAll(re)];

// ASCEND als onderwerp van een zin (besluit 2026-11-14-zonder-ascend-als-onderwerp.md). Schermtekst zet het droge feit
// voorop, zonder onderwerp. Deze telling mag alleen dalen: stijgt hij boven het plafond, dan faalt de vergelijking.
// Daalt hij, verlaag dan het plafond naar het nieuwe getal (de melding zegt welk).
//
// Herkennen zonder woordsoortenlijst, per regel van de kaart (ook labels en aria):
//   - "ASCEND <werkwoord>": het woord erna is een persoonsvorm. Dat is een vast werkwoord uit WERKWOORDEN of een woord
//     op -t dat geen bekend ander woord op -t is (niet, dat, met, ...): "ASCEND mag", "ASCEND plant".
//     Ook de verleden tijd op -te of -de, behalve bijvoeglijke woorden (beste, volgende, ...): "ASCEND maakte".
//   - "<werkwoord> ASCEND": inversie, dezelfde toets op het woord ervoor: "legt ASCEND", "zet ASCEND".
//   - "<voegwoord> ASCEND": een bijzin met ASCEND als onderwerp: "die ASCEND", "dat ASCEND", "als ASCEND".
// Uitzonderingen (tellen nooit mee): het merk ([link: ASCEND], "ASCEND, naar Vandaag", "Welkom bij ASCEND"), de map
// ASCEND voor back-ups ("map ASCEND", "Documents > ASCEND", "Documenten/ASCEND"), samenstellingen ("ASCEND-blok"),
// "door ASCEND" en "van ASCEND" (geen onderwerp), en toestemmingen van de telefoon (een regel met "toestemming").
// "Het" als verwijzing naar de app telt niet mee: dat is zonder zinsbouw niet te scheiden van "het regent" of
// "het lukt", en een valse telling zou het plafond onbetrouwbaar maken.
// De telling loopt over elk scherm in de map, dus nieuwe schermen (zoals de instellingenschermen) tellen vanzelf mee.
export const PLAFOND_ASCEND_ONDERWERP = 0;
const WERKWOORDEN = new Set(['kan', 'kon', 'mag', 'mocht', 'zal', 'zou', 'wil', 'wilde', 'moet', 'is', 'was', 'heeft', 'had', 'vond', 'deed', 'ging', 'zag', 'wist', 'nam', 'gaf', 'bleef', 'zet', 'weet', 'ziet', 'doet', 'gaat', 'staat', 'laat', 'houdt', 'vraagt', 'plant', 'kiest', 'leert', 'legt', 'zoekt', 'rekent', 'schat', 'bouwt', 'stelt']);
const GEEN_WERKWOORD = new Set(['niet', 'dat', 'met', 'tot', 'het', 'wat', 'uit', 'ooit', 'net', 'want', 'licht', 'recht', 'echt', 'meest', 'best', 'eerst', 'laatst', 'vast', 'toest', 'altijd', 'pas']);
const VOEGWOORDEN = new Set(['die', 'dat', 'wat', 'als', 'zodat', 'omdat', 'waarmee', 'waarin', 'waarop', 'waar', 'terwijl', 'tenzij', 'of', 'voordat', 'nadat', 'zodra']);
// Verleden tijd op -te of -de ("zette ASCEND", "ASCEND maakte"), behalve bijvoeglijke woorden op -te/-de.
const GEEN_VERLEDEN = new Set(['beste', 'eerste', 'laatste', 'grootste', 'volgende', 'vaste', 'goede', 'oude', 'grote', 'late', 'juiste', 'zelfde', 'rustige', 'gewenste', 'hele', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende', 'achtste', 'echte', 'lichte', 'zware', 'harde', 'snelste', 'langste', 'nieuwe', 'andere', 'gemiddelde', 'geplande', 'gedane']);
const isVerleden = (w) => /^[a-zë]{2,}(te|de)$/.test(w) && !GEEN_VERLEDEN.has(w);
const isWerkwoord = (w) => !!w && (WERKWOORDEN.has(w) || (/^[a-zë]{2,}t$/.test(w) && !GEEN_WERKWOORD.has(w)) || isVerleden(w));
export function ascendAlsOnderwerp(tekst) {
  const uit = [];
  for (const regel of tekst.split('\n')) {
    if (/toestemming/i.test(regel)) continue;
    for (const m of regel.matchAll(/(?:^|[^\w-])(\p{L}+)?\s*\bASCEND\b(?![-/])(?:\s+(\p{L}+))?/gu)) {
      const ervoor = (m[1] ?? '').toLowerCase(), erna = (m[2] ?? '').toLowerCase();
      if (/\[link: ASCEND\]|ASCEND, naar Vandaag/.test(regel) && !erna) continue;
      if (['door', 'van', 'bij', 'map', 'naar'].includes(ervoor) && !isWerkwoord(erna)) continue;
      if (/(Documents|Documenten|Interne opslag)\s*[>/]\s*ASCEND/.test(regel)) continue;
      if (isWerkwoord(erna) || isWerkwoord(ervoor) || VOEGWOORDEN.has(ervoor)) uit.push(regel.trim());
    }
  }
  return uit;
}

// Vaste zinnen voor de telling zelf: [zin, aantal]. controleer() draait ze eerst en faalt als er een niet klopt,
// zodat een wijziging aan de herkenning niet stil iets gaat missen of te veel gaat tellen.
//   node scripts/app-kaart/invarianten.mjs --zelftoets
export const ZELFTOETS = [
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
export function zelftoets() {
  return ZELFTOETS.flatMap(([zin, n]) => { const g = ascendAlsOnderwerp(zin).length; return g === n ? [] : [`"${zin}": ${g} geteld, ${n} verwacht`]; });
}

// De zichtbare woorden van een scherm op de tekstkaart (zie de invariant over de woorden op Ascend).
export function woordenOpScherm(t) {
  return t.split('\n').slice(1)
    .filter((r) => !/^Adres: /.test(r) && !/^--- /.test(r) && !/^\[label: /.test(r) && !/^\[knop: Verplaats /.test(r) && !/^\[link: Meer: /.test(r))
    .map((r) => r.replace(/\s*\(aria: [^)]*\)/g, '').replace(/^\[(knop|link|veld|keuze)[^:]*: /, '').replace(/\]$/, ''))
    .join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export const INVARIANTEN = [
  {
    // Backlogpunt G (Lookout profiel GR5, 14 november): bij een late start staan taken waarvan de tijd voorbij is samen
    // onder Nu regelen, nooit onder een maand die al voorbij is. De klok van de kaart staat in de kop van elk scherm.
    naam: 'Reisplanner: geen maand die al voorbij is als kop, voorbije taken onder Nu regelen',
    controleer: (k, _schermen, alleSchermen) => {
      const uit = [];
      const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
      for (const s of alleSchermen.filter((x) => x === 'reis' || x.startsWith('reis-'))) {
        const t = k(s);
        const klok = t.match(/Klok: (\d+) (\w+) (\d{4})/);
        if (!klok) continue;
        const nu = Number(klok[3]) * 12 + MAANDEN.indexOf(klok[2]);
        for (const m of alle(t, new RegExp(`^(${MAANDEN.join('|')}) (\\d{4})$`, 'gm'))) {
          if (Number(m[2]) * 12 + MAANDEN.indexOf(m[1]) < nu) uit.push(`${s}: de kop "${m[0]}" ligt voor de klok`);
        }
        if (/was aan de beurt tot/.test(t) && !/^Nu regelen$/m.test(t)) uit.push(`${s}: een voorbije taak zonder de kop Nu regelen`);
        if (/nog open\]/.test(t)) uit.push(`${s}: een taak zegt nog open in plaats van wanneer hij aan de beurt was`);
      }
      return uit;
    },
  },
  {
    // Aangepast door ASCEND (besluit 2026-11-12-week-minimaal): één uitkomst. Het getal op de rij onder de dagen is het
    // aantal dagrijen met "aangepast", en het aantal regels in het blad erachter. Geen rij is nul.
    naam: 'Aangepast door ASCEND: getal op de rij, regels in het blad en dagrijen met het woord gelijk',
    controleer: (k, schermen) => {
      const uit = [];
      const getal = (t) => { const m = t.match(/^\[knop: Aangepast door ASCEND(\d+) trainingen?\b.*\]$/m); return m ? Number(m[1]) : 0; };
      for (const s of schermen.filter((x) => /^week(-|$)/.test(x) && !/blad$/.test(x) && x !== 'weekterugblik' && !x.startsWith('weekterugblik-'))) {
        const t = k(s);
        const n = getal(t);
        const rijen = alle(t, /^\[knop: (?!Verplaats of ruil ).*· aangepast.*\]$/gm).length;
        if (n !== rijen) uit.push(`${s}: de rij zegt ${n}, ${rijen} dagrijen met "aangepast"`);
      }
      const blad = k('week-aangepast-blad');
      if (blad) {
        const regels = alle(blad, /^\[knop: .*(?:van \w+ \d+ naar \w+ \d+|(?:erbij|weer|lichter|andere invulling|andere lengte|vervalt) op \w+ \d+)\]$/gm).length;
        const n = getal(k('week-aangepast'));
        if (regels !== n) uit.push(`week-aangepast zegt ${n}, het blad heeft ${regels} regels`);
        if (n === 0) uit.push('week-aangepast toont de rij Aangepast door ASCEND niet');
      }
      return uit;
    },
  },
  {
    naam: 'Geen NaN, undefined of null in beeld',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^.*\b(NaN|undefined|null)\b.*$/gm).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // kaart.mjs meet bij elk scherm de breedte van de pagina en schrijft alleen bij een overschrijding een regel
    // "[te breed: ...]". Een pagina die breder is dan het venster schuift zijwaarts.
    naam: 'Geen scherm breder dan het venster',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^\[te breed: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // kaart.mjs telt de kopjes (Eyebrow) in beeld op 360 bij 640 en schrijft alleen bij meer dan drie een regel
    // "[kopjes boven de vouw: ...]" (regel 2, docs/beslissingen/2026-11-29-regel-2-kopjes-per-tab.md).
    naam: 'Hoogstens drie kopjes boven de vouw',
    controleer: (k, _schermen, alleSchermen) => alleSchermen.flatMap((s) => alle(k(s), /^\[kopjes boven de vouw: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    naam: 'Geen "0 min" bij een gedane training',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^.*\bgedaan\b.*\b0 min\b.*$|^.*\b0 min\b.*\bgedaan\b.*$/gim).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // "x van y gedaan" of "x/y gedaan" van deze week moet op Week en in de Weekterugblik gelijk zijn.
    // Stand telt deze week niet meer als getal: Ritme toont stipjes en de laatste vier weken (zie de volgende invarianten).
    naam: 'Trainingen gedaan deze week: Vandaag, Week en Weekterugblik gelijk',
    controleer: (k) => {
      const pak = (t) => {
        const m = t.match(/\b(\d+)\s*(?:van|\/)\s*(\d+)\s+(?:trainingen\s+)?gedaan/i) ?? t.match(/\b(\d+)\/(\d+)\s*\n\s*gedaan/i);
        return m ? `${m[1]} van ${m[2]}` : null;
      };
      const bronnen = { vandaag: pak(k('vandaag')), week: pak(k('week')), weekterugblik: pak(k('weekterugblik')) };
      const waarden = Object.values(bronnen).filter(Boolean);
      return new Set(waarden).size > 1 ? [`telling verschilt: ${JSON.stringify(bronnen)}`] : [];
    },
  },
  {
    // Ritme op Stand telt zoals de coach op Ascend (engine/onCourse.ts#recentAdherence): dezelfde laatste weken,
    // hetzelfde "x van y". Alleen te controleren als beide schermen de telling tonen. De kaart Ritme staat sinds
    // Stand minimaal (2026-11-12) op het scherm Ritme onder /stand.
    naam: 'Ritme op Stand telt hetzelfde als de coach op Ascend',
    controleer: (k) => {
      const uit = [];
      for (const [stand, ascend] of [['stand-ritme', 'ascend'], ['stand-ritme-zonder-doel', 'ascend-zonder-doel']]) {
        const r = k(stand).match(/Laatste (\d+) weken?: (\d+) van (\d+) gedaan/);
        const c = k(ascend).match(/Laatste (\d+) weken?: (\d+) van (\d+) trainingen/);
        if (r && c && r.slice(1).join(' ') !== c.slice(1).join(' ')) uit.push(`${stand} zegt "${r[0]}", ${ascend} zegt "${c[0]}"`);
      }
      return uit;
    },
  },
  {
    // Het ene voortgangsgetal "Klaar voor je doel" staat alleen op Ascend, nooit ook op Stand.
    naam: 'Klaar voor je doel alleen op Ascend, niet op Stand',
    controleer: (k) => ['stand', 'stand-zonder-doel', 'stand-benen', 'stand-belasting', 'stand-ritme', 'stand-lopen', 'stand-invloed', 'stand-ritme-zonder-doel', 'stand-vakantie', 'stand-ziek', 'stand-horloge', 'stand-slaap'].flatMap((s) => alle(k(s), /^.*Klaar voor (?:je doel|de GR5).*$/gm).map((m) => `${s}: "${m[0].trim()}"`)),
  },
  {
    // Elk scherm achter Je stand (StandScreenId in src/pages/StandScreen.tsx) staat in de kaart. De lijst van schermen in
    // kaart.mjs is met de hand bijgehouden: Slaap (I-433) kwam er eerst niet in en de vergelijking zag dat niet.
    naam: 'Elk scherm achter Je stand staat in de kaart',
    controleer: (k, _schermen, alleSchermen) => {
      const bron = readFileSync(join(ROOT, 'src', 'pages', 'StandScreen.tsx'), 'utf8');
      const blok = bron.match(/const TITLES: Record<StandScreenId, string> = \{([\s\S]*?)\n\};/);
      if (!blok) return ['StandScreen.tsx: de lijst TITLES is niet te lezen, pas deze invariant aan'];
      const ids = [...blok[1].matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
      return ids.filter((id) => !alleSchermen.some((s) => new RegExp(`^Adres: \`#/stand/${id}\``, 'm').test(k(s)))).map((id) => `/stand/${id} staat niet in de kaart`);
    },
  },
  {
    // Het Logboek is wat je deed: geen noemer met wat gepland stond en geen "Gemist".
    naam: 'Logboek zonder noemer en zonder Gemist',
    controleer: (k) => alle(k('logboek'), /^.*(?:\b\d+ van \d+\b|\bGemist\b).*$/gm).map((m) => `logboek: "${m[0].trim()}"`),
  },
  {
    // De kop van het Logboek (kaart 1) zegt nooit "niets" of "geen trainingen" als de lijst eronder een log heeft
    // (engine/logbookMonth.ts#emptyMonthTitle). Een log in de lijst is een knop met dag, maand en naam: "[knop: 1novHerstelwandeling...]".
    naam: 'De logboekkop zegt nooit niets als de lijst eronder een log heeft',
    controleer: (k, schermen) => schermen.filter((s) => /^logboek(-|$)/.test(s)).flatMap((s) => {
      const t = k(s);
      const kop = (t.split(/^--- kaart 1 ---$/m)[1] ?? '').split(/^--- kaart \d+ ---$/m)[0];
      const logs = alle(t, /^\[knop: \d{1,2}(?:jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec)\S.*\]$/gm).length;
      if (logs === 0) return [];
      return alle(kop, /^.*(?:\bniets\b|\bgeen trainingen\b).*$/gim).map((m) => `${s}: de kop zegt "${m[0].trim()}" bij ${logs} ${logs === 1 ? 'log' : 'logs'} in de lijst`);
    }),
  },
  {
    naam: 'Weeknummer en fase gelijk op Vandaag, Week en Stand',
    controleer: (k) => {
      const uit = [];
      const nummers = {}, fasen = {};
      for (const s of ['vandaag', 'week', 'stand']) {
        const t = k(s);
        const m = t.match(/\bweek\s+(\d+)\b(?!\s*(?:van|\/))/i);
        if (m) nummers[s] = m[1];
        const f = t.match(/\b(opbouw|basis|piek|taper|herstel|onderhoud|afbouw|testweek)\w*\b/i);
        if (f) fasen[s] = f[1].toLowerCase();
      }
      if (new Set(Object.values(nummers)).size > 1) uit.push(`weeknummer verschilt: ${JSON.stringify(nummers)}`);
      if (new Set(Object.values(fasen)).size > 1) uit.push(`fase verschilt: ${JSON.stringify(fasen)}`);
      return uit;
    },
  },
  {
    // Laten zien boven uitleggen (docs/beslissingen/2026-11-29-ascend-en-logboek-minimaal.md): de woorden op Ascend
    // (zonder doel 45 naar 50 met I-309: de rij Kracht zegt nu zijn feitregel, 4 woorden).
    // blijven onder het doel per stand. Telt de zichtbare tekst: zonder de kop van het bestand, de kaartgrenzen, de
    // labels van meters, de aria-teksten en de naam van een knop zonder tekst (de greep, het tandwiel).
    naam: 'Woorden op Ascend onder het doel (wedstrijddoel 70, zonder doel 50, Algemeen sterk 110)',
    controleer: (k) => {
      const doel = { ascend: 70, 'ascend-zonder-doel': 50, 'ascend-algemeen': 110 };
      const uit = [];
      for (const [s, max] of Object.entries(doel)) {
        const t = k(s);
        if (!t) { uit.push(`${s} ontbreekt op de kaart`); continue; }
        const n = woordenOpScherm(t);
        if (n > max) uit.push(`${s} heeft ${n} woorden, het doel is ${max}`);
      }
      return uit;
    },
  },
  {
    // De voorspelde tijd op Vandaag en Ascend mag hooguit een minuut verschillen.
    naam: 'Voorspelde tijd gelijk op Vandaag en Ascend (binnen een minuut)',
    controleer: (k) => {
      const naarMin = (t) => { const d = t.split(':').map(Number); return d.length === 3 ? d[0] * 60 + d[1] + d[2] / 60 : d[0] + d[1] / 60; };
      const vandaag = k('vandaag').match(/in ongeveer (\d+) minuten/);
      // Op de hartkaart staat de verwachte tijd één keer, als waarde van de rij Snelheid: "55:40, doel 45:00".
      const ascend = k('ascend').match(/^(\d+(?::\d{2}){1,2}), doel \d/m);
      if (!vandaag) return [];
      // Een wedstrijddoel met de rij Snelheid zonder herkenbare tijd is een fout in de kaart of de tekst, geen stil groen.
      if (!ascend) return /^Snelheid/m.test(k('ascend') ?? '') && /doel \d/.test(k('ascend') ?? '') ? ['Ascend heeft de rij Snelheid maar de verwachte tijd ("55:40, doel 45:00") is niet te lezen'] : [];
      const v = Number(vandaag[1]), a = naarMin(ascend[1]);
      return Math.abs(v - a) > 1 ? [`Vandaag zegt "ongeveer ${v} minuten", Ascend zegt "${ascend[1]}" bij Snelheid (${Math.abs(v - a).toFixed(1)} min verschil)`] : [];
    },
  },
  {
    // Run in detail: de kop ("23 oktober · 6 km · 39:00"), het tempo en (bij een test) de regel "Hele run: 6 km in 39:00"
    // gaan over dezelfde afstand en tijd. Het tempo is die tijd door die afstand; de totaaltijd in de kop en in de
    // regel is dezelfde.
    naam: 'Run in detail: kop, tempo en totaaltijd gelijk',
    controleer: (k) => {
      const t = k('run-in-detail');
      if (!t) return [];
      const sec = (x) => x.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
      const kop = t.match(/^\d{1,2} \w+ · ([\d,.]+) km · (\d+(?::\d{2}){1,2})$/m);
      if (!kop) return ['de kop met afstand en totaaltijd ontbreekt'];
      const km = Number(kop[1].replace(',', '.'));
      const uit = [];
      const tempo = t.match(/^Tempo\n(\d+:\d{2})\/km$/m);
      if (tempo && km > 0) {
        const verwacht = sec(kop[2]) / km;
        // Het tempo telt zonder stilstaan; de afstand in de kop is op twee cijfers afgerond.
        if (Math.abs(sec(tempo[1]) - verwacht) > Math.max(3, verwacht * 0.015)) uit.push(`tempo ${tempo[1]} per km past niet bij ${kop[1]} km in ${kop[2]} (${Math.round(verwacht)} s per km)`);
      }
      const hele = t.match(/Hele run: ([\d,.]+) km in (\d+(?::\d{2}){1,2})/);
      if (hele && (sec(hele[2]) !== sec(kop[2]) || Math.abs(Number(hele[1].replace(',', '.')) - km) > 0.011)) uit.push(`kop zegt ${kop[1]} km in ${kop[2]}, "Hele run" zegt ${hele[1]} km in ${hele[2]}`);
      return uit;
    },
  },
  {
    // De zinnen over een testloop ("Telt mee", de beste 5 km, de vraag over het tempo) horen bij een training die een
    // test is. Op het scherm van een andere training (Run in detail en het blad van een geplande training) mogen ze
    // niet staan. De naam van de training is de kop onder "Sluiten".
    naam: 'Geen zin over een testloop bij een training die geen test is',
    controleer: (k) => {
      const uit = [];
      for (const s of ['run-in-detail', 'training-blad']) {
        const t = k(s);
        const kop = t.match(/^#{2,3} (.+)$/m);
        if (!kop || /\b(test|wedstrijd)/i.test(kop[1])) continue;
        for (const m of alle(t, /^.*\b(testloop|telt (?:niet )?mee|beste 5 km|snelste 5 km)\b.*$/gim)) uit.push(`${s} (${kop[1]}): "${m[0].trim()}"`);
      }
      return uit;
    },
  },
  {
    // kaart.mjs telt op elk scherm (of in het open blad) de knoppen met de mint vulling van de hoofdknop en schrijft alleen
    // bij meer dan één een regel "[gevulde mint knoppen: ...]". Eén accent per scherm (CLAUDE.md, Zee en berg).
    naam: 'Hoogstens één gevulde mint knop per scherm',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^\[gevulde mint knoppen: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // kaart.mjs telt op Vandaag de zichtbare kaarten voor de missie en schrijft alleen bij te veel een regel "[boven de
    // missie: ...]". Hoogstens het afgesproken aantal (Kaarten boven de missie, het advies is één); ziek gemeld en vroeg
    // ziek zien mogen altijd en tellen mee (engine/todayCards.ts, docs/beslissingen/2026-11-02-vandaag-en-ongedaan.md).
    naam: 'Hoogstens het afgesproken aantal kaarten boven de missie',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^\[boven de missie: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // Regel 6 (docs/beslissingen/2026-11-29-regel-6-drie-soorten.md): een melding op Vandaag is één rij met een pijltje
    // naar een blad; Begrepen, Niet nu en Back-up maken staan in het blad, nooit op het scherm. De kaart schrijft
    // "[melding met knop: ...]" als een kaart met data-today-kind="melding" een knop zonder data-sheet-from toont.
    naam: 'Een melding op Vandaag heeft geen knop op het scherm',
    controleer: (k, schermen) => schermen.flatMap((s) => alle(k(s), /^\[melding met knop: .*\]$/gm).map((m) => `${s}: ${m[0]}`)),
  },
  {
    // Elke week in Week heeft een rustdag in beeld (engine/restDayThisWeek.ts): de vaste rustdag ("Rustdag"), een rij
    // Herstel, een vakantiedag, of, als de vaste rustdag bezet is, een vrije dag als "Rustdag deze week" met de reden.
    // Staat er een lege dag "Vrij" en nergens rust, dan telde de app een dag stil als rustdag zonder het te zeggen.
    naam: 'Week met bezette rustdag toont een vrije dag als rustdag',
    controleer: (k, schermen) => schermen.filter((s) => s === 'week' || s.startsWith('week-')).flatMap((s) => {
      const t = k(s);
      if (!t) return [];
      const uit = [];
      const vrij = /^Vrij$/m.test(t);
      const rust = /^Rustdag( deze week)?$|^\[knop: (Rustdag|Hersteldag)|^Vakantie$/m.test(t);
      if (vrij && !rust) uit.push(`${s}: een lege dag heet Vrij, maar geen dag van de week heet Rustdag`);
      for (const m of alle(t, /^Rustdag deze week\n(.*)$/gm)) if (!/je rustdag op \w+ is bezet/.test(m[1])) uit.push(`${s}: "Rustdag deze week" zonder reden ("${m[1].trim()}")`);
      return uit;
    }),
  },
  {
    // De sleuteltraining past bij je doel (engine/keySession.ts, docs/beslissingen/2026-11-11-sleuteltraining.md): alleen
    // met Sterker worden als doel of richting is het een krachttraining. Bij een race of een tocht nooit Benen A of
    // Bovenlichaam, ook niet als die het langst is.
    naam: 'Sleuteltraining op Ascend is geen krachttraining, behalve bij Sterker worden',
    // Per kaart, niet per scherm: een kaart Sterker worden elders op het scherm maakt de regel van een ander doel niet goed.
    controleer: (k, schermen) => schermen.filter((s) => s.startsWith('ascend')).flatMap((s) =>
      k(s).split(/^--- kaart \d+ ---$/m).flatMap((kaart, i) => {
        if (/Sterker worden/.test(kaart)) return [];
        return alle(kaart, /^(?:Volgende sleuteltraining · .*|\[knop: Sleuteltraining.*\])$/gm)
          .filter((m) => /\b(Benen [AB]|Bovenlichaam [AB]|Eigen gewicht)\b/.test(m[0]))
          .map((m) => `${s}, kaart ${i}: "${m[0].trim()}"`);
      })),
  },
  {
    // Tempo bij zone 2 (engine/aerobicTrend.ts#zone2Statement, docs/beslissingen/2026-11-12-zone2-kaart.md): zolang de
    // kaart geen uitspraak heeft (geen loopjes, een eerste schatting of te veel verschil), zegt geen scherm dat je bij
    // dezelfde hartslag sneller loopt of fitter wordt. Alle teksten lezen dezelfde uitspraak; dit vangt een nieuwe die dat niet doet.
    naam: 'Geen sneller of fitter zolang Tempo bij zone 2 nog niets zegt',
    controleer: (k, schermen) => {
      const uit = [];
      for (const [stand, rest] of [['stand', schermen.filter((s) => !s.includes('zonder-doel'))], ['stand-zonder-doel', schermen.filter((s) => s.includes('zonder-doel'))]]) {
        const kaart = k(stand).split(/^--- kaart \d+ ---$/m).find((t) => /^Tempo bij zone 2$/m.test(t));
        if (!kaart || !/Nog geen loopjes|Eerste schatting: rond|Nog te veel verschil tussen je lopen/.test(kaart)) continue;
        for (const s of rest) {
          for (const m of alle(k(s), /^.*(?:past bij fitter worden|Een goed teken: bij dezelfde hartslag|Je loopt bij dezelfde hartslag sneller|Efficiëntie: Beter).*$/gm)) {
            uit.push(`${s}: "${m[0].trim()}", terwijl Tempo bij zone 2 op ${stand} nog geen uitspraak heeft`);
          }
        }
      }
      return uit;
    },
  },
  {
    // De Briefing is het ene scherm vooraf (docs/visie/Ontwerp trainingsscherm minimaal.md, regel 1): zone en praattest,
    // de duur en het horloge staan er elk één keer. De stopregels tellen niet mee: die zeggen wanneer je terugschakelt.
    naam: 'Briefing: zone, praattest, duur en horloge elk één keer',
    controleer: (k) => {
      const t = k('briefing');
      if (!t) return [];
      // Alleen wat je ziet: zonder de stopregels en zonder aria-labels (de zonebalk heet voor een schermlezer "Zone 2").
      const zonder = t.split(/^Stop of schakel terug als$/im)[0].split('\n').filter((r) => !r.startsWith('[label: ')).join('\n');
      const uit = [];
      const tel = (re) => alle(zonder, re).length;
      for (const [wat, re] of [['zone', /\bZone \d\b/g], ['praattest', /\bpraten\b/gi], ['horloge', /\bhorloge\b/gi]]) {
        const n = tel(re);
        if (n > 1) uit.push(`briefing: ${wat} staat er ${n} keer`);
      }
      const duur = zonder.match(/^(\d+)\nminuten totaal$/m);
      if (duur) {
        const n = tel(new RegExp(`\\b${duur[1]} ?min(uten)?\\b`, 'g')) + tel(new RegExp(`^${duur[1]}$`, 'gm'));
        if (n > 1) uit.push(`briefing: de duur (${duur[1]}) staat er ${n} keer`);
      }
      return uit;
    },
  },
  {
    // Besluit 2026-11-12-briefing-per-manier.md: het totaal bovenaan de Briefing is het einde van de tijdlijn eronder
    // (de eigenaar zag 35 minuten totaal boven een tijdlijn tot 38 min).
    naam: 'Briefing: het totaal is het einde van de tijdlijn',
    controleer: (k, schermen) => schermen.filter((s) => s.startsWith('briefing')).flatMap((s) => {
      const t = k(s);
      const totaal = t.match(/^(\d+)\nminuten totaal$/m);
      // De tijdlijn staat in de kaart als één knop: "[knop: Opwarmen5×Uitlopen035 minZ1...]" (de as van 0 tot het eind).
      const eind = t.match(/^\[knop: [^\]]*?\D0(\d+) min(?:Z\d|\])/m);
      if (totaal && !eind && /aria: De stappen van deze training/.test(t)) return [`${s}: de tijdlijn is gevonden, maar zijn eind niet`];
      if (!totaal || !eind) return [];
      return totaal[1] === eind[1] ? [] : [`${s}: bovenaan ${totaal[1]} minuten totaal, de tijdlijn eindigt op ${eind[1]} min`];
    }),
  },
  {
    // Besluit 2026-11-12-briefing-per-manier.md: geen zin twee keer in één blok ("Telt als wandelen, niet als
    // hardlopen." stond twee keer in de regel onder de keuzes). Een blok is een regel tekst; de zinnen worden zonder
    // "Dit " vergeleken.
    naam: 'Briefing: geen zin twee keer in één blok',
    controleer: (k, schermen) => schermen.filter((s) => s.startsWith('briefing')).flatMap((s) => k(s).split('\n').flatMap((regel) => {
      if (regel.startsWith('[')) return [];
      const zinnen = regel.split(/(?<=\.)\s+/).map((z) => z.trim().toLowerCase().replace(/^dit /, '')).filter((z) => z.length > 12);
      const dubbel = zinnen.filter((z, i) => zinnen.indexOf(z) !== i);
      return dubbel.map((z) => `${s}: "${z}" staat twee keer in één regel`);
    })),
  },
  {
    // De avond ervoor (besluit 2026-11-11-avond-ervoor.md): op de avondstand (20:30) staat de kaart er, na de missie, en
    // noemt de training van morgen zoals de regel Morgen op de missiekaart (naam en minuten). Op elk ander scherm
    // zonder avondklok (08:00) staat hij er niet.
    naam: 'De avond ervoor: onder de missie, noemt de training van morgen, alleen op de avond',
    controleer: (k, schermen) => {
      const uit = [];
      const kaarten = (t) => t.split(/^--- kaart \d+ ---$/m).slice(1);
      const t = k('vandaag-avond');
      if (!t) return ['vandaag-avond ontbreekt in de kaart'];
      const lijst = kaarten(t);
      const avond = lijst.findIndex((c) => /^De avond ervoor$/m.test(c));
      // De missiekaart is de kaart met de eyebrow "Vandaag" en een kop (###).
      const missie = lijst.findIndex((c) => /^Vandaag$/m.test(c) && /^### /m.test(c));
      if (avond < 0) uit.push('vandaag-avond: de kaart De avond ervoor staat er niet');
      if (missie < 0) uit.push('vandaag-avond: de missiekaart staat er niet');
      if (avond >= 0 && missie >= 0) {
        if (avond <= missie) uit.push(`vandaag-avond: De avond ervoor (kaart ${avond + 1}) staat niet onder de missie (kaart ${missie + 1})`);
        const titel = lijst[avond].match(/^Morgen (\d{2}:\d{2}), (.+), (\d+) min$/m) ?? lijst[avond].match(/^Morgen (.+), (\d+) min$/m);
        const morgen = lijst[missie].match(/^Morgen: (.+), (\d+) min$/m);
        if (!titel) uit.push('vandaag-avond: De avond ervoor noemt geen training van morgen');
        else if (!morgen) uit.push('vandaag-avond: de missiekaart noemt geen training van morgen, dus de avondkaart is niet te toetsen');
        else {
          const naam = titel.length === 4 ? titel[2] : titel[1];
          const min = titel.length === 4 ? titel[3] : titel[2];
          if (naam !== morgen[1] || min !== morgen[2]) uit.push(`vandaag-avond: de kaart zegt "${naam}, ${min} min", de missiekaart "${morgen[1]}, ${morgen[2]} min"`);
        }
      }
      for (const s of schermen.filter((x) => x.startsWith('vandaag') && x !== 'vandaag-avond' && x !== 'vandaag-loop')) {
        if (/^De avond ervoor$/m.test(k(s))) uit.push(`${s}: De avond ervoor staat er om 08:00`);
      }
      return uit;
    },
  },
  {
    // Zie PLAFOND_ASCEND_ONDERWERP hierboven. Loopt over alle schermen in de map, niet alleen over SCHERMEN.
    naam: 'ASCEND als onderwerp: niet boven het plafond',
    controleer: (k, schermen, alleSchermen = schermen) => {
      const plekken = alleSchermen.flatMap((s) => ascendAlsOnderwerp(k(s)).map((r) => `${s}: "${r}"`));
      if (plekken.length > PLAFOND_ASCEND_ONDERWERP) return [`${plekken.length} plekken, het plafond is ${PLAFOND_ASCEND_ONDERWERP}: ${plekken.join('; ')}`];
      if (plekken.length < PLAFOND_ASCEND_ONDERWERP) console.log(`ASCEND als onderwerp: ${plekken.length} plekken, onder het plafond van ${PLAFOND_ASCEND_ONDERWERP}. Verlaag PLAFOND_ASCEND_ONDERWERP in scripts/app-kaart/invarianten.mjs.`);
      return [];
    },
  },
  {
    // Vervallen heeft één bron (besluit 2026-11-15-vervallen-een-bron.md, engine/sessionStatus.ts#isPausedDay): wat de
    // kaart Vervallen op een vandaag-scherm noemt, heet op het week-scherm van dezelfde stand nergens gemist. Ziek vanaf
    // 13 november noemde de kaart eerst ook de dagen ervoor, terwijl Week die terecht gemist noemde (Warden, 15 november).
    naam: 'Vervallen op Vandaag heet in Week van dezelfde stand nergens gemist',
    controleer: (k, schermen) => {
      const uit = [];
      let getoetst = 0;
      const kort = { maandag: 'Ma', dinsdag: 'Di', woensdag: 'Wo', donderdag: 'Do', vrijdag: 'Vr', zaterdag: 'Za', zondag: 'Zo' };
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const v of schermen.filter((x) => x === 'vandaag' || x.startsWith('vandaag-'))) {
        const w = v === 'vandaag' ? 'week' : `week-${v.slice('vandaag-'.length)}`;
        if (!schermen.includes(w)) continue;
        const regel = k(v).match(/^(.+) (?:vervalt|vervallen): je meldde .*$/m);
        if (!regel) continue;
        getoetst++;
        const week = k(w);
        const items = alle(regel[1], /(?:^|, | en )(.+?) van (maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag) (\d{1,2}) [a-z]+/g);
        if (items.length === 0) uit.push(`${v}: de kaart Vervallen noemt geen training die te lezen is`);
        for (const [, naam, dag, nr] of items) {
          const rij = new RegExp(`^\\[knop: ${esc(naam)}${kort[dag]} ${nr}·.*gemist.*\\]$`, 'im');
          if (rij.test(week)) uit.push(`${v} noemt ${naam} van ${dag} ${nr} vervallen, ${w} noemt hem gemist`);
        }
      }
      // Nooit stil leeg: zonder een vandaag-scherm met een regel Vervallen toetst deze invariant niets. De stand
      // ziek-eerder (ziek vanaf twee dagen terug, met trainingen ervoor en erin) levert die regel.
      if (getoetst === 0) uit.push('geen enkel vandaag-scherm met een week-scherm erbij heeft een regel Vervallen: de invariant toetst niets (stand ziek-eerder ontbreekt of de kaart is weg)');
      return uit;
    },
  },
  {
    // Een training die bleef liggen loopt nog (besluit 2026-11-15-concept-loopt-nog.md, engine/sessionStatus.ts#isDraftOpen):
    // de training van de pil "niet afgerond" heet in Week "loopt nog" en nergens gemist, de weekterugblik noemt hem niet
    // onder Gemist en Vandaag stelt er geen vraag Niet gedaan? over. Eerst vroeg Niet gedaan? naar een training die nog
    // open lag (backlog Afbreker vervolg).
    naam: 'Een training die nog loopt heet nergens gemist',
    controleer: (k) => {
      const uit = [];
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pil = k('week-concept').match(/Training (.+?), niet afgerond/);
      // Nooit stil leeg: zonder de pil van de stand concept toetst deze invariant niets.
      if (!pil) return ['week-concept heeft geen pil "niet afgerond": de invariant toetst niets (stand concept ontbreekt of de pil is weg)'];
      const naam = pil[1];
      const rijen = k('week-concept').split('\n').filter((r) => new RegExp(`^\\[knop: ${esc(naam)}`).test(r));
      if (!rijen.some((r) => /loopt nog/.test(r))) uit.push(`week-concept: geen rij van ${naam} met "loopt nog"`);
      for (const r of rijen) if (/gemist/i.test(r)) uit.push(`week-concept noemt ${naam} gemist: ${r}`);
      const gemist = k('weekterugblik-concept').match(/^Gemist\n(.+)$/m);
      if (gemist && gemist[1].includes(naam)) uit.push(`weekterugblik-concept noemt ${naam} onder Gemist`);
      const vandaag = k('vandaag-concept');
      if (new RegExp(`Niet gedaan\\?[\\s\\S]{0,200}${esc(naam)}`).test(vandaag) || new RegExp(`${esc(naam)} van [a-z]+ \\d+ [a-z]+[\\s\\S]{0,80}Niet gedaan`).test(vandaag)) uit.push(`vandaag-concept vraagt Niet gedaan? over ${naam}`);
      return uit;
    },
  },
  {
    // Gemist heeft één afleiding (besluit 2026-11-15-week-telling-zonder-sportschool.md, engine/weekList.ts#missedInWeek):
    // het getal op "Je hebt n training gemist" is het aantal dagrijen die gemist zeggen, in elk week-scherm met die rij.
    // Een overgeslagen of vervallen rij telt niet. De terugblik van dezelfde stand noemt dezelfde trainingen onder Gemist.
    // Eerst zei de kaart 1 terwijl de rijen rode kruisen op overgeslagen trainingen toonden (eigenaar, 15 november).
    naam: 'De kaart Je hebt n training gemist telt de dagrijen die gemist zeggen',
    controleer: (k, schermen, alleSchermen = schermen) => {
      const uit = [];
      const dagRij = /^\[knop: (?!Verplaats of ruil)(.+?)(?:Vandaag|(?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*\]$/;
      const zegtGemist = (r) => /· gemist(?:[,·]|\]|$)|Gemist\]$/.test(r);
      const rijen = (t) => t.split('\n').filter((r) => dagRij.test(r));
      for (const w of alleSchermen.filter((x) => x === 'week' || (x.startsWith('week-') && !x.endsWith('-blad')))) {
        const t = k(w);
        if (!/\[knop: Week opnieuw plannen/.test(t)) continue;
        const kaart = t.match(/(?:Je hebt\s|Deze week\s)(?:deze week\s)?(\d+)\straining(?:en)?\sgemist/);
        const n = kaart ? Number(kaart[1]) : 0;
        const gemist = rijen(t).filter(zegtGemist).length;
        if (gemist !== n) uit.push(`${w}: de kaart zegt ${n} gemist, ${gemist} dagrijen zeggen gemist`);
      }
      // Nooit stil leeg: de stand zonder-sportschool heeft een gemiste loop, een vervallen sportschooltraining en een
      // overgeslagen rij.
      const t = k('week-zonder-sportschool');
      const r = rijen(t);
      if (!r.some(zegtGemist)) uit.push('week-zonder-sportschool heeft geen rij die gemist zegt: de invariant toetst niets');
      if (!r.some((x) => /vervallen/i.test(x))) uit.push('week-zonder-sportschool heeft geen vervallen rij (de sportschooltraining)');
      if (!r.some((x) => /overgeslagen/i.test(x))) uit.push('week-zonder-sportschool heeft geen overgeslagen rij');
      for (const x of r.filter((y) => /overgeslagen/i.test(y))) if (zegtGemist(x)) uit.push(`week-zonder-sportschool: een overgeslagen rij zegt gemist: ${x}`);
      const blik = k('weekterugblik-zonder-sportschool').match(/^Gemist\n(.+)$/m);
      const namen = blik ? blik[1].replace(/\.\s.*$/, '').split(/, | en /).filter(Boolean) : [];
      const gemisteNamen = r.filter(zegtGemist).map((x) => x.match(dagRij)[1]);
      if (namen.length !== gemisteNamen.length) uit.push(`weekterugblik-zonder-sportschool noemt ${namen.length} onder Gemist, Week ${gemisteNamen.length}`);
      for (const nm of namen) if (!gemisteNamen.includes(nm)) uit.push(`weekterugblik-zonder-sportschool noemt ${nm} gemist, Week niet`);
      return uit;
    },
  },
  {
    // Kracht uit (I-39, Pathfinder proef/drie punt 3): met krachttraining uit telt het weekbudget geen kracht. Dan zegt
    // de Je week-kaart (Ascend en Stand), haar blad, de rij en het blad Zonder doel en het blad Weekbudget niets over
    // kracht. Eerst stond er "150 min, 2× kracht" op de rij en "Kracht: 0 van 1 keer" op de kaart.
    naam: 'Kracht uit: geen kracht in het weekbudget',
    controleer: (k) => {
      const uit = [];
      // De kop (# titel) noemt de stand; die telt niet. Een zin die zegt dat kracht uit staat mag ("Zonder kracht" op de rij
      // Weekbudget, "Krachttraining staat uit" in het blad).
      const zonderKop = (t) => t.split('\n').filter((r) => !r.startsWith('# ')).join('\n');
      // Alleen wat bij Je week hoort: de knop van de kaart op Ascend en Stand.
      const jeWeek = (t) => t.split('\n').filter((r) => /^\[knop: .*Je week/.test(r)).join('\n');
      // Op de pagina Doel en tochten: de rij Zonder doel, van haar knop tot de volgende.
      const rij = (t, naam) => { const m = t.match(new RegExp(`^\\[knop: ${naam}\\b.*\\]$\\n(?:(?!\\[knop: ).*\\n)*`, 'm')); return m ? m[0] : ''; };
      const delen = [
        ['ascend-zonder-kracht', jeWeek(k('ascend-zonder-kracht'))],
        ['stand-zonder-kracht', jeWeek(k('stand-zonder-kracht'))],
        ['ascend-je-week-zonder-kracht', zonderKop(k('ascend-je-week-zonder-kracht'))],
        ['instellingen-doel-zonder-kracht', rij(k('instellingen-doel-zonder-kracht'), 'Zonder doel')],
        ['instellingen-blad-bundel-zonder-doel-zonder-kracht', zonderKop(k('instellingen-blad-bundel-zonder-doel-zonder-kracht'))],
        ['instellingen-blad-weekbudget-zonder-kracht', zonderKop(k('instellingen-blad-weekbudget-zonder-kracht'))],
      ];
      // De rij Kracht op Ascend: met een lopend blok zegt hij dat kracht uit staat, zonder blok staat hij er niet.
      const blok = k('ascend-zonder-kracht').split('\n').filter((r) => /^\[knop: Kracht(?![a-z])/.test(r));
      if (blok.length !== 1 || !/Kracht staat uit in je planning/.test(blok[0])) uit.push(`ascend-zonder-kracht: de rij Kracht zegt niet dat kracht uit staat (${blok.join(' | ') || 'geen rij'})`);
      const geenBlok = k('ascend-zonder-kracht-geen-blok');
      if (!geenBlok.trim()) uit.push('ascend-zonder-kracht-geen-blok: leeg (stand zonder-kracht-geen-blok ontbreekt of het scherm is weg)');
      else if (/^\[knop: Kracht(?![a-z])/m.test(geenBlok)) uit.push('ascend-zonder-kracht-geen-blok: de rij Kracht staat er zonder blok');
      for (const [s, t] of delen) {
        // Nooit stil leeg: zonder het scherm of zonder de kaart toetst deze invariant niets.
        if (!t.trim()) { uit.push(`${s}: leeg of zonder Je week of de rij Zonder doel (stand zonder-kracht ontbreekt of het scherm is weg)`); continue; }
        for (const m of alle(t, /^.*kracht.*$/gim)) {
          if (/zonder kracht|krachttraining staat uit/i.test(m[0])) continue;
          uit.push(`${s}: "${m[0].trim()}"`);
        }
      }
      return uit;
    },
  },
  {
    // Het Krachtblok (I-309, besluit 2026-12-03-krachtblok-een-plek.md): de feitregel op de rij Kracht van Ascend is
    // dezelfde als die bovenaan het blad Krachtblok (engine/strengthBlock.ts#strengthBlockView), en dezelfde als op de rij
    // Krachtblok in Instellingen, Forge. Eerst zei de rij op Ascend alleen "Hoe kracht in je week past", los van het blad.
    naam: 'De feitregel van het Krachtblok is gelijk op Ascend, in het blad en in Instellingen',
    controleer: (k) => {
      const uit = [];
      const rijVan = (scherm, titel) => (k(scherm).split('\n').map((r) => r.match(new RegExp(`^\\[knop: ${titel}(.+)\\]$`))).find(Boolean) ?? [])[1];
      const ascend = rijVan('ascend', 'Kracht(?![a-z])');
      const blad = k('ascend-krachtblok').split('\n').map((r) => r.trim());
      // Nooit stil leeg: zonder de rij of het blad toetst deze invariant niets.
      if (!ascend) return ['ascend: de rij Kracht met een feitregel ontbreekt'];
      if (!blad.some((r) => r.startsWith('Krachtblok') || r.includes('Krachtblok'))) return ['ascend-krachtblok: het blad ontbreekt of heet niet Krachtblok'];
      if (!blad.includes(ascend)) uit.push(`ascend-krachtblok: de feitregel "${ascend}" van de rij op Ascend staat niet bovenaan het blad`);
      // In Instellingen staat de feitregel als eigen regel onder de titel, niet in de naam van de knop.
      const fr = k('instellingen-forge').split('\n').map((r) => r.trim());
      const forge = fr[fr.indexOf('Krachtblok') + 1] || undefined;
      if (!forge) uit.push('instellingen-forge: de rij Krachtblok met een feitregel ontbreekt');
      else if (forge !== ascend) uit.push(`instellingen-forge: de rij Krachtblok zegt "${forge}", Ascend "${ascend}"`);
      return uit;
    },
  },
  {
    // De Krachtblok-pagina (fase 3, E3.8): stap 1 zegt "Nu: <feitregel>.", stap 5 en Klaar zeggen de feitregel van het
    // blok zelf. Zonder wijziging is dat de feitregel van de rij Kracht op Ascend, letterlijk (engine/strengthBlock.ts).
    naam: 'De feitregel van het Krachtblok is gelijk op stap 1, stap 5 en Klaar',
    controleer: (k) => {
      const uit = [];
      const ascend = (k('ascend').split('\n').map((r) => r.match(/^\[knop: Kracht(?![a-z])(.+)\]$/)).find(Boolean) ?? [])[1];
      if (!ascend) return ['ascend: de rij Kracht met een feitregel ontbreekt'];
      const groot = `${ascend.charAt(0).toUpperCase()}${ascend.slice(1)}.`;
      const verwacht = { 'krachtblok-doel': `Nu: ${ascend}.`, 'krachtblok-overzicht': groot, 'krachtblok-klaar': ascend };
      for (const [scherm, regel] of Object.entries(verwacht)) {
        const regels = k(scherm).split('\n').map((r) => r.trim());
        // Nooit stil leeg: zonder het scherm toetst deze invariant niets.
        if (regels.filter(Boolean).length < 3) uit.push(`${scherm}: het scherm ontbreekt in de kaart`);
        else if (!regels.includes(regel)) uit.push(`${scherm}: de regel "${regel}" ontbreekt`);
      }
      return uit;
    },
  },
  {
    // De weekterugblik sluit de som (I-40, Pathfinder 15 november): naast Gemist noemt hij Overgeslagen (telt mee in
    // "van n") en Vervallen (telt niet mee), met dezelfde trainingen als de rijen in Week die dat woord zeggen. Eerst
    // noemde hij alleen gemist, terwijl de telling overgeslagen meetelde.
    naam: 'De weekterugblik noemt overgeslagen en vervallen zoals Week',
    controleer: (k) => {
      const uit = [];
      const dagRij = /^\[knop: (?!Verplaats of ruil)(.+?)(?:Vandaag|(?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*\]$/;
      const rijen = k('week-zonder-sportschool').split('\n').filter((r) => dagRij.test(r));
      const blik = k('weekterugblik-zonder-sportschool');
      for (const [woord, regel] of [['overgeslagen', /^Overgeslagen: (.+)$/gm], ['vervallen', /^Vervallen: (.+), telt niet mee$/gm]]) {
        const inWeek = rijen.filter((r) => new RegExp(`· ${woord}`).test(r)).map((r) => r.match(dagRij)[1]);
        // Overgeslagen kan twee regels zijn: wat meetelt en wat in een pauze lag ("..., telt niet mee").
        const regels = [...blik.matchAll(regel)].map((x) => x[1]);
        const m = regels.length ? [null, regels.join('; ')] : null;
        // Nooit stil leeg: de stand heeft van elk minstens één rij.
        if (inWeek.length === 0) { uit.push(`week-zonder-sportschool heeft geen rij die ${woord} zegt: de invariant toetst niets`); continue; }
        if (!m) { uit.push(`weekterugblik-zonder-sportschool noemt ${woord} niet, Week wel (${inWeek.join(', ')})`); continue; }
        for (const nm of inWeek) if (!m[1].includes(nm)) uit.push(`weekterugblik-zonder-sportschool noemt ${nm} niet onder ${woord}, Week wel`);
        // En andersom: wat de terugblik zo noemt, zegt Week ook (een open concept in een pauze heet in Week "loopt nog").
        const alleNamen = rijen.map((r) => r.match(dagRij)[1]);
        for (const nm of alleNamen) if (m[1].includes(nm) && !inWeek.includes(nm)) uit.push(`weekterugblik-zonder-sportschool noemt ${nm} onder ${woord}, Week niet`);
      }
      return uit;
    },
  },
  {
    // De kaart in Week en het inhaaladvies tellen niet langs elkaar heen (I-41): de kaart zegt "deze week", het advies
    // noemt de dagen en geen eigen aantal ("Gemist sinds vr 13 november: ..."). Eerst telde de titel drie dagen terug
    // en de kaart de hele week, twee getallen naast elkaar. Gemist heeft één richting (I-42): de kaart zegt dat je het
    // niet dubbel doet, en de terugblik van een lopende week verwijst naar Week opnieuw plannen
    // (docs/beslissingen/2026-11-15-gemist-en-opnieuw-plannen.md).
    naam: 'Gemist: één telling per scherm en één richting',
    controleer: (k, schermen, alleSchermen = schermen) => {
      const uit = [];
      let kaarten = 0;
      for (const s of alleSchermen) {
        const t = k(s);
        for (const r of t.split('\n')) if (/(?:^|\W)\d+ trainingen gemist:/.test(r)) uit.push(`${s}: een titel telt zelf gemist: ${r}`);
        const kaart = t.match(/\[knop: Week opnieuw plannen([^\n\]]*gemist[^\n\]]*)/);
        if (kaart) {
          kaarten++;
          if (!/^Deze week \d+ training(?:en)? gemist/.test(kaart[1])) uit.push(`${s}: de kaart zegt niet over welke week hij telt: ${kaart[1]}`);
          if (!/niet dubbel/i.test(kaart[1])) uit.push(`${s}: de kaart zegt niet dat je het niet dubbel doet: ${kaart[1]}`);
        }
        if (s.startsWith('weekterugblik') && /^### Je week tot nu$/m.test(t)) {
          const g = t.match(/^Gemist\n(.+)$/m);
          if (g && !/Week opnieuw plannen/.test(g[1])) uit.push(`${s}: Gemist in een lopende week verwijst niet naar Week opnieuw plannen: ${g[1]}`);
        }
      }
      if (kaarten === 0) uit.push('geen scherm met de kaart Je hebt n training gemist: de invariant toetst niets (stand zonder-sportschool)');
      return uit;
    },
  },
  {
    // Een training op een andere dag gedaan dan gepland staat in Week op de geplande dag en zegt waar hij gedaan is
    // (I-43): "gedaan di 27", nooit de eigen dag van de rij.
    naam: 'Gedaan op een andere dag noemt die dag, nooit de eigen dag',
    controleer: (k, schermen, alleSchermen = schermen) => {
      const uit = [];
      let gezien = 0;
      for (const s of alleSchermen.filter((x) => x === 'week' || x.startsWith('week-'))) {
        for (const r of k(s).split('\n')) {
          const m = r.match(/^\[knop: .+?((?:Ma|Di|Wo|Do|Vr|Za|Zo) \d{1,2})·.*· gedaan ?([a-z]{2} \d{1,2})/);
          if (!m) continue;
          gezien++;
          if (m[1].toLowerCase() === m[2]) uit.push(`${s}: een rij zegt gedaan op zijn eigen dag: ${r}`);
        }
      }
      if (gezien === 0) uit.push('geen enkele rij "gedaan <dag>" in Week: de invariant toetst niets (stand zonder-sportschool)');
      return uit;
    },
  },
];

const SCHERMEN = [
  'vandaag', 'week', 'stand', 'ascend', 'logboek', 'instellingen', 'weekterugblik', 'jaaroverzicht', 'training-blad', 'briefing', 'briefing-heuvel', 'briefing-loopband-helling', 'briefing-stairmaster', 'briefing-loopband',
  'gegevens', 'lichaam', 'lichaam-plek', 'vandaag-horloge', 'vandaag-avond', 'run-in-detail', 'vandaag-vakantie', 'week-vakantie',
  'vandaag-zonder-doel', 'week-zonder-doel', 'ascend-zonder-doel', 'stand-zonder-doel', 'vandaag-ziek', 'week-ziek', 'vandaag-ziek-eerder', 'week-ziek-eerder',
  'ascend-algemeen', 'ascend-vaardigheid', 'weekterugblik-voorstel', 'stand-benen', 'stand-belasting', 'stand-ritme', 'stand-lopen', 'stand-invloed', 'stand-horloge', 'stand-slaap',
  'stand-ritme-zonder-doel', 'stand-vakantie', 'stand-ziek', 'week-aangepast', 'week-aangepast-blad', 'logboek-herstel',
  'vandaag-concept', 'week-concept', 'weekterugblik-concept', 'week-zonder-sportschool', 'weekterugblik-zonder-sportschool',
];

export function controleer(map = join(ROOT, 'docs', 'app-kaart')) {
  const fout = zelftoets();
  if (fout.length) return fout.map((tekst) => ({ naam: 'Zelftoets ASCEND als onderwerp', tekst }));
  const cache = {};
  const k = (s) => (cache[s] ??= lees(map, s));
  // Elk scherm in de map, ook een dat (nog) niet in SCHERMEN staat. De README is geen scherm.
  const alleSchermen = existsSync(map) ? readdirSync(map).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => f.slice(0, -3)).sort() : [];
  return INVARIANTEN.flatMap((i) => i.controleer(k, SCHERMEN, alleSchermen).map((tekst) => ({ naam: i.naam, tekst })));
}

export function meld(schendingen) {
  console.log(`\nINVARIANTEN GESCHONDEN (${schendingen.length}):`);
  for (const s of schendingen) console.log(`  - ${s.naam}: ${s.tekst}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--zelftoets')) { const f = zelftoets(); if (f.length) { console.log(f.join('\n')); process.exit(2); } console.log(`Zelftoets: ${ZELFTOETS.length} zinnen kloppen.`); process.exit(0); }
  const s = controleer(process.argv[2] ? resolve(process.argv[2]) : undefined);
  if (s.length) { meld(s); process.exit(2); }
  console.log('Invarianten: geen schendingen.');
}
