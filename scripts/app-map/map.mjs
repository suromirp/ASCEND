// Text map of the app (docs/app-map/README.md). Usage: node scripts/app-map/map.mjs [--compare [--details]]
// [--capture <screen> [--mark "<text>"]]. Without flags it rebuilds docs/app-map/; --compare exits 0 equal,
// 1 different, and marks each changed screen in a capture. A capture shows the whole page (fullCapture).
// Exit 2: an invariant is broken (invariants.mjs).
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { check, report } from './invariants.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAP = join(ROOT, 'docs', 'app-map');
const args = process.argv.slice(2);
const compare = args.includes('--compare');
// Short by default: equal screens one line, 8 lines per difference. --details shows up to 60.
const details = args.includes('--details');
const captureAt = args.indexOf('--capture');
const captureScreen = captureAt >= 0 ? args[captureAt + 1] : null;
const markAt = args.indexOf('--mark');
const markText = markAt >= 0 ? args[markAt + 1] : null;

// Without APP_MAP_PORT it always builds and picks a free port, so it never compares someone else's stale build. Only
// with APP_MAP_PORT may it reuse a running server.
const EXPLICIT = process.env.APP_MAP_PORT !== undefined;
const PORT = EXPLICIT ? Number(process.env.APP_MAP_PORT) : await freePort();
process.env.LOOKOUT_PORT = String(PORT);
process.env.LOOKOUT_SHOTS ??= join(ROOT, 'shots');
const { open, BASE } = await import('../../.claude/skills/lookout/kit/lib.mjs');

const CLOCK = '2026-10-31T08:00:00+01:00';
// The public holidays the map gets, in the form of Nager.Date (only global and Public count).
const PUBLIC_HOLIDAYS = [
  { date: '2026-12-25', localName: 'Eerste Kerstdag', name: 'Christmas Day', countryCode: 'NL', global: true, types: ['Public'] },
  { date: '2026-12-26', localName: 'Tweede Kerstdag', name: "St. Stephen's Day", countryCode: 'NL', global: true, types: ['Public'] },
];
// The clock of a screen with its own clock, as in the heading.
const clockText = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ');
const WAIT = 3000;
// How long a screen may still say "Bezig…" before it is read. Longer than any source limit in the app
// (components/settings/settingsFactsParts.ts).
const SETTLE_LIMIT = 15000;
// Screens open at the same time. Most of a screen is waiting, so a few at once save time without starving the
// throttled processor.
const WORKERS = Math.max(1, Number(process.env.APP_MAP_WORKERS) || Math.min(3, availableParallelism() - 1));

// One in-page function that writes the page (or open sheet) to Markdown.
function readPage() {
  const lines = [];
  let line = '';
  const flush = () => { const t = line.replace(/\s+/g, ' ').trim(); if (t) lines.push(t); line = ''; };
  const visible = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getAttribute('aria-hidden') !== 'true'; };
  const isCard = (e) => e.classList && e.classList.contains('rounded-2xl') && !e.closest('button');
  let cardNumber = 0;
  const walk = (n) => {
    if (n.nodeType === 3) { line += n.textContent; return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'canvas', 'nav', 'noscript'].includes(tag)) return;
    if (!visible(n)) return;
    const aria = (n.getAttribute('aria-label') || '').trim();
    if (tag === 'button' || tag === 'a' || n.getAttribute('role') === 'button') {
      flush();
      const t = n.textContent.replace(/\s+/g, ' ').trim();
      const name = t || aria;
      if (name) lines.push(`[${tag === 'a' ? 'link' : 'button'}: ${name}]` + (t && aria && aria !== t ? ` (aria: ${aria})` : ''));
      return;
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      flush();
      lines.push(`[field: ${aria || n.getAttribute('placeholder') || n.getAttribute('type') || tag}${n.value ? ' = ' + n.value : ''}]`);
      return;
    }
    if (/^h[1-4]$/.test(tag)) { flush(); lines.push('#'.repeat(Math.min(Number(tag[1]) + 1, 5)) + ' ' + n.textContent.replace(/\s+/g, ' ').trim()); return; }
    const block = getComputedStyle(n).display !== 'inline';
    if (isCard(n)) { flush(); cardNumber++; lines.push('', `--- card ${cardNumber} ---`); }
    else if (block) flush();
    if (aria && n.getAttribute('role') && n.getAttribute('role') !== 'dialog') lines.push(`[label: ${aria}]`);
    if (n.getAttribute('role') === 'status' || n.getAttribute('role') === 'alert') { flush(); lines.push('[notice]'); }
    for (const c of n.childNodes) walk(c);
    if (block) flush();
  };
  const dlg = [...document.querySelectorAll('[role=dialog]')].filter(visible).pop();
  walk(dlg || document.body);
  flush();
  return lines.join('\n');
}

export function normalize(t) {
  return t
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, '<id>')
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?\b/g, '<timestamp>')
    .replace(/\b\d{13}\b/g, '<timestamp>')
    // The space the browser grants and the state uses depends on the machine's disk.
    .replace(/(Van de )[\d.,]+ [KMGT]?B( die ASCEND mag gebruiken\n)[\d.,]+ [KMGT]?B/g, '$1<room>$2<used>')
    .replace(/Versie \d{1,2} \w+, \d{2}:\d{2}/g, 'Versie <build time>')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n').map((l) => l.trimEnd()).join('\n').trim() + '\n';
}

// Text that stays the same is not yet the end state: a row reads "Bezig…" until its source is in, and under load
// that takes longer than two reads. After the limit the screen is read as it is, so a row that hangs still differs.
async function stableText(page) {
  await page.waitForFunction(() => !/\bBezig\b/.test(document.body.innerText), null, { timeout: SETTLE_LIMIT }).catch(() => {});
  let previous = null;
  for (let i = 0; i < 6; i++) {
    const now = normalize(await page.evaluate(readPage));
    if (now === previous) return now;
    previous = now;
    await page.waitForTimeout(700);
  }
  return previous;
}

