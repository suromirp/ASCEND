// Tekstuele kaart van de app. Zie docs/app-kaart/README.md en docs/beslissingen/2026-10-31-app-kaart.md.
//   node scripts/app-kaart/kaart.mjs                    maakt docs/app-kaart/ opnieuw
//   node scripts/app-kaart/kaart.mjs --vergelijk        vergelijkt met docs/app-kaart/ (exit 0 gelijk, 1 verschil)
//   node scripts/app-kaart/kaart.mjs --vergelijk --details   idem, met de gelijke schermen bij naam en tot 60 regels per verschil
//   node scripts/app-kaart/kaart.mjs --foto <scherm>    afdruk van een heel scherm
//   node scripts/app-kaart/kaart.mjs --foto <scherm> --markeer "<tekst>"   idem, met een rand om die tekst
// Een afdruk toont de hele pagina, ook wat onder de vouw staat (volleAfdruk). Bij --vergelijk krijgt
// elk gewijzigd scherm een afdruk met een rand om de eerste gewijzigde regel.
// Exitcode 2: een invariant is geschonden (zie invarianten.mjs).
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { controleer, meld } from './invarianten.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KAART = join(ROOT, 'docs', 'app-kaart');
const args = process.argv.slice(2);
const vergelijk = args.includes('--vergelijk');
// Kort (standaard): gelijke schermen als één regel en per verschil de eerste 8 regels. --details toont tot 60.
const details = args.includes('--details');
const fotoAt = args.indexOf('--foto');
const fotoScherm = fotoAt >= 0 ? args[fotoAt + 1] : null;
const markeerAt = args.indexOf('--markeer');
const markeerTekst = markeerAt >= 0 ? args[markeerAt + 1] : null;

// Zonder KAART_PORT bouwt de kaart altijd zelf en kiest een vrije poort, zodat hij nooit een verouderde build van
// iemand anders vergelijkt. Alleen met KAART_PORT mag hij een draaiende server hergebruiken.
const EXPLICIET = process.env.KAART_PORT !== undefined;
const PORT = EXPLICIET ? Number(process.env.KAART_PORT) : await vrijePoort();
process.env.LOOKOUT_PORT = String(PORT);
process.env.LOOKOUT_SHOTS ??= join(ROOT, 'shots');
const { open, BASE } = await import('../../.claude/skills/lookout/kit/lib.mjs');

const KLOK = '2026-10-31T08:00:00+01:00';
// De feestdagen die de kaart krijgt, in de vorm van Nager.Date (alleen global en Public tellen).
const FEESTDAGEN = [
  { date: '2026-12-25', localName: 'Eerste Kerstdag', name: 'Christmas Day', countryCode: 'NL', global: true, types: ['Public'] },
  { date: '2026-12-26', localName: 'Tweede Kerstdag', name: "St. Stephen's Day", countryCode: 'NL', global: true, types: ['Public'] },
];
// De klok van een scherm met een eigen klok, zoals in de kop van de kaart: "1 november 2026, 08:00".
const klokTekst = (iso) => new Date(iso).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' om ', ', ');
const WACHT = 3000;

// Eén in-page functie die de pagina (of het open blad) naar Markdown schrijft.
function pagina() {
  const regels = [];
  let lijn = '';
  const flush = () => { const t = lijn.replace(/\s+/g, ' ').trim(); if (t) regels.push(t); lijn = ''; };
  const zichtbaar = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getAttribute('aria-hidden') !== 'true'; };
  const isKaart = (e) => e.classList && e.classList.contains('rounded-2xl') && !e.closest('button');
  let kaartNr = 0;
  const loop = (n) => {
    if (n.nodeType === 3) { lijn += n.textContent; return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'canvas', 'nav', 'noscript'].includes(tag)) return;
    if (!zichtbaar(n)) return;
    const aria = (n.getAttribute('aria-label') || '').trim();
    if (tag === 'button' || tag === 'a' || n.getAttribute('role') === 'button') {
      flush();
      const t = n.textContent.replace(/\s+/g, ' ').trim();
      const naam = t || aria;
      if (naam) regels.push(`[${tag === 'a' ? 'link' : 'knop'}: ${naam}]` + (t && aria && aria !== t ? ` (aria: ${aria})` : ''));
      return;
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      flush();
      regels.push(`[veld: ${aria || n.getAttribute('placeholder') || n.getAttribute('type') || tag}${n.value ? ' = ' + n.value : ''}]`);
      return;
    }
    if (/^h[1-4]$/.test(tag)) { flush(); regels.push('#'.repeat(Math.min(Number(tag[1]) + 1, 5)) + ' ' + n.textContent.replace(/\s+/g, ' ').trim()); return; }
    const blok = getComputedStyle(n).display !== 'inline';
    if (isKaart(n)) { flush(); kaartNr++; regels.push('', `--- kaart ${kaartNr} ---`); }
    else if (blok) flush();
    if (aria && n.getAttribute('role') && n.getAttribute('role') !== 'dialog') regels.push(`[label: ${aria}]`);
    if (n.getAttribute('role') === 'status' || n.getAttribute('role') === 'alert') { flush(); regels.push('[melding]'); }
    for (const c of n.childNodes) loop(c);
    if (blok) flush();
  };
  const dlg = [...document.querySelectorAll('[role=dialog]')].filter(zichtbaar).pop();
  loop(dlg || document.body);
  flush();
  return regels.join('\n');
}

export function normaliseer(t) {
  return t
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, '<id>')
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?\b/g, '<tijdstempel>')
    .replace(/\b\d{13}\b/g, '<tijdstempel>')
    // Hoeveel ruimte de browser geeft en hoeveel de stand gebruikt hangt van de schijf van de machine af.
    .replace(/(Van de )[\d.,]+ [KMGT]?B( die ASCEND mag gebruiken\n)[\d.,]+ [KMGT]?B/g, '$1<ruimte>$2<gebruikt>')
    .replace(/Versie \d{1,2} \w+, \d{2}:\d{2}/g, 'Versie <bouwtijd>')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n').map((l) => l.trimEnd()).join('\n').trim() + '\n';
}

async function stabiel(page) {
  let vorige = null;
  for (let i = 0; i < 6; i++) {
    const nu = normaliseer(await page.evaluate(pagina));
    if (nu === vorige) return nu;
    vorige = nu;
    await page.waitForTimeout(700);
  }
  return vorige;
}

