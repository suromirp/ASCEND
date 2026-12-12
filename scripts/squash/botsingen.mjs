// Lost tijdens een lopende `git merge origin/main` de vaste botsingen op. Zie docs/onderzoek/i397-uitslag.md.
//   node scripts/squash/botsingen.mjs            (npm run squash:botsingen)
// Lost op: docs/kennisindex/bronnen.json (beide kanten blijven), src/engine/__snapshots__/instellingen-foto.json
// (kant van main, daarna opnieuw gemaakt) en de gegenereerde kennisindexbestanden (kant van main, daarna
// `npm run kennisindex`). Elke andere botsing blijft zoals ze is en wordt gemeld. Het script commit niet.
// Exit 0: geen botsing meer over. Exit 1: er staat nog iets open (of er loopt geen merge).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BRONNEN = 'docs/kennisindex/bronnen.json';
export const FOTO = 'src/engine/__snapshots__/instellingen-foto.json';
const INDEX_MAP = 'docs/kennisindex/';

const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Drieweg-samenvoeging van bronnen.json als JSON, niet als tekst: de tekst botst omdat beide kanten midden in een
 * entry eindigen, de JSON van beide kanten is wel heel. `main` is de kant van main (de volgorde blijft die van
 * main), `eigen` de kant van de tak. Een sleutel die beide kanten verschillend veranderden is een echte botsing.
 * Geeft { tekst, botsingen }.
 */
export function voegBronnenSamen(basis, eigen, main) {
  const botsingen = [];
  const drieweg = (pad, b, e, m) => {
    if (gelijk(e, m)) return m;
    if (gelijk(b, e)) return m;
    if (gelijk(b, m)) return e;
    botsingen.push(pad);
    return m;
  };
  const uit = {};
  const sleutels = [...Object.keys(main), ...Object.keys(eigen).filter((k) => !(k in main))];
  for (const k of sleutels) {
    if (k !== 'documenten') {
      if (k in eigen || k in main) uit[k] = drieweg(k, basis[k], eigen[k], main[k]);
      continue;
    }
    const b = basis.documenten ?? {};
    const e = eigen.documenten ?? {};
    const m = main.documenten ?? {};
    const docs = {};
    for (const p of [...Object.keys(m), ...Object.keys(e).filter((x) => !(x in m))]) {
      const heeftE = p in e;
      const heeftM = p in m;
      const inBasis = p in b;
      if (heeftE && heeftM) docs[p] = drieweg(p, b[p], e[p], m[p]);
      else if (heeftM) {
        // Alleen main heeft hem: nieuw bij main, of de tak haalde hem weg.
        if (!inBasis) docs[p] = m[p];
        else if (!gelijk(b[p], m[p])) botsingen.push(p);
      } else if (!inBasis) docs[p] = e[p];
      else if (!gelijk(b[p], e[p])) botsingen.push(p);
    }
    uit.documenten = docs;
  }
  return { tekst: `${JSON.stringify(uit, null, 1)}\n`, botsingen };
}

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const stand = (root, nr, pad) => {
  try {
    return JSON.parse(git(root, 'show', `:${nr}:${pad}`));
  } catch {
    return {};
  }
};

function draai(root, cmd, melding) {
  const [prog, ...args] = cmd;
  const r = spawnSync(prog, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: false });
  if (r.status !== 0) {
    melding.push(`Commando mislukt (${cmd.join(' ')}): ${(r.stderr || r.stdout || '').trim().split('\n').slice(-5).join(' | ')}`);
    return false;
  }
  return true;
}

/**
 * Loopt de openstaande botsingen langs. Opties: root, kennisindexCmd en fotoCmd (argumentlijsten, voor de test).
 * Geeft { opgelost, open, meldingen }.
 */
export function losBotsingenOp({ root = process.cwd(), kennisindexCmd = ['npm', 'run', '--silent', 'kennisindex'], fotoCmd = ['npx', 'vitest', 'run', 'src/engine/settingsFoto.test.ts', '-u'] } = {}) {
  const meldingen = [];
  if (!existsSync(join(root, '.git', 'MERGE_HEAD')) && !tryGit(root, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')) {
    return { opgelost: [], open: [], meldingen: ['Er loopt geen merge: draai eerst `git merge origin/main`.'] };
  }
  const botsend = () => git(root, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
  const eerst = botsend();
  const opgelost = [];
  const isIndex = (p) => p.startsWith(INDEX_MAP) && p !== BRONNEN && p.endsWith('.md');
  let indexNodig = false;

  if (eerst.includes(BRONNEN)) {
    const { tekst, botsingen } = voegBronnenSamen(stand(root, 1, BRONNEN), stand(root, 2, BRONNEN), stand(root, 3, BRONNEN));
    if (botsingen.length) {
      meldingen.push(`${BRONNEN}: beide kanten veranderden dezelfde regel verschillend (${botsingen.join(', ')}); zelf kiezen.`);
    } else {
      writeFileSync(join(root, BRONNEN), tekst);
      git(root, 'add', BRONNEN);
      opgelost.push(BRONNEN);
      indexNodig = true;
    }
  }

  const index = eerst.filter(isIndex);
  if (index.length) {
    for (const p of index) git(root, 'checkout', '--theirs', '--', p);
    indexNodig = true;
  }
  const bronnenOpen = eerst.includes(BRONNEN) && !opgelost.includes(BRONNEN);
  if (indexNodig && !bronnenOpen) {
    if (draai(root, kennisindexCmd, meldingen)) {
      git(root, 'add', INDEX_MAP);
      opgelost.push(...index);
    }
  } else if (index.length) {
    meldingen.push('Kennisindexbestanden wachten op bronnen.json: los die eerst op, draai dan opnieuw.');
  }

  if (eerst.includes(FOTO)) {
    git(root, 'checkout', '--theirs', '--', FOTO);
    if (draai(root, fotoCmd, meldingen)) {
      git(root, 'add', FOTO);
      opgelost.push(FOTO);
    }
  }

  const open = botsend();
  for (const p of open.filter((x) => ![BRONNEN, FOTO].includes(x) && !isIndex(x))) meldingen.push(`Niet voor dit script, zelf oplossen: ${p}`);
  return { opgelost, open, meldingen };
}

function tryGit(root, ...args) {
  try {
    git(root, ...args);
    return true;
  } catch {
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { opgelost, open, meldingen } = losBotsingenOp();
  for (const p of opgelost) console.log(`Opgelost: ${p}`);
  for (const m of meldingen) console.log(m);
  if (open.length) console.log(`Nog open (${open.length}): ${open.join(', ')}`);
  else if (!meldingen.length) console.log('Geen botsingen meer. Rond de merge af met `git commit`.');
  process.exit(open.length || meldingen.length ? 1 : 0);
}