// The Briefing with another way chosen: through the row "where do you do this training" of the start screen, which
// then closes.
async function briefingWith(page, training, way) {
  await tap(page, `button[data-sheet-from]:has-text("${training}")`);
  await tap(page, '[role=dialog] button:has-text("Briefing")');
  if (!way) return;
  // Behind the three dots, which are there for every way; the place on the map has the same words.
  await tap(page, '[data-briefing] button[aria-label="Meer keuzes"]');
  await tap(page, '[role=dialog]:not([data-briefing]) button:has-text("Kies waar je traint")');
  const tile = page.locator(`[data-ways] button[aria-label="${way}"], [data-ways] button[aria-label="${way}, advies"]`).first();
  if (!(await tile.count())) throw new Error('way not found in the start screen: ' + way);
  await tile.scrollIntoViewIfNeeded();
  await tile.tap();
  await page.waitForTimeout(1200);
  // Indoors the screen closes with its main button, outdoors with the way back.
  const done = page.locator('[role=dialog] button:has-text("Klaar")').last();
  if (await done.count()) await done.tap();
  else await page.locator('[role=dialog] button:has-text("Terug")').last().tap();
  await page.waitForTimeout(1200);
}

// A part of a screen can come after the first text of it, so a tap waits for its button.
async function tap(page, sel) {
  const l = page.locator(sel).first();
  await l.waitFor({ state: 'attached', timeout: SETTLE_LIMIT }).catch(() => { throw new Error('not found: ' + sel); });
  await l.scrollIntoViewIfNeeded();
  await l.tap();
  await page.waitForTimeout(1200);
}

// Logbook, the easy run (6 km, with watch detail), then "Loop in detail" on the screen after that training.
async function openRunInDetail(page) {
  await tap(page, 'button:has-text("Rustige duurloop"):has-text("23")');
  await tap(page, 'button:has-text("Loop in detail")');
  await page.waitForTimeout(1500);
}

// The story at the end of a strength block, a number of pages further.
async function blockEndPages(page, n) {
  await tap(page, 'button:has-text("Je blok is klaar")');
  for (let i = 0; i < n; i++) await tap(page, '[role=dialog] button:text-matches("^(Verder|Kies je volgende blok)$")');
}

// Open a settings row: tap left on the title, since the InfoButton lies over the right.
async function openRow(page, id) {
  const l = page.locator(`[data-row="${id}"] .st-hit`).first();
  if (!(await l.count())) throw new Error('not found: row ' + id);
  await l.scrollIntoViewIfNeeded();
  await l.tap({ position: { x: 24, y: 18 } });
  await page.waitForTimeout(1200);
}

// The settings screens: every group page, advanced page and sheet of a row with several choices. Data is a screen
// of its own above. Four sheets cannot be opened with any made-up state and are absent.
const GROUPS = { planning: 'Mijn week', doel: 'Mijn doel', forge: 'Kracht', lichaam: 'Lijf en horloge', app: 'De app', 'laat-zien': 'Laat zien en vraagt', gidsen: 'Gidsen en kennis' };
const ADVANCED = ['planning', 'forge', 'lichaam', 'app'];
const SHEETS = [
  ['planning', 'bundel-dagen'], ['planning', 'meerdere'], ['planning', 'bundel-sporten-tellen'], ['planning', 'ambitie'], ['planning', 'lichterbenen'], ['planning', 'bundel-testloop'],
  ['planning/geavanceerd', 'bundel-niet-doorgegaan'], ['planning/geavanceerd', 'bundel-slepen'],
  ['doel', 'bundel-zonder-doel', 'no-goal'],
  ['forge', 'bundel-weergave'], ['forge', 'bundel-rusttimer'], ['forge', 'bundel-sportschool'],
  ['forge/geavanceerd', 'forge-tijdsgrens'], ['forge/geavanceerd', 'bundel-rekenmodel'], ['forge/geavanceerd', 'bundel-invullen'],
  ['lichaam', 'lichaamsgewicht'], ['lichaam', 'bundel-wat'], ['lichaam', 'bundel-signalen'],
  ['laat-zien', 'kaarten'], ['app', 'bundel-meldingen'], ['app', 'weerplaats'], ['app', 'bundel-weer'], ['app', 'lucht'], ['app', 'bundel-gevoel'],
  ['app', 'toestemmingen'], ['app', 'auto-backup'],
  ['app/geavanceerd', 'bundel-momenten'], ['app/geavanceerd', 'bundel-onderhoud'],
];
// The English word for a group or row of the settings in the name of its screen; the id itself is Dutch and stays.
const SETTING_WORDS = {
  doel: 'goal', lichaam: 'body', 'laat-zien': 'shows', gidsen: 'guides', ambitie: 'ambition', kaarten: 'cards', lichaamsgewicht: 'body-weight', lichterbenen: 'lighter-legs',
  lucht: 'sky', meerdere: 'several', toestemmingen: 'permissions', weerplaats: 'weather-place', 'forge-tijdsgrens': 'forge-time-limit', 'bundel-dagen': 'bundle-days',
  'bundel-gevoel': 'bundle-feeling', 'bundel-invullen': 'bundle-filling-in', 'bundel-meldingen': 'bundle-notices', 'bundel-momenten': 'bundle-moments', 'bundel-niet-doorgegaan': 'bundle-missed',
  'bundel-onderhoud': 'bundle-maintenance', 'bundel-rekenmodel': 'bundle-model', 'bundel-rusttimer': 'bundle-rest-timer', 'bundel-signalen': 'bundle-signals', 'bundel-slepen': 'bundle-dragging',
  'bundel-sporten-tellen': 'bundle-sports-count', 'bundel-sportschool': 'bundle-gym', 'bundel-testloop': 'bundle-test-run', 'bundel-wat': 'bundle-what', 'bundel-weer': 'bundle-weather',
  'bundel-weergave': 'bundle-display', 'bundel-zonder-doel': 'bundle-no-goal',
};
const word = (id) => SETTING_WORDS[id] ?? id;
const SETTINGS = Object.fromEntries([
  ...Object.entries(GROUPS).map(([g, t]) => [`settings-${word(g)}`, { title: `Instellingen: ${t}`, path: `#/more/${g}` }]),
  ...ADVANCED.map((g) => [`settings-${word(g)}-advanced`, { title: `Instellingen: ${GROUPS[g]}, Fijn afstellen`, path: `#/more/${g}/geavanceerd` }]),
  ...SHEETS.map(([path, id, state]) => [`settings-sheet-${word(id)}`, { title: `Instellingen: sheet ${id} (${GROUPS[path.split('/')[0]]}${path.includes('/') ? ', Fijn afstellen' : ''}${state ? `, state ${state}` : ''})`, path: `#/more/${path}`, ...(state ? { state } : {}), action: (p) => openRow(p, id) }]),
]);