// De Briefing van een training in Week, met een andere manier gekozen: via het blad Anders kiezen (I-174), dat daarna weer dicht gaat.
async function briefingMet(page, training, manier) {
  await tik(page, `button[data-sheet-from]:has-text("${training}")`);
  await tik(page, '[role=dialog] button:has-text("Briefing")');
  if (!manier) return;
  await tik(page, 'button:has-text("Anders kiezen")');
  const rijen = page.locator('[data-another-rows] button[aria-pressed]');
  const n = await rijen.count();
  for (let i = 0; i < n; i++) {
    const naam = await rijen.nth(i).locator('span span').first().evaluate((e) => e.firstChild?.textContent ?? '');
    if (naam === manier) {
      await rijen.nth(i).tap();
      await page.waitForTimeout(1200);
      // Het blad Anders kiezen ligt bovenop het blad van de week: sluit het bovenste.
      await page.locator('button[aria-label="Sluiten"]').last().tap();
      await page.waitForTimeout(1200);
      return;
    }
  }
  throw new Error('manier niet gevonden in Anders kiezen: ' + manier);
}

async function tik(page, sel) {
  const l = page.locator(sel).first();
  if (!(await l.count())) throw new Error('niet gevonden: ' + sel);
  await l.scrollIntoViewIfNeeded();
  await l.tap();
  await page.waitForTimeout(1200);
}

// Logboek (de trainingen staan per week in beeld), de rustige duurloop van 23 oktober (6 km, met detail uit het horloge), dan de rij "Run in detail".
async function openRunInDetail(page) {
  await tik(page, 'button:has-text("Rustige duurloop"):has-text("23")');
  await tik(page, 'button:has-text("Run in detail")');
  await page.waitForTimeout(1500);
}

// Een rij van Instellingen openen: links op de titel tikken, want rechts staat de InfoButton over de rij heen.
async function rij(page, id) {
  const l = page.locator(`[data-row="${id}"] .st-hit`).first();
  if (!(await l.count())) throw new Error('niet gevonden: rij ' + id);
  await l.scrollIntoViewIfNeeded();
  await l.tap({ position: { x: 24, y: 18 } });
  await page.waitForTimeout(1200);
}

// De instellingenschermen (docs/visie/Ontwerp instellingen op een plek.md, stap 0): elke groepspagina, elke pagina
// Geavanceerd en elk blad van een rij met meer keuzes (MOVED met sheet in data/settingsLayout.ts). Gegevens staat
// hierboven al als eigen scherm. Vier bladen zijn met geen nagemaakte stand te openen en staan er niet in:
// bundel-tochten (geen hoofddoel of tocht), bundel-horloge-gebruik en bundel-horloge-sturen (Garmin niet gekoppeld)
// en bundel-toets (geen MacroFactor-export).
const GROEPEN = { planning: 'Planning', doel: 'Doel en tochten', forge: 'Forge', lichaam: 'Lichaam', vandaag: 'Vandaag en meldingen', koppelingen: 'Koppelingen', gegevens: 'Gegevens en back-up', gidsen: 'Gidsen en kennis' };
const GEAVANCEERD = ['planning', 'forge', 'vandaag', 'koppelingen', 'gegevens'];
const BLADEN = [
  ['planning', 'bundel-dagen'], ['planning', 'meerdere'], ['planning', 'bundel-sporten-tellen'], ['planning', 'ambitie'], ['planning', 'bundel-testloop'], ['planning', 'bundel-weekmelding'],
  ['planning/geavanceerd', 'bundel-niet-doorgegaan'], ['planning/geavanceerd', 'bundel-slepen'],
  ['doel', 'bundel-zonder-doel', 'zonder-doel'], ['doel', 'bundel-ascend'],
  ['forge', 'bundel-weergave'], ['forge', 'bundel-rusttimer'], ['forge', 'bundel-sportschool'],
  ['forge/geavanceerd', 'forge-tijdsgrens'], ['forge/geavanceerd', 'bundel-rekenmodel'], ['forge/geavanceerd', 'bundel-invullen'], ['forge/geavanceerd', 'forge-bergspieren'],
  ['lichaam', 'lichaamsgewicht'], ['lichaam', 'bundel-wat'], ['lichaam', 'bundel-signalen'],
  ['vandaag', 'kaarten'], ['vandaag', 'lichterbenen'], ['vandaag', 'bundel-meldingen'], ['vandaag', 'weerplaats'], ['vandaag', 'bundel-weer'], ['vandaag', 'lucht'], ['vandaag', 'bundel-inzicht'], ['vandaag', 'bundel-run-detail'],
  ['koppelingen', 'bundel-strava'],
  ['gegevens', 'toestemmingen'], ['gegevens', 'auto-backup'],
];
const INSTELLINGEN = Object.fromEntries([
  ...Object.entries(GROEPEN).filter(([g]) => g !== 'gegevens').map(([g, t]) => [`instellingen-${g}`, { titel: `Instellingen: ${t}`, pad: `#/more/${g}` }]),
  ...GEAVANCEERD.map((g) => [`instellingen-${g}-geavanceerd`, { titel: `Instellingen: ${GROEPEN[g]}, Geavanceerd`, pad: `#/more/${g}/geavanceerd` }]),
  ...BLADEN.map(([pad, id, stand]) => [`instellingen-blad-${id}`, { titel: `Instellingen: blad ${id} (${GROEPEN[pad.split('/')[0]]}${pad.includes('/') ? ', Geavanceerd' : ''}${stand ? `, stand ${stand}` : ''})`, pad: `#/more/${pad}`, ...(stand ? { stand } : {}), actie: (p) => rij(p, id) }]),
]);

