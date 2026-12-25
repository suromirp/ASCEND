// The same screen on origin/main and on this tree, for the judge of the look: builds both, serves both, and saves
// per width the first screen and the whole screen under before/ and after/ in LOOKOUT_SHOTS. Usage:
//   node .claude/skills/lookout/kit/pair.mjs <#/route> [--state <name or path>] [--clock <time>]
//     [--tap <text or css:selector>]... [--name <file name>] [--widths 360,390,412]
// `--tap` leads to a sheet or a state of the screen, in the order given; the same steps on both sides.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { open, ready, tapStep, fullShot, look, audit, F } from './lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const state = flag('--state', undefined);
const clock = flag('--clock', undefined);
const widths = flag('--widths', '360,390,412').split(',').map(Number);
const steps = [];
for (let step = flag('--tap'); step !== undefined; step = flag('--tap')) steps.push(step);
const given = flag('--name', undefined);
const hash = args[0];
if (!hash?.startsWith('#/')) { console.error('Give a route, such as "#/week".'); process.exit(3); }
const name = given ?? (hash.slice(2).replaceAll('/', '-') || 'today');

const freePort = () => new Promise((ok, reject) => {
  const s = net.createServer();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});
const listening = (port) => new Promise((ok) => { const c = net.connect(port, 'localhost'); c.on('connect', () => { c.destroy(); ok(true); }); c.on('error', () => ok(false)); });

const work = mkdtempSync(join(tmpdir(), 'pair-'));
const servers = [];
async function serve(side, tree) {
  const dist = join(work, `dist-${side}`);
  console.log(`Building ${side}...`);
  execFileSync('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: tree, stdio: 'ignore' });
  const port = await freePort();
  servers.push(spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--strictPort'], { cwd: tree, stdio: 'ignore', detached: true }));
  for (let i = 0; i < 60 && !(await listening(port)); i++) await new Promise((r) => setTimeout(r, 500));
  return port;
}

const main = join(work, 'main');
function cleanUp() {
  for (const s of servers.splice(0)) { try { process.kill(-s.pid); } catch { s.kill(); } }
  try { execFileSync('git', ['worktree', 'remove', '--force', main], { cwd: ROOT, stdio: 'ignore' }); } catch { /* never added */ }
  rmSync(work, { recursive: true, force: true });
}
// `finally` does not run on a signal, and the servers are detached.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { cleanUp(); process.exit(1); });
try {
  execFileSync('git', ['worktree', 'add', '--detach', main, 'origin/main'], { cwd: ROOT, stdio: 'ignore' });
  symlinkSync(join(ROOT, 'node_modules'), join(main, 'node_modules'));
  for (const [side, tree] of [['before', main], ['after', ROOT]]) {
    const port = await serve(side, tree);
    mkdirSync(F + side, { recursive: true });
    for (const w of widths) {
      const o = await open(w, { state, clock, port, serviceWorkers: 'block' });
      try {
        await o.page.goto(o.BASE + hash);
        if (!(await ready(o.page))) throw new Error(`${side}: no tap target at all on ${hash}. Is the state right (--state, --clock)?`);
        for (const step of steps) { await tapStep(o.page, step); await ready(o.page); }
        const shot = `${F}${side}/${name}-${w}`;
        await o.page.screenshot({ path: `${shot}.png` });
        const a = await audit(o.page);
        console.log(`[${w}] ${side}: ${shot}.png, overflow ${a.overflow}, small targets ${a.small.length}, small text ${a.tiny.length}, console ${o.errs.length}`);
        for (const [kind, found] of Object.entries(await look(o.page))) for (const line of found) console.log(`   look, ${kind}: ${line}`);
        await fullShot(o.page, `${shot}-heel.png`);
      } finally { await o.browser.close(); }
    }
  }
} finally {
  cleanUp();
}