const SCREENS = {
  today: { title: 'Vandaag', path: '#/' },
  week: { title: 'Week', path: '#/week' },
  standing: { title: 'Stand', path: '#/stand' },
  // The screens behind "Je stand".
  'standing-numbers': { title: 'Stand: Al je cijfers', path: '#/stand/alles' },
  'standing-numbers-no-goal': { title: 'Stand: Al je cijfers without a goal', path: '#/stand/alles', state: 'no-goal' },
  'standing-trek': { title: 'Stand toward a trek', path: '#/stand', state: 'trek' },
  'standing-beginner': { title: 'Stand of a beginner before the first training', path: '#/stand', state: 'beginner-race' },
  'standing-legs': { title: 'Stand: Benen', path: '#/stand/benen' },
  'standing-load': { title: 'Stand: Belasting', path: '#/stand/belasting' },
  'standing-rhythm': { title: 'Stand: Ritme', path: '#/stand/ritme' },
  'standing-running': { title: 'Stand: Lopen', path: '#/stand/lopen' },
  'standing-influence': { title: 'Stand: Wat speelde er', path: '#/stand/invloed' },
  // "Slaap": row and screen show something only with watch sleep, so in the state with watch data.
  'standing-watch': { title: 'Stand: Al je cijfers with watch data (row Slaap)', path: '#/stand/alles', state: 'watch' },
  'standing-sleep': { title: 'Stand: Slaap', path: '#/stand/slaap', state: 'watch' },
  ascend: { title: 'Ascend', path: '#/ascend' },
  logbook: { title: 'Logboek', path: '#/history' },
  // A month with only a recovery walk: the heading names recovery with the minutes.
  'logbook-recovery': { title: 'Logboek with only recovery in the month', path: '#/history', state: 'recovery', clock: '2026-11-02T08:00:00+01:00' },
  settings: { title: 'Instellingen (overview)', path: '#/more' },
  'week-review': { title: 'Je week tot nu (sheet in Week)', path: '#/week', action: (p) => tap(p, 'button:has-text("Je week tot nu")') },
  // With a race ahead the row is the road to it, which opens the same year view.
  'year-view': { title: 'Jaaroverzicht (in Week)', path: '#/week', action: (p) => tap(p, 'button:has-text("Jaaroverzicht"), button:has-text("Weg naar je wedstrijd")') },
  // A day later, so a running training is on Vandaag: the mission card with "Gedaan" and the route row.
  'today-run': { title: 'Vandaag with a running training (Lange duurloop)', path: '#/', clock: '2026-11-01T08:00:00+01:00' },
  // The evening before: 20:30, after 20:00. The long run is tomorrow and the card under the mission names it. No
  // network, so no weather line.
  'today-evening': { title: 'Vandaag at 20:30, the evening before (tomorrow the Lange duurloop)', path: '#/', clock: '2026-10-31T20:30:00+01:00' },
  // Forge: leg day A from Week after "Training starten". Each exercise shows its role; the clock is not running yet.
  forge: { title: 'Forge with Benen A (sheet in Week, Training starten)', path: '#/week', action: async (p) => { await tap(p, 'button[data-sheet-from]:has-text("Benen A")'); await tap(p, 'button:has-text("Training starten")'); } },
  // "Oefening erbij" in a running training: the button under the last exercise opens the search sheet.
  'forge-add-exercise': { title: 'Forge: sheet Oefening erbij (Benen A)', path: '#/week', action: async (p) => { await tap(p, 'button[data-sheet-from]:has-text("Benen A")'); await tap(p, 'button:has-text("Training starten")'); await tap(p, '[data-testid="forge-oefening-erbij"]'); } },
  'training-sheet': { title: 'Sheet of a planned training (Week)', path: '#/week', action: (p) => tap(p, 'button[data-sheet-from]:has-text("Lange duurloop")') },
  // The Briefing of tomorrow's long run from the sheet in Week: zone, talk test, duration and watch once each.
  briefing: { title: 'Briefing of the Lange duurloop (sheet in Week)', path: '#/week', action: async (p) => { await tap(p, 'button[data-sheet-from]:has-text("Lange duurloop")'); await tap(p, '[role=dialog] button:has-text("Briefing")'); } },
  // The Briefing per way: hill intervals on the hill, on an inclined treadmill and on the StairMaster, and the long
  // run on the treadmill.
  'briefing-hill': { title: 'Briefing of the Heuvelintervallen, on the hill', path: '#/week', state: 'hill', action: (p) => briefingWith(p, 'Heuvelintervallen') },
  'briefing-treadmill-incline': { title: 'Briefing of the Heuvelintervallen, treadmill on an incline', path: '#/week', state: 'hill', action: (p) => briefingWith(p, 'Heuvelintervallen', 'Hardlopen, loopband op helling') },
  'briefing-stairmaster': { title: 'Briefing of the Heuvelintervallen, StairMaster', path: '#/week', state: 'hill', action: (p) => briefingWith(p, 'Heuvelintervallen', 'Traplopen, StairMaster') },
  'briefing-treadmill': { title: 'Briefing of the Lange duurloop, on the treadmill', path: '#/week', action: (p) => briefingWith(p, 'Lange duurloop', 'Hardlopen, loopband') },
  // The storage rows come asynchronously from storage.estimate: wait for them.
  data: { title: 'Instellingen: De app, Opslag en kopieën', path: '#/more/app', action: async (p) => { await openRow(p, 'bundel-opslag'); await p.waitForFunction(() => /die ASCEND mag gebruiken/.test(document.body.innerText) && /Ruimte van reeksen, /.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}); } },
  'data-fields': { title: 'Datavelden for your watch (Zone 2, advice)', path: '#/horloge/datavelden' },
  body: { title: 'Lichaam', path: '#/lichaam' },
  'body-spot': { title: 'Lichaam: one spot (right knee)', path: '#/lichaam/knie-r' },
  // The states with watch data, a holiday, no goal and reported sick.
  'today-watch': { title: 'Vandaag with watch data (morning card)', path: '#/', state: 'watch' },
  'run-in-detail': { title: 'Run in detail (state with watch data)', path: '#/history', state: 'watch', action: openRunInDetail },
  'today-holiday': { title: 'Vandaag with a holiday in the coming two weeks', path: '#/', state: 'holiday' },
  'week-holiday': { title: 'Week with a holiday', path: '#/week', state: 'holiday' },
  'today-no-goal': { title: 'Vandaag without a goal (Fit blijven)', path: '#/', state: 'no-goal' },
  'week-no-goal': { title: 'Week without a goal (Fit blijven)', path: '#/week', state: 'no-goal' },
  'ascend-no-goal': { title: 'Ascend without a goal (Fit blijven)', path: '#/ascend', state: 'no-goal' },
  'standing-no-goal': { title: 'Stand without a goal (Fit blijven)', path: '#/stand', state: 'no-goal' },
  'standing-rhythm-no-goal': { title: 'Stand: Ritme without a goal (Fit blijven)', path: '#/stand/ritme', state: 'no-goal' },
  // No goal, "Rustig aan", strength off: the "Je week" card, its sheet, "Zonder doel" and "Weekbudget". The invariant:
  // the word strength does not appear there.
  'ascend-no-strength': { title: 'Ascend without a goal, Rustig aan, strength off', path: '#/ascend', state: 'no-strength' },
  'ascend-your-week-no-strength': { title: 'Sheet Je week (Ascend), strength off', path: '#/ascend', state: 'no-strength', action: (p) => tap(p, 'button[aria-label="Je week bekijken"]') },
  // Without a strength block or outside program the block row is absent with strength off.
  'ascend-no-strength-no-block': { title: 'Ascend without a goal, strength off, without a strength block', path: '#/ascend', state: 'no-strength-no-block' },
  // The block sheet from the strength row on Ascend: the fact line is the row's.
  'ascend-strength-block': { title: 'Sheet Krachtblok (Ascend)', path: '#/ascend', action: (p) => tap(p, 'button:has(span:text-is("Kracht"))') },
  'block-done': { title: 'Je blok is klaar, the first page (from Forge)', path: '#/forge', state: 'block-done', action: (p) => tap(p, 'button:has-text("Je blok is klaar")') },
  'block-done-emphasis': { title: 'Je blok is klaar, the page of your emphasis', path: '#/forge', state: 'block-done', action: (p) => blockEndPages(p, 1) },
  'block-done-others': { title: 'Je blok is klaar, your other exercises', path: '#/forge', state: 'block-done', action: (p) => blockEndPages(p, 2) },
  'block-done-reached': { title: 'Je blok is klaar, the milestones', path: '#/forge', state: 'block-done', action: (p) => blockEndPages(p, 3) },
  'block-done-next': { title: 'Je blok is klaar, the choice of the next block', path: '#/forge', state: 'block-done', action: (p) => blockEndPages(p, 4) },
  'block-done-shoulders': { title: 'Je blok is klaar, another emphasis and what changes', path: '#/forge', state: 'block-done', action: async (p) => { await blockEndPages(p, 4); await tap(p, '[role=dialog] button[aria-pressed]:has-text("Schouders")'); } },
  // The strength block page: the screen and "Klaar" say the same fact line as the row.
  'strength-block': { title: 'Krachtblok, the screen with the ready proposal', path: '#/forge/krachtblok' },
  'strength-block-done': { title: 'Krachtblok, Klaar', path: '#/forge/krachtblok/klaar' },
  'standing-no-strength': { title: 'Stand without a goal, Rustig aan, strength off', path: '#/stand', state: 'no-strength' },
  'settings-goal-no-strength': { title: 'Instellingen: Doel en tochten, strength off', path: '#/more/doel', state: 'no-strength' },
  'settings-sheet-bundle-no-goal-no-strength': { title: 'Instellingen: sheet bundel-zonder-doel (Doel en tochten, state no-strength)', path: '#/more/doel', state: 'no-strength', action: (p) => openRow(p, 'bundel-zonder-doel') },
  'settings-sheet-week-budget-no-strength': { title: 'Instellingen: sheet Weekbudget (Doel en tochten, state no-strength)', path: '#/more/doel', state: 'no-strength', action: async (p) => { await openRow(p, 'bundel-zonder-doel'); await openRow(p, 'weekbudget'); } },
  'standing-holiday': { title: 'Stand with a holiday', path: '#/stand', state: 'holiday' },
  'standing-sick': { title: 'Stand, reported sick', path: '#/stand', state: 'sick' },
  'today-sick': { title: 'Vandaag, reported sick', path: '#/', state: 'sick' },
  // Closing a goal (yesterday's 10 km still open): the row on Vandaag, the goal on Ascend with "Afsluiten", and the
  // sheet with your log time.
  'today-closing': { title: "Vandaag, yesterday's race is still open", path: '#/', state: 'closing' },
  'ascend-closing': { title: "Ascend, yesterday's race is still open", path: '#/ascend', state: 'closing' },
  'running-goal': { title: 'A new running goal (Ascend), the question about regular training answered with yes', path: '#/ascend', action: async (p) => { await tap(p, 'button[aria-label="Doel toevoegen"]'); await tap(p, '[aria-label="Soort doel"] button:has-text("Van 5 km")'); await tap(p, '[role=dialog] button:has-text("elke week")'); await p.waitForSelector('[aria-busy=false] [role=img]'); } },
  'running-goal-change': { title: 'Changing a running goal (Ascend), state with a beginner', path: '#/ascend', state: 'beginner-race', action: async (p) => { await tap(p, 'button:has-text("10 kilometer")'); await tap(p, 'button[aria-label="Meer voor dit doel"]'); await tap(p, '[role=dialog] button:has-text("Doel aanpassen")'); await p.waitForSelector('[aria-busy=false] [role=img]'); } },
  'trek-goal': { title: 'A new trek (Ascend), the question about regular training answered with yes', path: '#/ascend', action: async (p) => { await tap(p, 'button[aria-label="Doel toevoegen"]'); await tap(p, '[aria-label="Soort doel"] button:has-text("Trektocht")'); await tap(p, '[role=dialog] button:has-text("elke week")'); await p.waitForSelector('[role=dialog] [aria-busy=false]', { state: 'attached' }); await tap(p, '[role=dialog] button:has-text("Alles over je tocht")'); await p.waitForSelector('[aria-busy=false] ~ div [role=img]'); } },
  'trek-goal-change': { title: 'Changing a trek that has no route yet (Ascend, state trek)', path: '#/ascend', state: 'trek', action: async (p) => { await tap(p, 'button[aria-label="Lange tocht, alles over dit doel"]'); await tap(p, 'button[aria-label="Meer voor dit doel"]'); await tap(p, '[role=dialog] button:has-text("Doel aanpassen")'); await p.waitForSelector('[role=dialog] [aria-busy=false]', { state: 'attached' }); await tap(p, '[role=dialog] button:has-text("Alles over je tocht")'); await p.waitForSelector('[aria-busy=false] ~ div [role=img]'); } },
  // "Sterker worden": without a training the list knows it asks nothing; with them it shows your next steps.
  'stronger-goal': { title: 'A new goal Sterker worden (Ascend), no training with a weight from the list yet', path: '#/ascend', action: async (p) => { await tap(p, 'button[aria-label="Doel toevoegen"]'); await tap(p, '[aria-label="Soort doel"] button:has-text("Sterker worden")'); await p.waitForSelector('[role=dialog] [aria-busy=false]', { state: 'attached' }); } },
  'stronger-goal-steps': { title: 'A new goal Sterker worden (Ascend), state with a finished strength block', path: '#/ascend', state: 'block-done', action: async (p) => { await tap(p, 'button[aria-label="Doel toevoegen"]'); await tap(p, '[aria-label="Soort doel"] button:has-text("Sterker worden")'); await p.waitForSelector('[role=dialog] [aria-busy=false]', { state: 'attached' }); } },
  'closing-sheet': { title: 'Sheet Doel afsluiten (from Vandaag)', path: '#/', state: 'closing', action: (p) => tap(p, 'button[aria-label^="Voorbij: "]') },
  'week-sick': { title: 'Week, reported sick', path: '#/week', state: 'sick' },
  'today-sick-earlier': { title: 'Vandaag, sick for two days', path: '#/', state: 'sick-earlier' },
  'week-sick-earlier': { title: 'Week, sick for two days', path: '#/week', state: 'sick-earlier' },
  // A training left behind (state draft): Wednesday's leg day is a draft in Forge. The sheet opens by itself,
  // "Niet nu" closes it. The invariant reads pill, row and review.
  'today-draft': { title: 'Vandaag with a training left unfinished (Benen A)', path: '#/', state: 'draft', action: (p) => tap(p, '[role=dialog] button:has-text("Niet nu")') },
  'week-draft': { title: 'Week with a training left unfinished (Benen A)', path: '#/week', state: 'draft', action: (p) => tap(p, '[role=dialog] button:has-text("Niet nu")') },
  'week-review-draft': { title: 'Je week tot nu with a training left unfinished', path: '#/week', state: 'draft', action: async (p) => { await tap(p, '[role=dialog] button:has-text("Niet nu")'); await tap(p, 'button:has-text("Je week tot nu")'); } },
  // Finishing yesterday's training: start leg day A Friday 19:00 and tick the first set, reopen Saturday 08:00. The
  // sheet opens; "Afronden" opens finishing with yesterday and today as chips.
  'forge-finish-yesterday': { title: "Finishing yesterday's training (Benen A, sheet in Forge)", path: '#/week', clock: '2026-10-30T19:00:00+01:00', action: async (p) => {
    await p.waitForTimeout(3000);
    await tap(p, 'button[data-sheet-from]:has-text("Benen A")');
    await tap(p, 'button:has-text("Training starten")');
    await tap(p, 'button[aria-label="Set 1 gedaan"]');
    await p.waitForTimeout(2000);
    await p.clock.setFixedTime(new Date(CLOCK));
    await p.goto(BASE + '#/');
    await p.reload();
    await p.waitForSelector('[role=dialog] button:has-text("Afronden met")', { timeout: 25000 });
    await tap(p, '[role=dialog] button:has-text("Afronden met")');
    await p.waitForSelector('[role=dialog]:has-text("Training afronden")', { timeout: 15000 });
  } },
  // Without a gym: a missed run, a lapsed gym training and a skipped row. The invariant reads card, rows and review.
  // The week shows the lengths of now until the kept ones are read; a missed training from before them then has none.
  'week-no-gym': { title: 'Week, without a gym since Tuesday', path: '#/week', state: 'no-gym', action: (p) => p.waitForFunction(() => /Testloop 5 km/.test(document.body.textContent) && !/ min· gemist/.test(document.body.textContent), null, { timeout: SETTLE_LIMIT }).catch(() => {}) },
  'week-review-no-gym': { title: 'Je week tot nu, without a gym since Tuesday', path: '#/week', state: 'no-gym', action: (p) => tap(p, 'button:has-text("Je week tot nu")') },
  'ascend-skill': { title: 'Ascend with a skill (Pull-Up)', path: '#/ascend', state: 'skill' },
  'ascend-general': { title: 'Ascend with Algemeen sterk met eigen gewicht', path: '#/ascend', state: 'general' },
  // The mountain muscles proposal as its own view in the week review.
  'week-review-proposal': { title: 'Je week tot nu, the view Voorstel (state with a mountain goal)', path: '#/week', state: 'proposal', action: async (p) => { await tap(p, 'button:has-text("Je week tot nu")'); await tap(p, 'button:has-text("Voorstel")'); } },
  // The "Aangepast" row and sheet with two made-up adjustments this week.
  'week-adjusted': { title: 'Week with two adjustments by ASCEND', path: '#/week', state: 'adjusted' },
  'week-adjusted-sheet': { title: 'Sheet Aangepast door ASCEND (Week)', path: '#/week', state: 'adjusted', action: (p) => tap(p, 'button[data-sheet-from]:has-text("Aangepast door ASCEND")') },
  // "Let op" with a full week, a waiting proposal as a row under the days, and a rest week.
  'week-full-week': { title: 'Week with Let op: the full week', path: '#/week', state: 'full-week' },
  'week-proposal-waiting': { title: 'Week with Let op and a waiting proposal', path: '#/week', state: 'proposal-waiting' },
  'week-rest-week': { title: 'Week in a rest week', path: '#/week', state: 'rest-week' },
  'week-rest-week-sheet': { title: 'Sheet Rustweek (Week)', path: '#/week', state: 'rest-week', action: (p) => tap(p, 'button[data-sheet-from]:has-text("Rustweek")') },
  // A trek moved to huts by migration, starting later: the planner with "Nu regelen" and the question about huts, the
  // packing list and the goal head on Ascend.
  'journey-trek': { title: 'Reisplanner at a late start, hut-to-hut trek (state trek)', path: '#/reis', state: 'trek' },
  'packing-list-trek': { title: 'Paklijst, hut-to-hut trek leaving in March (state trek)', path: '#/reis/paklijst', state: 'trek' },
  'stages-trek': { title: 'Etappes of a trek that is not the GR5 (state trek)', path: '#/etappes', state: 'trek' },
  'on-the-way-trek': { title: 'Alleen onderweg on a trek that is not the GR5 (state trek)', path: '#/onderweg', state: 'trek' },
  'ascend-trek': { title: 'Ascend with a hut-to-hut trek (state trek)', path: '#/ascend', state: 'trek' },
  // The important-advice sheet on opening: without a goal, waves not yet shown. It comes after a short pause, so the
  // map waits for it.
  'today-important-advice': { title: 'Vandaag with the sheet Belangrijk advies (state important-advice, without goal)', path: '#/', state: 'important-advice', action: (p) => p.waitForSelector('[aria-labelledby="first-advice-title"]', { timeout: 8000 }).then(() => p.waitForTimeout(600)) },
  ...SETTINGS,
};