const SCHERMEN = {
  vandaag: { titel: 'Vandaag', pad: '#/' },
  week: { titel: 'Week', pad: '#/week' },
  stand: { titel: 'Stand', pad: '#/stand' },
  // De schermen achter Je stand (docs/beslissingen/2026-11-12-stand-minimaal.md): achter de drie regels en de rijen.
  'stand-benen': { titel: 'Stand: Benen', pad: '#/stand/benen' },
  'stand-belasting': { titel: 'Stand: Belasting', pad: '#/stand/belasting' },
  'stand-ritme': { titel: 'Stand: Ritme', pad: '#/stand/ritme' },
  'stand-lopen': { titel: 'Stand: Lopen', pad: '#/stand/lopen' },
  'stand-invloed': { titel: 'Stand: Wat speelde er', pad: '#/stand/invloed' },
  // Slaap (I-433): de rij en het scherm tonen alleen iets met slaap van het horloge, dus in de stand met horlogegegevens.
  'stand-horloge': { titel: 'Stand met horlogegegevens (rij Slaap)', pad: '#/stand', stand: 'horloge' },
  'stand-slaap': { titel: 'Stand: Slaap', pad: '#/stand/slaap', stand: 'horloge' },
  ascend: { titel: 'Ascend', pad: '#/ascend' },
  logboek: { titel: 'Logboek', pad: '#/history' },
  // Een maand met alleen een Herstelwandeling (stand herstel, maandag 2 november): de kop noemt het herstel met de minuten.
  'logboek-herstel': { titel: 'Logboek met alleen herstel in de maand', pad: '#/history', stand: 'herstel', klok: '2026-11-02T08:00:00+01:00' },
  instellingen: { titel: 'Instellingen (overzicht)', pad: '#/more' },
  weekterugblik: { titel: 'Je week tot nu (blad in Week)', pad: '#/week', actie: (p) => tik(p, 'button:has-text("Je week tot nu")') },
  jaaroverzicht: { titel: 'Jaaroverzicht (in Week)', pad: '#/week', actie: (p) => tik(p, 'button:has-text("Jaaroverzicht")') },
  // Een dag later (zondag 1 november), zodat er een looptraining op Vandaag staat: de missiekaart met Gedaan en de
  // routerij (zonder koppeling met je horloge; met koppeling staat er Briefing, engine/briefing.ts#missionButton).
  'vandaag-loop': { titel: 'Vandaag met een looptraining (Lange duurloop)', pad: '#/', klok: '2026-11-01T08:00:00+01:00' },
  // De avond ervoor (docs/beslissingen/2026-11-11-avond-ervoor.md): zaterdag 31 oktober 20:30, standaardtijd 20:00 is voorbij.
  // Morgen staat de Lange duurloop; de kaart staat onder de missie en noemt hem. Zonder netwerk geen weerregel.
  'vandaag-avond': { titel: 'Vandaag om 20:30, de avond ervoor (morgen de Lange duurloop)', pad: '#/', klok: '2026-10-31T20:30:00+01:00' },
  // Forge (docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md): Benen A uit Week (woensdag 28 oktober), na Training
  // starten. Elke oefening toont zijn rol (Kern, Bijwerk, Extra); de klok loopt nog niet, dus geen regel onder de klok.
  forge: { titel: 'Forge met Benen A (blad in Week, Training starten)', pad: '#/week', actie: async (p) => { await tik(p, 'button[data-sheet-from]:has-text("Benen A")'); await tik(p, 'button:has-text("Training starten")'); } },
  // Oefening erbij in een lopende training (I-237, besluit 2026-12-01-oefening-erbij-in-sessie.md): de knop onder de
  // laatste oefening opent het zoekblad, met wat bij Benen A past bovenaan.
  'forge-oefening-erbij': { titel: 'Forge: blad Oefening erbij (Benen A)', pad: '#/week', actie: async (p) => { await tik(p, 'button[data-sheet-from]:has-text("Benen A")'); await tik(p, 'button:has-text("Training starten")'); await tik(p, '[data-testid="forge-oefening-erbij"]'); } },
  'training-blad': { titel: 'Blad van een geplande training (Week)', pad: '#/week', actie: (p) => tik(p, 'button[data-sheet-from]:has-text("Lange duurloop")') },
  // De Briefing van de Lange duurloop (morgen) uit het blad in Week: het enige scherm vooraf voor een training te voet
  // (docs/visie/Ontwerp trainingsscherm minimaal.md, sporen 1 tot 4). Zone, praattest, duur en horloge staan er één keer.
  briefing: { titel: 'Briefing van de Lange duurloop (blad in Week)', pad: '#/week', actie: async (p) => { await tik(p, 'button[data-sheet-from]:has-text("Lange duurloop")'); await tik(p, '[role=dialog] button:has-text("Briefing")'); } },
  // De Briefing per manier (docs/beslissingen/2026-11-12-briefing-per-manier.md): heuvelintervallen op de heuvel, op de
  // loopband op helling en op de StairMaster (stand heuvel), en de Lange duurloop op de loopband.
  'briefing-heuvel': { titel: 'Briefing van de Heuvelintervallen, op de heuvel', pad: '#/week', stand: 'heuvel', actie: (p) => briefingMet(p, 'Heuvelintervallen') },
  'briefing-loopband-helling': { titel: 'Briefing van de Heuvelintervallen, loopband op helling', pad: '#/week', stand: 'heuvel', actie: (p) => briefingMet(p, 'Heuvelintervallen', 'Hardlopen, loopband op helling') },
  'briefing-stairmaster': { titel: 'Briefing van de Heuvelintervallen, StairMaster', pad: '#/week', stand: 'heuvel', actie: (p) => briefingMet(p, 'Heuvelintervallen', 'Traplopen, StairMaster') },
  'briefing-loopband': { titel: 'Briefing van de Lange duurloop, op de loopband', pad: '#/week', actie: (p) => briefingMet(p, 'Lange duurloop', 'Hardlopen, loopband') },
  // De opslagrijen komen asynchroon uit de browser (storage.estimate); wacht tot ze er zijn.
  gegevens: { titel: 'Instellingen: Gegevens en back-up', pad: '#/more/gegevens', actie: (p) => p.waitForFunction(() => /die ASCEND mag gebruiken/.test(document.body.innerText) && /Ruimte van reeksen, /.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}) },
  'datavelden': { titel: 'Datavelden voor je horloge (Zone 2, advies)', pad: '#/horloge/datavelden' },
  lichaam: { titel: 'Lichaam', pad: '#/lichaam' },
  'lichaam-plek': { titel: 'Lichaam: een plek (rechterknie)', pad: '#/lichaam/knie-r' },
  // De standen met horlogegegevens, een vakantie, zonder doel en ziek gemeld (scripts/app-kaart/maak-standen.mjs).
  'vandaag-horloge': { titel: 'Vandaag met horlogegegevens (ochtendkaart)', pad: '#/', stand: 'horloge' },
  'run-in-detail': { titel: 'Run in detail (stand met horlogegegevens)', pad: '#/history', stand: 'horloge', actie: openRunInDetail },
  'vandaag-vakantie': { titel: 'Vandaag met een vakantie in de komende twee weken', pad: '#/', stand: 'vakantie' },
  'week-vakantie': { titel: 'Week met een vakantie', pad: '#/week', stand: 'vakantie' },
  'vandaag-zonder-doel': { titel: 'Vandaag zonder doel (Fit blijven)', pad: '#/', stand: 'zonder-doel' },
  'week-zonder-doel': { titel: 'Week zonder doel (Fit blijven)', pad: '#/week', stand: 'zonder-doel' },
  'ascend-zonder-doel': { titel: 'Ascend zonder doel (Fit blijven)', pad: '#/ascend', stand: 'zonder-doel' },
  'stand-zonder-doel': { titel: 'Stand zonder doel (Fit blijven)', pad: '#/stand', stand: 'zonder-doel' },
  'stand-ritme-zonder-doel': { titel: 'Stand: Ritme zonder doel (Fit blijven)', pad: '#/stand/ritme', stand: 'zonder-doel' },
  // Zonder doel, Rustig aan, krachttraining uit (stand zonder-kracht): de Je week-kaart, haar blad, de rij en het blad Zonder
  // doel en het blad Weekbudget. Invariant: daar komt het woord kracht niet voor.
  'ascend-zonder-kracht': { titel: 'Ascend zonder doel, Rustig aan, kracht uit', pad: '#/ascend', stand: 'zonder-kracht' },
  'ascend-je-week-zonder-kracht': { titel: 'Blad Je week (Ascend), kracht uit', pad: '#/ascend', stand: 'zonder-kracht', actie: (p) => tik(p, 'button[aria-label="Je week bekijken"]') },
  // Zonder krachtblok en zonder schema buiten ASCEND staat de rij Krachtblok er met kracht uit niet (Pathfinder weekbudget, punt 2).
  'ascend-zonder-kracht-geen-blok': { titel: 'Ascend zonder doel, kracht uit, zonder krachtblok', pad: '#/ascend', stand: 'zonder-kracht-geen-blok' },
  // Het blad Krachtblok vanaf de rij Kracht op Ascend (I-309): de feitregel is die van de rij.
  'ascend-krachtblok': { titel: 'Blad Krachtblok (Ascend)', pad: '#/ascend', actie: (p) => tik(p, 'button:has(span:text-is("Kracht"))') },
  // De Krachtblok-pagina (fase 3, E3.8): stap 1, stap 5 en Klaar zeggen dezelfde feitregel als de rij op Ascend.
  'krachtblok-doel': { titel: 'Krachtblok, stap 1: het doel', pad: '#/forge/krachtblok/doel' },
  'krachtblok-overzicht': { titel: 'Krachtblok, stap 5: het overzicht', pad: '#/forge/krachtblok/overzicht' },
  'krachtblok-klaar': { titel: 'Krachtblok, Klaar', pad: '#/forge/krachtblok/klaar' },
  'stand-zonder-kracht': { titel: 'Stand zonder doel, Rustig aan, kracht uit', pad: '#/stand', stand: 'zonder-kracht' },
  'instellingen-doel-zonder-kracht': { titel: 'Instellingen: Doel en tochten, kracht uit', pad: '#/more/doel', stand: 'zonder-kracht' },
  'instellingen-blad-bundel-zonder-doel-zonder-kracht': { titel: 'Instellingen: blad bundel-zonder-doel (Doel en tochten, stand zonder-kracht)', pad: '#/more/doel', stand: 'zonder-kracht', actie: (p) => rij(p, 'bundel-zonder-doel') },
  'instellingen-blad-weekbudget-zonder-kracht': { titel: 'Instellingen: blad Weekbudget (Doel en tochten, stand zonder-kracht)', pad: '#/more/doel', stand: 'zonder-kracht', actie: async (p) => { await rij(p, 'bundel-zonder-doel'); await rij(p, 'weekbudget'); } },
  'stand-vakantie': { titel: 'Stand met een vakantie', pad: '#/stand', stand: 'vakantie' },
  'stand-ziek': { titel: 'Stand, ziek gemeld', pad: '#/stand', stand: 'ziek' },
  'vandaag-ziek': { titel: 'Vandaag, ziek gemeld', pad: '#/', stand: 'ziek' },
  // Doel afsluiten (stand afsluiten, de 10 km was gisteren en staat nog open): de rij op Vandaag, het doel op Ascend
  // met Afsluiten, en het blad met de tijd uit je log (docs/ontwerp/Doel afsluiten 2026-12-03.md).
  'vandaag-afsluiten': { titel: 'Vandaag, de wedstrijd van gisteren staat nog open', pad: '#/', stand: 'afsluiten' },
  'ascend-afsluiten': { titel: 'Ascend, de wedstrijd van gisteren staat nog open', pad: '#/ascend', stand: 'afsluiten' },
  'afsluiten-blad': { titel: 'Blad Doel afsluiten (vanaf Vandaag)', pad: '#/', stand: 'afsluiten', actie: (p) => tik(p, 'button[aria-label^="Voorbij: "]') },
  'week-ziek': { titel: 'Week, ziek gemeld', pad: '#/week', stand: 'ziek' },
  'vandaag-ziek-eerder': { titel: 'Vandaag, ziek sinds twee dagen', pad: '#/', stand: 'ziek-eerder' },
  'week-ziek-eerder': { titel: 'Week, ziek sinds twee dagen', pad: '#/week', stand: 'ziek-eerder' },
  // Een training die bleef liggen (stand concept, besluit 2026-11-15-concept-loopt-nog.md): Benen A van woensdag ligt als
  // concept in Forge. Het blad Training niet afgerond gaat bij het openen vanzelf open; Niet nu sluit het. De invariant
  // leest de pil, de rij in Week en de weekterugblik.
  'vandaag-concept': { titel: 'Vandaag met een training die bleef liggen (Benen A)', pad: '#/', stand: 'concept', actie: (p) => tik(p, '[role=dialog] button:has-text("Niet nu")') },
  'week-concept': { titel: 'Week met een training die bleef liggen (Benen A)', pad: '#/week', stand: 'concept', actie: (p) => tik(p, '[role=dialog] button:has-text("Niet nu")') },
  'weekterugblik-concept': { titel: 'Je week tot nu met een training die bleef liggen', pad: '#/week', stand: 'concept', actie: async (p) => { await tik(p, '[role=dialog] button:has-text("Niet nu")'); await tik(p, 'button:has-text("Je week tot nu")'); } },
  // Training afronden van gisteren (besluiten 2026-11-15-dag-van-afronden.md en 2026-11-15-dag-van-afronden-opnieuw-afvinken.md):
  // vrijdag 30 oktober 19:00 Benen A starten en de eerste werkset afvinken, dan zaterdag 31 oktober 08:00 (de vaste klok)
  // de app opnieuw openen. Het blad Training niet afgerond gaat vanzelf open; Afronden opent Training afronden. Gedaan op
  // heeft de knoppen vr 30 oktober (aan) en vandaag, als Chip (I-44).
  'forge-afronden-gisteren': { titel: 'Training afronden van gisteren (Benen A, blad in Forge)', pad: '#/week', klok: '2026-10-30T19:00:00+01:00', actie: async (p) => {
    await p.waitForTimeout(3000);
    await tik(p, 'button[data-sheet-from]:has-text("Benen A")');
    await tik(p, 'button:has-text("Training starten")');
    await tik(p, 'button[aria-label="Set 1 gedaan"]');
    await p.waitForTimeout(2000);
    await p.clock.setFixedTime(new Date(KLOK));
    await p.goto(BASE + '#/');
    await p.reload();
    await p.waitForSelector('[role=dialog] button:has-text("Afronden met")', { timeout: 25000 });
    await tik(p, '[role=dialog] button:has-text("Afronden met")');
    await p.waitForSelector('[role=dialog]:has-text("Training afronden")', { timeout: 15000 });
  } },
  // Zonder sportschool (stand zonder-sportschool, besluit 2026-11-15-week-telling-zonder-sportschool.md): een gemiste loop,
  // een vervallen sportschooltraining en een overgeslagen rij. De invariant leest de kaart, de dagrijen en de terugblik.
  'week-zonder-sportschool': { titel: 'Week, zonder sportschool sinds dinsdag', pad: '#/week', stand: 'zonder-sportschool' },
  'weekterugblik-zonder-sportschool': { titel: 'Je week tot nu, zonder sportschool sinds dinsdag', pad: '#/week', stand: 'zonder-sportschool', actie: (p) => tik(p, 'button:has-text("Je week tot nu")') },
  'ascend-vaardigheid': { titel: 'Ascend met een vaardigheid (Pull-Up)', pad: '#/ascend', stand: 'vaardigheid' },
  'ascend-algemeen': { titel: 'Ascend met Algemeen sterk met eigen gewicht', pad: '#/ascend', stand: 'algemeen' },
  // Het voorstel voor spieren voor de berg als eigen weergave in de weekterugblik (besluit 2026-11-12-je-week-tot-nu).
  'weekterugblik-voorstel': { titel: 'Je week tot nu, de weergave Voorstel (stand met een bergdoel)', pad: '#/week', stand: 'voorstel', actie: async (p) => { await tik(p, 'button:has-text("Je week tot nu")'); await tik(p, 'button:has-text("Voorstel")'); } },
  // Aangepast door ASCEND (besluit 2026-11-12-week-minimaal): de rij onder de dagen en het blad erachter, met twee
  // nagemaakte aanpassingen in deze week. De invariant leest het getal, de regels en de dagrijen met "aangepast".
  'week-aangepast': { titel: 'Week met twee aanpassingen door ASCEND', pad: '#/week', stand: 'aangepast' },
  'week-aangepast-blad': { titel: 'Blad Aangepast door ASCEND (Week)', pad: '#/week', stand: 'aangepast', actie: (p) => tik(p, 'button[data-sheet-from]:has-text("Aangepast door ASCEND")') },
  // Week minimaal, spoor 2 en 3: Let op met de volle week (een punt zonder knop, "volle dag" op de dubbele dagen), een
  // voorstel dat wacht als rij direct onder de dagen terwijl Let op het vak heeft, en een rustweek als rij met blad.
  'week-volle-week': { titel: 'Week met Let op: de volle week', pad: '#/week', stand: 'volle-week' },
  'week-voorstel-wacht': { titel: 'Week met Let op en een voorstel dat wacht', pad: '#/week', stand: 'voorstel-wacht' },
  'week-rustweek': { titel: 'Week in een rustweek', pad: '#/week', stand: 'rustweek' },
  'week-rustweek-blad': { titel: 'Blad Rustweek (Week)', pad: '#/week', stand: 'rustweek', actie: (p) => tik(p, 'button[data-sheet-from]:has-text("Rustweek")') },
  // Een tocht als hoofddoel die de migratie op hutten zette, start 15 maart 2027 (stand tocht, backlogpunt G): de
  // Reisplanner met Nu regelen en de vraag over hutten, de Paklijst van hut naar hut, en de doelkop op Ascend.
  'reis-tocht': { titel: 'Reisplanner bij een late start, tocht op hutten (stand tocht)', pad: '#/reis', stand: 'tocht' },
  'paklijst-tocht': { titel: 'Paklijst, tocht op hutten met vertrek in maart (stand tocht)', pad: '#/reis/paklijst', stand: 'tocht' },
  'ascend-tocht': { titel: 'Ascend met een tocht op hutten (stand tocht)', pad: '#/ascend', stand: 'tocht' },
  // Het blad Belangrijk advies bij het openen (I-157, I-164): zonder doel, de golven nog niet getoond. Het blad komt na
  // een korte rust (FIRST_SHEET_SETTLE_MS), dus de kaart wacht erop.
  'vandaag-belangrijk-advies': { titel: 'Vandaag met het blad Belangrijk advies (stand belangrijk-advies, zonder doel)', pad: '#/', stand: 'belangrijk-advies', actie: (p) => p.waitForSelector('[aria-labelledby="first-advice-title"]', { timeout: 8000 }).then(() => p.waitForTimeout(600)) },
  ...INSTELLINGEN,
};

