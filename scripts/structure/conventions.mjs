// Counts what lint cannot see (docs/architecture/code-standard.md) per domain and compares it with the ceilings in
// ceilings/<domain>.json. A count above or below its ceiling fails, and so does a ceiling above the one on origin/main. So does a new entry (layout.mjs).
//   npm run conventions [-- <domain>] [-- --list]   --list prints every finding with its line
//   npm run conventions -- --write                  lowers the ceilings to the counts, never raises one
//   npm run conventions -- --low-is-warning         for the deploy: a count below its ceiling does not fail
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { catalogTexts, looseTexts } from './app-text.mjs';
import { blocks, isScript, parse } from './comments.mjs';
import { misplaced, placeMessage } from './layout.mjs';

export const CHECKS = {
  dutchComments: 'comment blocks in Dutch',
  longHeads: 'files with a head over five lines',
  backlogNumbers: 'comment blocks with a backlog number',
  dates: 'comment blocks with a date',
  dashes: 'comment blocks with an em or en dash',
  banners: 'banner lines',
  researchLinks: 'lines that point at research, vision, design or audit',
  dutchNames: 'files and top-level names with a Dutch word',
  nonNull: 'non-null assertions (!) outside tests',
  looseText: 'app texts outside src/text/',
};
const NAMES = Object.keys(CHECKS);
const MAX_HEAD_LINES = 5;
const CEILINGS = 'scripts/structure/ceilings';

// Words that do not exist in English. Two different ones make a comment Dutch, and so does one without any English
// word next to it.
const DUTCH_WORDS = new Set(
  ('aan als alleen altijd bij blijft daar daarna dat de deze dezelfde dit dus een eerst eigen elk elke er geen gebruikt heeft het hier hij ' +
    'iets je jij kan komt maar meer moet na naar nergens niet niets nog nooit nu omdat onder ook op opgeslagen staat ' +
    'telt terug tot tussen uit vanaf voor waar wat wel welke worden wordt zelf zelfde zijn zoals zodat zolang zonder allemaal besluit dagen eerste gegevens hoeveel hulpjes instelling laatste maandag ' +
    'nagemaakt nagemaakte oude tegen uur weken zaterdag zondag ' +
    'advies afgebroken afstand afwezig benen bestaande bestand bewaard binnen blijven dag deel dinsdag doel doelen donderdag door ' +
    'drie eerdere eraf erbij fase gaan gedeeld geeft gemist groot harde hartslag herhalingen hetzelfde hoger hoogstens ' +
    'hoogtemeters houden januari keer klaar kort korte kracht kuit lange leeg lengte lezen licht lopen maken meldingen meting ' +
    'minuten morgen nieuwe niveau oefening oefeningen omhoog omlaag onbekend ongeveer opbouw ophalen precies procent regel rij ' +
    'rijen rustig rustige schijven seconden sessie slechter slepen stap stil tegelijk tellen tijd tochten totaal twee vandaag ' +
    'vervangen vier volgorde vrijdag wandelen weer woensdag ziek zoveel zwaar zware één').split(' '),
);
const ENGLISH_WORDS = new Set('a an and are at be but by for from has have if into it its no not on or so than that the then this to when which with'.split(' '));
// Word parts of names, from docs/architecture/word-list.md and the names in the code. No part that is an English word
// too (loop, basis, wet), except stand, which nameParts reads in its context.
const DUTCH_PARTS = new Set(
  ('aan aanpassingen achter advies afbreker afdruk afronden afsluiten afvinken akkoord algemeen alle alleen alles als andere anders ' +
    'belangrijk belasting benen berg bergen bergtocht bergwandelen besluit besluiten bestaand bestand bestanden bewijs bij bijwerken ' +
    'bivak blad bladen blok blokwissel botsing botsingen bron bronbestanden bronnen buiten conditie controleer dag dagbeeld dagen delen ' +
    'dienst documenten doel doelen doeltijd draai dribbelen drie dubbel duur een eerder eerst eerste eigen eindstand elkaar erbij ' +
    'etappe etappes expeditie fase feestdag feestdagen foto geavanceerd geen gegevens gekoppeld gekozen gelaten gelezen gelijk gemist ' +
    'geraakt gevorderde gewicht gids gidsen grens groepen haal herberekening herstel heuvel heuvels hoofd hoofddoel hoogte horloge ' +
    'hulp iedereen ijk ijkset ijktocht ijktochten inhalen inplannen instap instellingen invarianten invloed kaart kaarten kabel ' +
    'kennisindex kern keuzes klachthint kleinwerk klok kolom kop kopie koppeling koppelingen kort kracht krachtblok kringen langer leeg ' +
    'lees licht lichaam lijst lijsten loopdoel loopt lopen loper losse luchtfoto maak maanden markeer melding meldingen meten ' +
    'middernacht naam naar nadruk naspelen nawerk niet niets nieuw ochtend oefening oefeningen onder onderhoud onderweg onderwerp ' +
    'ontdubbelen ontwerp oorzaak opbouw opnieuw opstellingen opwarmen opzet oud oude overgeslagen patroon plaatje plafond plek plekken ' +
    'proef regel regels reis reparatie rij rijen ritme romp ruil rustdag rustige rustweek samen samenhang samenvoegen scherm schermen ' +
    'schrijf schuift slaap slapen snel soort speelde splitsen sportschool staan stabiel stand standen stands stille stuk tekst teksten ' +
    'terugkeer terugzetten testloop tikdoelen tocht toestel toestellen totaal trainingstijd tussendoel twee twijfel uit uitleg ' +
    'uitzonderingen vaardigheid vakantie vandaag vast vastgelegd veilig veld vergelijk verloop verplaatst verschillen verschuiven ' +
    'versie vervangen verwijder voeg voegwoorden volhouden volle voor voorstel voortop vorm vrije wacht wachtend wandeldag weekcheck ' +
    'weekplanning weer weg wens werkbriefjes werkwoord werkwoorden winkel woord woorden zelf zelftoets ziek zoek zoekterm zonder zorg ' +
    'zwaar zwaarder zware').split(' '),
);
const ENGLISH_NEXT = new Set(['alone', 'by', 'in', 'ins', 'still', 'up']);

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December|januari|februari|maart|april|mei|juni|juli|' +
  'augustus|september|oktober|november|december|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|jan|feb|mrt|apr|jun|jul|aug|sep|sept|okt|nov|dec';