// From a map line to what you look for on screen: a button, heading, card or plain text.
export function searchTerm(line) {
  const r = line.trim();
  if (!r) return null;
  let m;
  if ((m = /^--- card (\d+) ---$/.exec(r))) return { card: Number(m[1]) };
  if ((m = /^\[(?:button|link): (.*?)\](?: \(aria: (.*)\))?$/.exec(r))) return { text: m[1], aria: m[2] ?? m[1] };
  if ((m = /^\[label: (.*)\]$/.exec(r))) return { aria: m[1] };
  if ((m = /^\[field: (.*?)(?: = .*)?\]$/.exec(r))) return { aria: m[1] };
  if (r === '[notice]') return { notice: true };
  if (/^\[(niet beschikbaar|console)/.test(r)) return null;
  if ((m = /^#{1,5} (.*)$/.exec(r))) return { text: m[1] };
  return { text: r };
}

// In the page: outline the smallest element that matches and scroll to it.
function markInPage(term) {
  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const candidates = [...document.querySelectorAll('body *')].filter((e) => !e.closest('nav') && e.getBoundingClientRect().height > 0);
  let target = null;
  if (term.card) target = [...document.querySelectorAll('.rounded-2xl')].filter((e) => !e.closest('button'))[term.card - 1] ?? null;
  else if (term.notice) target = document.querySelector('[role=status],[role=alert]');
  else {
    const matching = (needle) => candidates.filter((e) => norm(e.textContent).includes(needle)).sort((a, b) => norm(a.textContent).length - norm(b.textContent).length)[0] ?? null;
    if (term.aria) target = candidates.find((e) => norm(e.getAttribute('aria-label')) === term.aria) ?? null;
    if (!target && term.text) target = matching(norm(term.text)) ?? matching(norm(term.text).slice(0, 40));
  }
  if (!target) return false;
  target.style.outline = '3px solid var(--color-warning)';
  // Inside the element: a row in a card with overflow-hidden clips an outline outside it.
  target.style.outlineOffset = '-3px';
  target.scrollIntoView({ block: 'center' });
  return true;
}

// A capture of the whole page. The app scrolls in its own container, so fullPage sees only the visible part: grow
// the window until every scroll container shows all (a few rounds), capture, restore.
async function fullCapture(page, path, mark) {
  let marked = false;
  if (mark) marked = await page.evaluate(markInPage, mark).catch(() => false);
  const old = page.viewportSize();
  let height = old.height;
  for (let i = 0; i < 8; i++) {
    const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].map((e) => {
      const s = getComputedStyle(e);
      if (!/(auto|scroll)/.test(s.overflowY) || e.clientHeight === 0) return 0;
      return e.scrollHeight - e.clientHeight;
    })));
    if (extra <= 1 || height >= 15000) break;
    height = Math.min(15000, Math.ceil(height + extra));
    await page.setViewportSize({ width: old.width, height });
    await page.waitForTimeout(400);
  }
  // Tab bar and notice bar are fixed and can cover the end: give main an extra spacer (not padding, React resets it)
  // and grow the window the same.
  for (let i = 0; i < 3; i++) {
    const shortage = await page.evaluate(() => {
      if ([...document.querySelectorAll('[role=dialog]')].some((d) => d.getBoundingClientRect().height > 0)) return 0;
      const scroller = [...document.querySelectorAll('main')].find((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      if (!scroller) return 0;
      const top = [...document.querySelectorAll('body *')]
        .filter((e) => getComputedStyle(e).position === 'fixed' && !scroller.contains(e))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0 && r.height < innerHeight / 2 && r.bottom > innerHeight - 300)
        .reduce((t, r) => Math.min(t, r.top), innerHeight);
      const content = [...scroller.children].filter((c) => !c.hasAttribute('data-map-room')).map((c) => c.getBoundingClientRect().bottom);
      const bottom = Math.max(0, ...content);
      const needed = Math.ceil(bottom - top + 16);
      if (needed <= 0) return 0;
      const spacer = document.createElement('div');
      spacer.setAttribute('data-map-room', '');
      spacer.style.height = `${needed}px`;
      scroller.appendChild(spacer);
      return needed;
    });
    if (shortage <= 0 || height >= 15000) break;
    height = Math.min(15000, height + shortage);
    await page.setViewportSize({ width: old.width, height });
    await page.waitForTimeout(400);
  }
  await page.evaluate(() => { for (const e of document.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; });
  await page.screenshot({ path, fullPage: true });
  await page.setViewportSize(old);
  return marked;
}

async function makeScreen(id, outFolder, captureFolder, mark) {
  const s = SCREENS[id];
  const o = await open(390, { timezoneId: 'Europe/Amsterdam', locale: 'nl-NL', serviceWorkers: 'block', state: s.state });
  try {
    await o.page.clock.setFixedTime(new Date(s.clock ?? CLOCK));
    // Holidays never from the real network: a fixed list, so the map is the same on every machine.
    await o.page.route('https://date.nager.at/**', (r) => r.fulfill({ json: PUBLIC_HOLIDAYS }));
    await o.page.goto(BASE + s.path);
    await o.page.waitForTimeout(WAIT);
    // A heavy tab renders later under the throttled CPU: wait for real content.
    await o.page.waitForFunction(() => [...document.querySelectorAll('h1,h2,h3,button')].filter((e) => !e.closest('nav')).length > 2, null, { timeout: 25000 }).catch(() => {});
    let note = '';
    if (s.action) { try { await s.action(o.page); } catch (e) { note = `[not available: ${e.message}]\n\n`; } }
    const text = note + await stableText(o.page);
    // Width: does the screen fit at 390, 360 and 320 px? A line is added only when it does not, so a good screen does
    // not change the map.
    const measureWidth = () => o.page.evaluate(() => {
      const w = innerWidth;
      const scroller = document.getElementById('app-scroll');
      const widest = Math.max(document.documentElement.scrollWidth, scroller ? scroller.scrollWidth : 0);
      if (widest <= w + 1) return null;
      const culprit = [...document.querySelectorAll('body *')].filter((e) => !e.closest('nav') && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > w + 1)
        .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      return { widest, w, culprit: culprit ? `${culprit.tagName.toLowerCase()} "${(culprit.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}" to ${Math.round(culprit.getBoundingClientRect().right)} px` : 'unknown' };
    });
    // At most one filled mint button per screen (or open sheet). A line only above one. The fill is read from the token.
    const mint = await o.page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.background = 'var(--color-action-fill)';
      document.body.appendChild(probe);
      const fill = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const inSight = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const sheet = [...document.querySelectorAll('[role=dialog]')].filter(inSight).pop();
      return [...(sheet || document.body).querySelectorAll('button')].filter((b) => inSight(b) && getComputedStyle(b).backgroundColor === fill)
        .map((b) => (b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40));
    });
    if (process.env.APP_MAP_MINT) console.log(`${id}: ${mint.length} filled mint buttons ${JSON.stringify(mint)}`);
    const mintLine = mint.length > 1 ? `\n[filled mint buttons: ${mint.length}, ${mint.map((m) => `"${m}"`).join(', ')}]\n` : '';
    // Vandaag: at most the agreed number of cards above the mission (todayCards.ts#aboveMissionOverflow). Counts every
    // visible card before the mission except sky and sheet; data-today-safety cards are always allowed and counted; a
    // card without data-today-card counts too.
    const above = await o.page.evaluate(() => {
      const mission = document.querySelector('[data-today-mission]');
      if (!mission) return null;
      const limit = mission.getAttribute('data-above-limit');
      const inSight = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.height > 0 && c.visibility !== 'hidden' && c.position !== 'fixed'; };
      const boxes = (e) => (getComputedStyle(e).display === 'contents' ? [...e.children].flatMap(boxes) : [e]);
      const cards = [];
      for (const e of mission.parentElement.children) {
        if (e === mission) break;
        if (e.classList.contains('sky-band')) continue;
        if (!boxes(e).some(inSight)) continue;
        cards.push({ id: e.getAttribute('data-today-card') || (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), safe: e.hasAttribute('data-today-safety'), allowed: e.hasAttribute('data-today-card') });
      }
      const safe = cards.filter((k) => k.safe).length;
      const ordinary = cards.length - safe;
      const max = limit === 'all' ? Infinity : Number(limit) || 1;
      const tooMany = Math.max(0, ordinary - Math.max(0, max - safe)) + cards.filter((k) => !k.allowed).length;
      return tooMany > 0 ? { n: cards.length, limit, ids: cards.map((k) => k.id) } : null;
    });
    // A notice on Vandaag has no button on screen, only the row to the sheet: per card with data-today-kind="melding",
    // visible buttons without data-sheet-from are counted.
    const noticeButtons = await o.page.evaluate(() => {
      const inSight = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const out = [];
      for (const m of document.querySelectorAll('[data-today-kind="melding"]')) {
        if (m.closest('[role=dialog]')) continue;
        const buttons = [...m.querySelectorAll('button')].filter((b) => inSight(b) && !b.hasAttribute('data-sheet-from') && !b.closest('[role=dialog]'));
        if (buttons.length) out.push(`${m.getAttribute('data-today-card')}: ${buttons.map((b) => `"${(b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`).join(', ')}`);
      }
      return out;
    });
    const noticeLine = noticeButtons.length ? `\n[notice with button: ${noticeButtons.join('; ')}]\n` : '';
    const aboveLine = above ? `\n[above the mission: ${above.n} cards, at most ${above.limit === 'all' ? 'all' : above.limit}: ${above.ids.join(', ')}]\n` : '';
    // Eyebrows: at most three in view without scrolling at 360 by 640, recognised by their fixed letter spacing and
    // capitals; in an open sheet or else the page without tab bar and sky heading.
    const heightNow = o.page.viewportSize().height;
    await o.page.setViewportSize({ width: 360, height: 640 });
    await o.page.waitForTimeout(500);
    const eyebrows = await o.page.evaluate(() => {
      const inSight = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
      const sheet = [...document.querySelectorAll('[role=dialog]')].filter(inSight).pop();
      return [...(sheet || document.body).querySelectorAll('div,span,h2,h3,p')]
        .filter((e) => !e.closest('nav') && !e.closest('.sky-band') && e.className && typeof e.className === 'string' && e.className.includes('tracking-[0.08em]') && e.className.includes('uppercase'))
        .filter((e) => { if (!inSight(e)) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })
        .map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30));
    });
    const eyebrowsLine = eyebrows.length > 3 ? `\n[headings above the fold: ${eyebrows.length}, ${eyebrows.map((m) => `"${m}"`).join(', ')}]\n` : '';
    let widthLine = '';
    for (const width of [390, 360, 320]) {
      if (width !== 390) { await o.page.setViewportSize({ width, height: heightNow }); await o.page.waitForTimeout(500); }
      const tooWide = await measureWidth();
      if (tooWide) widthLine += `\n[too wide: ${tooWide.widest} px in a window of ${tooWide.w} px, furthest: ${tooWide.culprit}]\n`;
    }
    await o.page.setViewportSize({ width: 390, height: heightNow });
    await o.page.waitForTimeout(300);
    const errors = o.errs.filter((e) => !/favicon|manifest|Service Worker/i.test(e)).map((e) => `[console: ${e.slice(0, 160)}]`);
    const md = `# ${s.title}\n\nAddress: \`${s.path}\`. Clock: ${s.clock ? clockText(s.clock) : '31 October 2026, 08:00'}. Width: 390 px.\n\n${text}${mintLine}${aboveLine}${noticeLine}${eyebrowsLine}${widthLine}${errors.length ? '\n## Console\n\n' + [...new Set(errors)].join('\n') + '\n' : ''}`;
    writeFileSync(join(outFolder, id + '.md'), md);
    if (captureFolder) return await fullCapture(o.page, join(captureFolder, id + '.png'), mark);
    return false;
  } finally { await o.browser.close(); }
}