// Van een regel van de kaart naar wat je op het scherm zoekt: de tekst van een knop, een kop, een kaart of gewone tekst.
export function zoekterm(regel) {
  const r = regel.trim();
  if (!r) return null;
  let m;
  if ((m = /^--- kaart (\d+) ---$/.exec(r))) return { kaart: Number(m[1]) };
  if ((m = /^\[(?:knop|link): (.*?)\](?: \(aria: (.*)\))?$/.exec(r))) return { tekst: m[1], aria: m[2] ?? m[1] };
  if ((m = /^\[label: (.*)\]$/.exec(r))) return { aria: m[1] };
  if ((m = /^\[veld: (.*?)(?: = .*)?\]$/.exec(r))) return { aria: m[1] };
  if (r === '[melding]') return { melding: true };
  if (/^\[(niet beschikbaar|console)/.test(r)) return null;
  if ((m = /^#{1,5} (.*)$/.exec(r))) return { tekst: m[1] };
  return { tekst: r };
}

// In de pagina: zet een rand om het kleinste element dat bij de zoekterm past en scrol ernaartoe.
function markeerInPagina(term) {
  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const kandidaten = [...document.querySelectorAll('body *')].filter((e) => !e.closest('nav') && e.getBoundingClientRect().height > 0);
  let doel = null;
  if (term.kaart) doel = [...document.querySelectorAll('.rounded-2xl')].filter((e) => !e.closest('button'))[term.kaart - 1] ?? null;
  else if (term.melding) doel = document.querySelector('[role=status],[role=alert]');
  else {
    const passend = (needle) => kandidaten.filter((e) => norm(e.textContent).includes(needle)).sort((a, b) => norm(a.textContent).length - norm(b.textContent).length)[0] ?? null;
    if (term.aria) doel = kandidaten.find((e) => norm(e.getAttribute('aria-label')) === term.aria) ?? null;
    if (!doel && term.tekst) doel = passend(norm(term.tekst)) ?? passend(norm(term.tekst).slice(0, 40));
  }
  if (!doel) return false;
  doel.style.outline = '3px solid var(--color-warning)';
  // Binnen het element: een rij in een kaart met overflow-hidden knipt een rand erbuiten af.
  doel.style.outlineOffset = '-3px';
  doel.scrollIntoView({ block: 'center' });
  return true;
}

// Een afdruk van de hele pagina. De app scrolt in een eigen container (main, of het blad), dus fullPage van
// Playwright ziet alleen het zichtbare deel. Daarom groeit het venster tot elke scrollcontainer zijn volle
// inhoud toont (een paar rondes, want een blad met een maximale hoogte in dvh groeit mee), dan de afdruk,
// dan terug naar de oude maat.
async function volleAfdruk(page, pad, markeer) {
  let gemarkeerd = false;
  if (markeer) gemarkeerd = await page.evaluate(markeerInPagina, markeer).catch(() => false);
  const oud = page.viewportSize();
  let hoogte = oud.height;
  for (let i = 0; i < 8; i++) {
    const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].map((e) => {
      const s = getComputedStyle(e);
      if (!/(auto|scroll)/.test(s.overflowY) || e.clientHeight === 0) return 0;
      return e.scrollHeight - e.clientHeight;
    })));
    if (extra <= 1 || hoogte >= 15000) break;
    hoogte = Math.min(15000, Math.ceil(hoogte + extra));
    await page.setViewportSize({ width: oud.width, height: hoogte });
    await page.waitForTimeout(400);
  }
  // De tabbalk en een open meldingsbalk staan vast onderaan en kunnen over het einde van de inhoud liggen (de
  // meldingsbalk klapt soms weer uit na het vergroten). Dan krijgt main een losse ruimte onderaan (geen padding:
  // React zet die opnieuw) en groeit het venster even hard mee, tot de laatste kaart erboven staat.
  for (let i = 0; i < 3; i++) {
    const tekort = await page.evaluate(() => {
      if ([...document.querySelectorAll('[role=dialog]')].some((d) => d.getBoundingClientRect().height > 0)) return 0;
      const scroller = [...document.querySelectorAll('main')].find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      if (!scroller) return 0;
      const top = [...document.querySelectorAll('body *')]
        .filter((e) => getComputedStyle(e).position === 'fixed' && !scroller.contains(e))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0 && r.height < innerHeight / 2 && r.bottom > innerHeight - 300)
        .reduce((t, r) => Math.min(t, r.top), innerHeight);
      const inhoud = [...scroller.children].filter((c) => !c.hasAttribute('data-kaart-ruimte')).map((c) => c.getBoundingClientRect().bottom);
      const onder = Math.max(0, ...inhoud);
      const nodig = Math.ceil(onder - top + 16);
      if (nodig <= 0) return 0;
      const ruimte = document.createElement('div');
      ruimte.setAttribute('data-kaart-ruimte', '');
      ruimte.style.height = `${nodig}px`;
      scroller.appendChild(ruimte);
      return nodig;
    });
    if (tekort <= 0 || hoogte >= 15000) break;
    hoogte = Math.min(15000, hoogte + tekort);
    await page.setViewportSize({ width: oud.width, height: hoogte });
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => { for (const e of document.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; });
  await page.screenshot({ path: pad, fullPage: true });
  await page.setViewportSize(oud);
  return gemarkeerd;
}

