// Is it logical to tap: every tap target of a screen is tapped once on a fresh state, and the taps with no visible
// answer are listed for the judge (a chosen chip is fine, a button that looks alive is not). No target at all fails.
//   node .claude/skills/lookout/kit/taps.mjs [tab or #/route ...] [--state <name or path>] [--clock <time>]
//     [--width <px>] [--tap <text or css:selector>]...   (default: five tabs at 412 px; --tap leads to a sheet)
import { open, ready, tapStep, tapTargets, tapPoint, signature, BASE } from './lib.mjs';

const TABS = { today: '#/', week: '#/week', standing: '#/stand', ascend: '#/ascend', logbook: '#/history' };
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const state = flag('--state', undefined);
const clock = flag('--clock', undefined);
const width = Number(flag('--width', 412));
const steps = [];
for (let step = flag('--tap'); step !== undefined; step = flag('--tap')) steps.push(step);

async function screen(hash) {
  const o = await open(width, { state, clock });
  await o.page.goto(BASE + hash); await ready(o.page);
  for (const step of steps) { await tapStep(o.page, step); await ready(o.page); }
  return o;
}

for (const tab of args.length > 0 ? args : Object.keys(TABS)) {
  const hash = TABS[tab] ?? tab;
  const first = await screen(hash);
  const targets = await tapTargets(first.page);
  await first.browser.close();
  if (targets.length === 0) {
    console.log(`[${width}] ${tab}: FAILED, no tap target at all. Did the screen load?`);
    process.exitCode = 1;
    continue;
  }
  const silent = [];
  for (const t of targets) {
    // Switched off, a link out of the app, or the tab you are on: no answer is expected.
    if (t.off || t.leaves || t.here) continue;
    const o = await screen(hash);
    const again = (await tapTargets(o.page))[t.i];
    if (again?.label !== t.label) silent.push(`not there on a second visit: "${t.label}"`);
    else {
      const { x, y } = await tapPoint(o.page, t.i);
      const before = await signature(o.page);
      await o.page.touchscreen.tap(x, y); await o.page.waitForTimeout(1200);
      if (await signature(o.page) === before) silent.push(`nothing happens: "${t.label}"`);
    }
    await o.browser.close();
  }
  console.log(`[${width}] ${tab}: ${targets.length} tap targets, ${silent.length} without a visible answer`);
  for (const s of silent) console.log(`   ${s}`);
}