// Every screen has its own browser and state, so order does not matter.
async function makeScreens(ids, outDir) {
  const queue = [...ids];
  const worker = async () => { for (let id = queue.shift(); id; id = queue.shift()) await makeScreen(id, outDir, null); };
  await Promise.all(Array.from({ length: WORKERS }, worker));
}

// A port the operating system hands out.
function freePort() {
  return new Promise((ok, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}

function portOpen(p) {
  return new Promise((ok) => { const c = net.connect(p, '127.0.0.1'); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); });
}

async function startServer() {
  if (EXPLICIT && (await portOpen(PORT))) { console.log(`NOTE: APP_MAP_PORT=${PORT} is set and a server already runs there. It is used as it is, without building; if it serves an old build, the map compares an old app.`); return () => {}; }
  const dist = mkdtempSync(join(tmpdir(), 'app-map-dist-'));
  console.log('Building...');
  execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' });
  const pv = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60 && !(await portOpen(PORT)); i++) await new Promise((r) => setTimeout(r, 500));
  // Stop only its own process group, never by name.
  return () => { try { process.kill(-pv.pid); } catch { pv.kill(); } rmSync(dist, { recursive: true, force: true }); };
}

function diff(a, b) {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push('- ' + a[i++]); else out.push('+ ' + b[j++]); }
  while (i < n) out.push('- ' + a[i++]);
  while (j < m) out.push('+ ' + b[j++]);
  return out;
}