async function maakScherm(id, uitMap, fotoMap, markeer) {
  const s = SCHERMEN[id];
  const o = await open(390, { timezoneId: 'Europe/Amsterdam', locale: 'nl-NL', serviceWorkers: 'block', stand: s.stand });
  try {
    await o.page.clock.setFixedTime(new Date(s.klok ?? KLOK));
    // Feestdagen (src/integrations/publicHolidays.ts) nooit van het echte netwerk: een vaste lijst, zodat de kaart op
    // elke machine gelijk is, met en zonder verbinding.
    await o.page.route('https://date.nager.at/**', (r) => r.fulfill({ json: FEESTDAGEN }));
    await o.page.goto(BASE + s.pad);
    await o.page.waitForTimeout(WACHT);
    // Een zware tab (Stand) rendert onder de vertraagde processor later: wacht op echte inhoud.
    await o.page.waitForFunction(() => [...document.querySelectorAll('h1,h2,h3,button')].filter((e) => !e.closest('nav')).length > 2, null, { timeout: 25000 }).catch(() => {});
    let nota = '';
    if (s.actie) { try { await s.actie(o.page); } catch (e) { nota = `[niet beschikbaar: ${e.message}]\n\n`; } }
    const tekst = nota + await stabiel(o.page);
    // Breedte: past het scherm in het venster? Gemeten op 390 px en op de smalle telefoons 360 en 320 px. Alleen bij een
    // overschrijding komt er een regel bij (de invariant "geen scherm breder dan het venster" in invarianten.mjs leest
    // die), zodat een goed scherm niets verandert in de kaart.
    const meetBreedte = () => o.page.evaluate(() => {
      const w = innerWidth;
      const scroller = document.getElementById('app-scroll');
      const breedste = Math.max(document.documentElement.scrollWidth, scroller ? scroller.scrollWidth : 0);
      if (breedste <= w + 1) return null;
      const dader = [...document.querySelectorAll('body *')].filter((e) => !e.closest('nav') && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > w + 1)
        .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      return { breedste, w, dader: dader ? `${dader.tagName.toLowerCase()} "${(dader.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}" tot ${Math.round(dader.getBoundingClientRect().right)} px` : 'onbekend' };
    });
    // Mint: hoogstens één gevulde mint knop (de PrimaryButton) per scherm. Alleen bij meer dan één komt er een regel bij
    // (de invariant "hoogstens één gevulde mint knop per scherm" in invarianten.mjs leest die). Telt in het open blad
    // als er een blad open staat, anders op de hele pagina. De vulling lezen we uit het token, geen vaste kleur.
    const mint = await o.page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.background = 'var(--color-action-fill)';
      document.body.appendChild(probe);
      const vulling = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const zicht = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const blad = [...document.querySelectorAll('[role=dialog]')].filter(zicht).pop();
      return [...(blad || document.body).querySelectorAll('button')].filter((b) => zicht(b) && getComputedStyle(b).backgroundColor === vulling)
        .map((b) => (b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40));
    });
    if (process.env.KAART_MINT) console.log(`${id}: ${mint.length} gevulde mint knoppen ${JSON.stringify(mint)}`);
    const mintRegel = mint.length > 1 ? `\n[gevulde mint knoppen: ${mint.length}, ${mint.map((m) => `"${m}"`).join(', ')}]\n` : '';
    // Vandaag: hoogstens het afgesproken aantal kaarten boven de missie (engine/todayCards.ts#aboveMissionOverflow, dezelfde
    // regel). Telt elke zichtbare kaart die in de pagina voor de missie staat, behalve de lucht en een blad; een kaart
    // met data-today-safety (ziek gemeld, vroeg ziek zien) mag altijd en telt mee. Een kaart zonder data-today-card telt
    // als gewone kaart, zodat een kaart die buiten de rij om boven de missie komt ook opvalt. Alleen bij te veel komt er
    // een regel bij (de invariant "Hoogstens het afgesproken aantal kaarten boven de missie" in invarianten.mjs leest die).
    const boven = await o.page.evaluate(() => {
      const missie = document.querySelector('[data-today-mission]');
      if (!missie) return null;
      const limiet = missie.getAttribute('data-above-limit');
      const zicht = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.height > 0 && c.visibility !== 'hidden' && c.position !== 'fixed'; };
      const vakken = (e) => (getComputedStyle(e).display === 'contents' ? [...e.children].flatMap(vakken) : [e]);
      const kaarten = [];
      for (const e of missie.parentElement.children) {
        if (e === missie) break;
        if (e.classList.contains('sky-band')) continue;
        if (!vakken(e).some(zicht)) continue;
        kaarten.push({ id: e.getAttribute('data-today-card') || (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), veilig: e.hasAttribute('data-today-safety'), mag: e.hasAttribute('data-today-card') });
      }
      const veilig = kaarten.filter((k) => k.veilig).length;
      const gewoon = kaarten.length - veilig;
      const max = limiet === 'all' ? Infinity : Number(limiet) || 1;
      const teVeel = Math.max(0, gewoon - Math.max(0, max - veilig)) + kaarten.filter((k) => !k.mag).length;
      return teVeel > 0 ? { n: kaarten.length, limiet, ids: kaarten.map((k) => k.id) } : null;
    });
    // Vandaag: een melding heeft geen knop op het scherm, alleen de rij met het pijltje naar het blad (regel 6,
    // docs/beslissingen/2026-11-29-regel-6-drie-soorten.md). Telt in elke kaart met data-today-kind="melding" de zichtbare
    // knoppen zonder data-sheet-from; alleen bij een knop komt er een regel bij (de invariant "Een melding op Vandaag
    // heeft geen knop op het scherm" in invarianten.mjs leest die).
    const meldingKnop = await o.page.evaluate(() => {
      const zicht = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const uit = [];
      for (const m of document.querySelectorAll('[data-today-kind="melding"]')) {
        if (m.closest('[role=dialog]')) continue;
        const knoppen = [...m.querySelectorAll('button')].filter((b) => zicht(b) && !b.hasAttribute('data-sheet-from') && !b.closest('[role=dialog]'));
        if (knoppen.length) uit.push(`${m.getAttribute('data-today-card')}: ${knoppen.map((b) => `"${(b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`).join(', ')}`);
      }
      return uit;
    });
    const meldingRegel = meldingKnop.length ? `\n[melding met knop: ${meldingKnop.join('; ')}]\n` : '';
    const bovenRegel = boven ? `\n[boven de missie: ${boven.n} kaarten, hoogstens ${boven.limiet === 'all' ? 'alles' : boven.limiet}: ${boven.ids.join(', ')}]\n` : '';
    // Kopjes: hoogstens drie Eyebrows in beeld zonder scrollen, gemeten op 360 bij 640 (regel 2,
    // docs/beslissingen/2026-11-29-regel-2-kopjes-per-tab.md). Een Eyebrow herkennen we aan zijn vaste letterafstand
    // in hoofdletters; telt in het open blad als er een blad open staat, anders op de pagina zonder de tabbalk en zonder
    // het kopje in de lucht van de paginakop (dat hoort bij de titel). Alleen
    // bij meer dan drie komt er een regel bij (de invariant "Hoogstens drie kopjes boven de vouw" leest die).
    const hoogteNu = o.page.viewportSize().height;
    await o.page.setViewportSize({ width: 360, height: 640 });
    await o.page.waitForTimeout(500);
    const kopjes = await o.page.evaluate(() => {
      const zicht = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const blad = [...document.querySelectorAll('[role=dialog]')].filter(zicht).pop();
      return [...(blad || document.body).querySelectorAll('div,span,h2,h3,p')]
        .filter((e) => !e.closest('nav') && !e.closest('.sky-band') && e.className && typeof e.className === 'string' && e.className.includes('tracking-[0.08em]') && e.className.includes('uppercase'))
        .filter((e) => { if (!zicht(e)) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })
        .map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30));
    });
    const kopjesRegel = kopjes.length > 3 ? `\n[kopjes boven de vouw: ${kopjes.length}, ${kopjes.map((m) => `"${m}"`).join(', ')}]\n` : '';
    let breedteRegel = '';
    for (const breedte of [390, 360, 320]) {
      if (breedte !== 390) { await o.page.setViewportSize({ width: breedte, height: hoogteNu }); await o.page.waitForTimeout(500); }
      const breed = await meetBreedte();
      if (breed) breedteRegel += `\n[te breed: ${breed.breedste} px in een venster van ${breed.w} px, het verst: ${breed.dader}]\n`;
    }
    await o.page.setViewportSize({ width: 390, height: hoogteNu });
    await o.page.waitForTimeout(300);
    const fouten = o.errs.filter((e) => !/favicon|manifest|Service Worker/i.test(e)).map((e) => `[console: ${e.slice(0, 160)}]`);
    const md = `# ${s.titel}\n\nAdres: \`${s.pad}\`. Klok: ${s.klok ? klokTekst(s.klok) : '31 oktober 2026, 08:00'}. Breedte: 390 px.\n\n${tekst}${mintRegel}${bovenRegel}${meldingRegel}${kopjesRegel}${breedteRegel}${fouten.length ? '\n## Console\n\n' + [...new Set(fouten)].join('\n') + '\n' : ''}`;
    writeFileSync(join(uitMap, id + '.md'), md);
    if (fotoMap) return await volleAfdruk(o.page, join(fotoMap, id + '.png'), markeer);
    return false;
  } finally { await o.browser.close(); }
}

