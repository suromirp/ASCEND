// Is anything cut off on a narrow phone: every settings page, the page that links a watch and the rest bar of Forge,
// laid out by a real browser at 360 px. Fails on text that is cut off, runs out of its box, or a page wider than the
// phone. jsdom lays nothing out, so rowRules.scan.test.ts only holds the CSS rules behind this.
//   node .claude/skills/lookout/kit/narrow.mjs [#/route ...] [--width <px>] [--state <name or path>]
import { readFileSync } from 'node:fs';
import { open, ready, look, audit, startForge, F, BASE } from './lib.mjs';

// Read from the app itself, so a renamed or new settings page is never skipped.
const layout = readFileSync(new URL('../../../../src/data/settingsLayout.ts', import.meta.url), 'utf8');
const PAGES = [...(/SETTINGS_PAGES[^=]*= \[([\s\S]*?)\n\];/.exec(layout)?.[1] ?? '').matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1]);
if (PAGES.length < 5) throw new Error('No settings pages found in src/data/settingsLayout.ts');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const width = Number(flag('--width', 360));
const state = flag('--state', undefined);
const REST = 'rest bar';
const LONG_NAME = 'Underhand Grip Cable Lat Pulldown';
const list = args.length > 0 ? args : ['#/more', ...PAGES.flatMap((p) => [`#/more/${p}`, `#/more/${p}/geavanceerd`]), '#/koppelen/horloge', REST];

// Ticks off a set of the exercise with a long name, so that the bar stands there with that name.
async function restBar(page) {
  const exercise = page.locator('[data-exercise],section,article,li').filter({ has: page.locator(`[aria-label="Menu van ${LONG_NAME}"]`) }).last();
  await exercise.locator('[aria-label^="Gewicht, set 1"]').first().tap();
  for (const digit of ['4', '0']) await page.getByRole('button', { name: digit, exact: true }).last().tap();
  await exercise.locator('[aria-label="Set 1 gedaan"]').first().tap();
  await page.getByText(`Rust · ${LONG_NAME}`).waitFor({ timeout: 15000 });
}

async function measure(o, name) {
  const found = await look(o.page);
  const lines = [...found.cut.map((t) => `cut off: "${t}"`), ...found.spills.map((t) => `runs out of its box: "${t}"`)];
  if ((await audit(o.page)).overflow) lines.push('the page is wider than the phone');
  console.log(`[${width}] ${name}: ${lines.length === 0 ? 'nothing cut off' : lines.join(', ')}`);
  if (lines.length > 0) process.exitCode = 1;
}

for (const hash of list) {
  const o = hash === REST ? await startForge(width, { state }) : await open(width, { state });
  if (hash !== REST) await o.page.goto(BASE + hash);
  if (!(await ready(o.page))) { console.log(`[${width}] ${hash}: FAILED, no tap target at all. Did the screen load?`); process.exitCode = 1; }
  else {
    if (hash === REST) await restBar(o.page);
    await measure(o, hash);
    await o.page.screenshot({ path: `${F}narrow-${hash.replace(/[^a-z]+/g, ' ').trim().replaceAll(' ', '-')}-${width}.png` });
  }
  await o.browser.close();
}