// A file name such as 2026-10-22-open-anyway.md is the name of a decision, not a date.
const DATE = new RegExp(`\\b\\d{4}-\\d{2}-\\d{2}\\b(?!-[a-z])|\\b\\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:${MONTHS})\\b|\\b(?:${MONTHS}) \\d{1,2}\\b`);
const BACKLOG = /\bI-\d+/;
const DASH = /[\u2013\u2014]/;
const BANNER = /^\W*?([-=*_#~+\u2500\u2550])\1{2,}|([-=*_#~+\u2500\u2550])\2{3,}\W*$/;
const RESEARCH = /(?:docs|ascend-admin\/background)\/(?:research|vision|design|audit|maintenance)\b/;

/** The comment without app text in quotes, code in backticks, addresses and paths. */
const ownWords = (text) =>
  text
    .replace(/`[^`]*`|"[^"]*"|\u201c[^\u201d]*\u201d|\u2018[^\u2019]*\u2019/g, ' ')
    .replace(/(?<![\w\u00c0-\u024f])'[^'\n]*'(?![\w\u00c0-\u024f])/g, ' ')
    .replace(/\S*\/\S*|[\w-]+\.md\b/g, ' ');

export function isDutch(text) {
  const words = new Set(ownWords(text).toLowerCase().match(/[a-z\u00c0-\u024f]+/g));
  const dutch = [...words].filter((w) => DUTCH_WORDS.has(w)).length;
  return dutch > 1 || (dutch === 1 && ![...words].some((w) => ENGLISH_WORDS.has(w)));
}

export function hasDutchPart(name) {
  const parts = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/);
  return parts.some((p, i) => DUTCH_PARTS.has(p) && !(p === 'stand' && ENGLISH_NEXT.has(parts[i + 1])));
}

/** The comment lines above the first code; marks for lint and lines without a word do not count. */
function headLines(text, found) {
  let lines = 0;
  let end = text.startsWith('#!') ? text.indexOf('\n') : 0;
  for (const block of found) {
    if (text.slice(end, block.start).trim() !== '') break;
    lines += block.text.split('\n').filter((l) => /[\p{L}\p{N}]/u.test(l) && !/\b(?:ox|es)lint-|@ts-/.test(l)).length;
    end = block.end;
  }
  return lines;
}

function topLevelNames(tree) {
  const out = [];
  const add = (name) => {
    if (name && ts.isIdentifier(name)) out.push([name.text, name.getStart(tree)]);
    else for (const e of name?.elements ?? []) if (e.name) add(e.name);
  };
  for (const s of tree.statements) {
    if (ts.isVariableStatement(s)) s.declarationList.declarations.forEach((d) => add(d.name));
    else if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) add(s.name);
  }
  return out;
}

const isTest = (path) => /\.test\.\w+$/.test(path) || path.startsWith('src/test/');
/** The topic guides are loaded by name: their file name is a stored id (rule 3). */
export const nameIsStored = (path) => path.startsWith('src/data/knowledge/');

/** Every finding in one file, as { check, at } with the position in the text. */
export function findings(path, text) {
  const out = [];
  const tree = isScript(path) ? parse(path, text) : undefined;
  const found = blocks(path, text, tree);
  if (headLines(text, found) > MAX_HEAD_LINES) out.push({ check: 'longHeads', at: 0 });
  for (const block of found) {
    const at = block.start;
    if (isDutch(block.text)) out.push({ check: 'dutchComments', at });
    if (BACKLOG.test(block.text)) out.push({ check: 'backlogNumbers', at });
    if (DATE.test(block.text.replace(/`[^`]*`|"[^"]*"|'[^'\n]*'/g, ' '))) out.push({ check: 'dates', at });
    if (DASH.test(block.text)) out.push({ check: 'dashes', at });
    let row = at;
    for (const line of block.text.split('\n')) {
      if (BANNER.test(line.replace(/^\s*(?:\/\/|\/\*+|\*+\/|\*|#)/, '').replace(/\*+\/\s*$/, '').trim())) out.push({ check: 'banners', at: row });
      if (RESEARCH.test(line)) out.push({ check: 'researchLinks', at: row });
      row += line.length + 1;
    }
  }
  const inDomain = path.replace(/^src\/(?:engine|components|storage)\/[^/]+\/|^src\/[^/]+\/|^scripts\//, '');
  if (!nameIsStored(path) && hasDutchPart(inDomain.replace(/\.\w+$/, ''))) out.push({ check: 'dutchNames', at: 0 });
  if (tree) {
    for (const [name, at] of topLevelNames(tree)) if (hasDutchPart(name)) out.push({ check: 'dutchNames', at });
    if (path.startsWith('src/') && !isTest(path)) {
      const visit = (node) => {
        if (ts.isNonNullExpression(node)) out.push({ check: 'nonNull', at: node.end - 1 });
        ts.forEachChild(node, visit);
      };
      visit(tree);
      if (!path.startsWith('src/text/')) for (const at of looseTexts(tree, DUTCH_WORDS)) out.push({ check: 'looseText', at });
    }
  }
  return out;
}

/** The domain a file belongs to, or undefined when this check does not read it. */
export function domainOf(path) {
  if (/^\.github\/.+\.ya?ml$/.test(path)) return 'workflows';
  if (/^(?:scripts|public|\.claude)\/.+\.m?js$/.test(path)) return 'scripts';
  if (/^[^/]+\.ts$/.test(path)) return 'app';
  if (!/^src\/.+\.(?:tsx?|css)$/.test(path)) return undefined;
  const [, layer, folder, file] = path.split('/');
  if (!folder) return 'app';
  if (['engine', 'components', 'storage'].includes(layer)) return file ? folder : 'app';
  return layer;
}

/** Whether most lines with words in a document are Dutch. Code blocks are left out. */
export function mostlyDutch(text) {
  const lines = text.replace(/^```[\s\S]*?^```/gm, '').split('\n').filter((line) => /(?:\p{L}{2,}\W+){3}/u.test(line));
  return lines.filter(isDutch).length * 2 > lines.length;
}

/** Documents expected in Dutch: the texts of the app and the index. */
const DUTCH_EXPECTED = /^docs\/(?:app-map|knowledge-index)\//;

const zero = () => Object.fromEntries(NAMES.map((n) => [n, 0]));

/**
 * What is wrong with the counts of one domain. `ceiling` and `main` hold the numbers in its ceiling file here and on
 * origin/main; a missing number is zero. `main` is undefined when it cannot be compared. A check in `fresh` is not on
 * main yet, so there is nothing to compare it with.
 */
export function judge(domain, count, ceiling, main, fresh = new Set()) {
  const wrong = [];
  for (const name of NAMES) {
    const max = ceiling[name] ?? 0;
    const line = `${domain}: ${count[name]} ${CHECKS[name]}, ceiling ${max}`;
    if (count[name] > max) wrong.push(`TOO MANY  ${line}`);
    if (count[name] < max) wrong.push(`TOO LOW   ${line}: lower the ceiling to ${count[name]} (--write)`);
    if (main && !fresh.has(name) && max > (main[name] ?? 0)) wrong.push(`RAISED    ${domain}: the ceiling for ${CHECKS[name]} is ${max}, on main it is ${main[name] ?? 0} (is this branch behind main? merge it first)`);
  }
  return wrong;
}

/** The new ceilings: lowered to the count. A number that was never set (`known` lacks its check) is filled in. */
export function lowered(count, ceiling, known) {
  return Object.fromEntries(NAMES.map((n) => [n, known.has(n) ? Math.min(count[n], ceiling[n] ?? 0) : count[n]]));
}

/** A ceiling file, with its name in the error when it is not JSON. */
function parseCeiling(text, file) {
  let ceiling;
  try {
    ceiling = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${error.message}`, { cause: error });
  }
  const odd = Object.entries(ceiling).find(([, n]) => !Number.isInteger(n) || n < 0);
  if (odd) throw new Error(`${file}: "${odd[0]}" is not a whole number.`);
  return ceiling;
}

function readCeilings(root) {
  const dir = join(root, CEILINGS);
  if (!existsSync(dir)) return new Map();
  return new Map(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), parseCeiling(readFileSync(join(dir, f), 'utf8'), `${CEILINGS}/${f}`)]));
}

function mainCeilings(git) {
  try {
    git('rev-parse', '--verify', '--quiet', 'origin/main^{commit}');
  } catch {
    return undefined;
  }
  const files = git('ls-tree', '-r', '--name-only', 'origin/main', '--', CEILINGS).split('\n').filter((f) => f.endsWith('.json'));
  return new Map(files.map((f) => [f.slice(CEILINGS.length + 1, -5), parseCeiling(git('show', `origin/main:${f}`), `origin/main:${f}`)]));
}

export function run(root, args, print = console) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  const only = args.find((a) => !a.startsWith('--'));
  const byDomain = new Map();
  const paths = [...new Set(git('ls-files', '-co', '--exclude-standard', '-z').split('\0'))].filter((p) => p && existsSync(join(root, p)));
  for (const path of paths) {
    const domain = domainOf(path);
    if (domain) byDomain.set(domain, [...(byDomain.get(domain) ?? []), path]);
  }
  const ceilings = readCeilings(root);
  const all = [...new Set([...byDomain.keys(), ...ceilings.keys()])].sort();
  if (only && !all.includes(only)) {
    print.error(`Unknown domain "${only}". Choose from: ${all.join(', ')}`);
    return 1;
  }
  const main = mainCeilings(git);
  if (!main) {
    print.error('origin/main is not here, so a raised ceiling cannot be seen. Run: git fetch origin main:refs/remotes/origin/main');
    if (process.env.CI) return 1;
  } else if (main.size === 0) print.warn('No ceilings on origin/main yet: that comparison is skipped.');

  const known = new Set([...ceilings.values()].flatMap((c) => Object.keys(c)));
  const onMain = new Set([...(main?.values() ?? [])].flatMap((c) => Object.keys(c)));
  const fresh = new Set(NAMES.filter((n) => !onMain.has(n)));
  const total = zero();
  const translated = new Map();
  const loose = new Map();
  const wrong = misplaced(paths).map(placeMessage);
  for (const path of only ? [] : paths) {
    if (path.endsWith('.md') && !DUTCH_EXPECTED.test(path) && mostlyDutch(readFileSync(join(root, path), 'utf8'))) print.warn(`DUTCH     ${path} (report only)`);
  }
  for (const domain of only ? [only] : all) {
    const count = zero();
    for (const path of byDomain.get(domain) ?? []) {
      const text = readFileSync(join(root, path), 'utf8');
      const catalog = /^src\/text\/([^/]+)\/nl\.ts$/.exec(path)?.[1];
      if (catalog) translated.set(catalog, catalogTexts(parse(path, text)));
      for (const f of findings(path, text)) {
        count[f.check]++;
        if (args.includes('--list')) print.log(`${path}:${text.slice(0, f.at).split('\n').length} ${f.check}`);
      }
    }
    let ceiling = ceilings.get(domain) ?? {};
    if (args.includes('--write')) {
      ceiling = lowered(count, ceiling, known);
      const file = join(root, CEILINGS, `${domain}.json`);
      mkdirSync(dirname(file), { recursive: true });
      if (NAMES.some((n) => ceiling[n] > 0)) writeFileSync(file, `${JSON.stringify(ceiling, null, 2)}\n`);
      else rmSync(file, { force: true });
    }
    wrong.push(...judge(domain, count, ceiling, main?.size ? (main.get(domain) ?? {}) : undefined, fresh));
    loose.set(domain, count.looseText);
    for (const n of NAMES) total[n] += count[n];
  }
  for (const n of NAMES) print.log(`${String(total[n]).padStart(6)}  ${CHECKS[n]}`);
  if (!only) {
    const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
    print.log(`translated: ${sum(translated)} of ${sum(translated) + sum(loose)} texts`);
    if (args.includes('--list')) for (const d of [...new Set([...translated.keys(), ...loose.keys()])].sort()) print.log(`  ${d}: ${translated.get(d) ?? 0} of ${(translated.get(d) ?? 0) + (loose.get(d) ?? 0)}`);
  }
  const soft = (line) => args.includes('--low-is-warning') && line.startsWith('TOO LOW');
  for (const line of wrong) {
    if (soft(line)) print.warn(`WARNING  ${line}`);
    else print.error(line);
  }
  return wrong.every(soft) ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(run(join(dirname(fileURLToPath(import.meta.url)), '..', '..'), process.argv.slice(2)));
}