// Een poort die het besturingssysteem vrij geeft.
function vrijePoort() {
  return new Promise((ok, fout) => {
    const s = net.createServer();
    s.on('error', fout);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}

function poortOpen(p) {
  return new Promise((ok) => { const c = net.connect(p, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); });
}

async function dienstStart() {
  if (EXPLICIET && (await poortOpen(PORT))) { console.log(`LET OP: KAART_PORT=${PORT} staat gezet en daar draait al een server. Die wordt gebruikt zoals hij is, zonder bouwen; staat daar een oude build, dan vergelijkt de kaart een oude app.`); return () => {}; }
  const dist = mkdtempSync(join(tmpdir(), 'kaart-dist-'));
  console.log('Bouwen...');
  execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' });
  const pv = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60 && !(await poortOpen(PORT)); i++) await new Promise((r) => setTimeout(r, 500));
  // Alleen de eigen procesgroep stoppen (npx en vite), nooit op naam.
  return () => { try { process.kill(-pv.pid); } catch { pv.kill(); } rmSync(dist, { recursive: true, force: true }); };
}

function diff(a, b) {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const uit = []; let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) uit.push('- ' + a[i++]); else uit.push('+ ' + b[j++]); }
  while (i < n) uit.push('- ' + a[i++]);
  while (j < m) uit.push('+ ' + b[j++]);
  return uit;
}