const stop = await startServer();
let code = 0;
try {
  const t0 = Date.now();
  if (captureScreen) {
    if (!SCREENS[captureScreen]) { console.error(`Unknown screen. Choose from: ${Object.keys(SCREENS).join(', ')}`); process.exit(3); }
    const tmp = mkdtempSync(join(tmpdir(), 'app-map-foto-'));
    const term = markText ? searchTerm(markText) : null;
    const marked = await makeScreen(captureScreen, tmp, process.env.LOOKOUT_SHOTS, term);
    console.log(`Capture: ${join(process.env.LOOKOUT_SHOTS, captureScreen + '.png')}${term ? (marked ? ' (marked)' : ' (text not found)') : ''}`);
  } else {
    const out = compare ? mkdtempSync(join(tmpdir(), 'app-map-nieuw-')) : MAP;
    mkdirSync(out, { recursive: true });
    await makeScreens(Object.keys(SCREENS), out);
    if (!compare) {
      for (const f of readdirSync(MAP)) if (f.endsWith('.md') && f !== 'README.md' && !SCREENS[f.slice(0, -3)]) rmSync(join(MAP, f));
      for (const id of Object.keys(SCREENS)) console.log(`${id}: ${readFileSync(join(MAP, id + '.md'), 'utf8').split('\n').length} lines`);
    } else {
      let changed = 0;
      const equal = [];
      mkdirSync(process.env.LOOKOUT_SHOTS, { recursive: true });
      for (const id of Object.keys(SCREENS)) {
        const old = existsSync(join(MAP, id + '.md')) ? readFileSync(join(MAP, id + '.md'), 'utf8').split('\n') : [];
        const read = () => diff(old, readFileSync(join(out, id + '.md'), 'utf8').split('\n'));
        let d = read();
        // A screen that differs is read again on its own: only a difference without load from neighbours counts.
        if (d.length && WORKERS > 1) {
          await makeScreen(id, out, null);
          d = read();
          if (!d.length) console.log(`${id}: differed next to other screens, equal on its own.`);
        }
        if (d.length === 0) { equal.push(id); continue; }
        changed++;
        // Only a changed screen gets a capture: reopen with an outline around the first new line.
        const first = d.find((r) => r.startsWith('+ ') && searchTerm(r.slice(2)));
        const term = first ? searchTerm(first.slice(2)) : null;
        const captures = mkdtempSync(join(tmpdir(), 'app-map-fotos-'));
        const marked = await makeScreen(id, mkdtempSync(join(tmpdir(), 'app-map-weg-')), captures, term);
        const capture = join(process.env.LOOKOUT_SHOTS, `app-map-${id}.png`);
        copyFileSync(join(captures, id + '.png'), capture);
        console.log(`${id}: ${d.length} changed lines (capture: ${capture}${marked ? `, outline around "${first.slice(2, 62)}"` : ''})`);
        const max = details ? 60 : 8;
        for (const r of d.slice(0, max)) console.log('  ' + r);
        if (d.length > max) console.log(`  ... and ${d.length - max} more lines${details ? '' : ' (all: --details)'}`);
      }
      if (equal.length) console.log(`Equal: ${equal.length} screens${details ? ` (${equal.join(', ')})` : ''}.`);
      if (changed) code = 1;
      else console.log('No difference with docs/app-map/.');
    }
    const violations = check(compare ? out : MAP);
    if (violations.length) { report(violations); code = 2; } else console.log('Invariants: no violations.');
  }
  console.log(`Done in ${Math.round((Date.now() - t0) / 1000)} s.`);
} finally { stop(); }
process.exit(code);