const stop = await dienstStart();
let code = 0;
try {
  const t0 = Date.now();
  if (fotoScherm) {
    if (!SCHERMEN[fotoScherm]) { console.error(`Onbekend scherm. Kies uit: ${Object.keys(SCHERMEN).join(', ')}`); process.exit(3); }
    const tmp = mkdtempSync(join(tmpdir(), 'kaart-foto-'));
    const term = markeerTekst ? zoekterm(markeerTekst) : null;
    const gemarkeerd = await maakScherm(fotoScherm, tmp, process.env.LOOKOUT_SHOTS, term);
    console.log(`Foto: ${join(process.env.LOOKOUT_SHOTS, fotoScherm + '.png')}${term ? (gemarkeerd ? ' (gemarkeerd)' : ' (tekst niet gevonden)') : ''}`);
  } else {
    const uit = vergelijk ? mkdtempSync(join(tmpdir(), 'kaart-nieuw-')) : KAART;
    mkdirSync(uit, { recursive: true });
    for (const id of Object.keys(SCHERMEN)) await maakScherm(id, uit, null);
    if (!vergelijk) {
      for (const f of readdirSync(KAART)) if (f.endsWith('.md') && f !== 'README.md' && !SCHERMEN[f.slice(0, -3)]) rmSync(join(KAART, f));
      for (const id of Object.keys(SCHERMEN)) console.log(`${id}: ${readFileSync(join(KAART, id + '.md'), 'utf8').split('\n').length} regels`);
    } else {
      let verschil = 0;
      const gelijk = [];
      mkdirSync(process.env.LOOKOUT_SHOTS, { recursive: true });
      for (const id of Object.keys(SCHERMEN)) {
        const oud = existsSync(join(KAART, id + '.md')) ? readFileSync(join(KAART, id + '.md'), 'utf8').split('\n') : [];
        const nieuw = readFileSync(join(uit, id + '.md'), 'utf8').split('\n');
        const d = diff(oud, nieuw);
        if (d.length === 0) { gelijk.push(id); continue; }
        verschil++;
        // Alleen een gewijzigd scherm krijgt een afdruk: opnieuw openen, met een rand om de eerste nieuwe regel.
        const eerste = d.find((r) => r.startsWith('+ ') && zoekterm(r.slice(2)));
        const term = eerste ? zoekterm(eerste.slice(2)) : null;
        const fotos = mkdtempSync(join(tmpdir(), 'kaart-fotos-'));
        const gemarkeerd = await maakScherm(id, mkdtempSync(join(tmpdir(), 'kaart-weg-')), fotos, term);
        const foto = join(process.env.LOOKOUT_SHOTS, `kaart-${id}.png`);
        copyFileSync(join(fotos, id + '.png'), foto);
        console.log(`${id}: ${d.length} gewijzigde regels (foto: ${foto}${gemarkeerd ? `, rand om "${eerste.slice(2, 62)}"` : ''})`);
        const max = details ? 60 : 8;
        for (const r of d.slice(0, max)) console.log('  ' + r);
        if (d.length > max) console.log(`  ... en nog ${d.length - max} regels${details ? '' : ' (alles: --details)'}`);
      }
      if (gelijk.length) console.log(`Gelijk: ${gelijk.length} schermen${details ? ` (${gelijk.join(', ')})` : ''}.`);
      if (verschil) code = 1;
      else console.log('Geen verschil met docs/app-kaart/.');
    }
    const schendingen = controleer(vergelijk ? uit : KAART);
    if (schendingen.length) { meld(schendingen); code = 2; } else console.log('Invarianten: geen schendingen.');
  }
  console.log(`Klaar in ${Math.round((Date.now() - t0) / 1000)} s.`);
} finally { stop(); }
process.exit(code);
