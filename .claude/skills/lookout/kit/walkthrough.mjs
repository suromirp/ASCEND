// The fixed walk-through: every tab at 360, 390 and 412 px, screenshot, audit, the measured
// look and console. Usage:
//   node .claude/skills/lookout/kit/walkthrough.mjs [tab ...]   (default: all five and Forge)
import { open, ready, audit, look, fullShot, startForge, F, BASE } from './lib.mjs';

const TABS = { today: '#/', week: '#/week', standing: '#/stand', ascend: '#/ascend', logbook: '#/history' };
const asked = process.argv.slice(2);
const list = asked.length > 0 ? asked : [...Object.keys(TABS), 'forge'];
for (const w of [360, 390, 412]) {
  for (const tab of list) {
    const o = tab === 'forge' ? await startForge(w) : await open(w);
    if (tab !== 'forge') { await o.page.goto(BASE + TABS[tab]); await o.page.waitForTimeout(3000); }
    if (!(await ready(o.page))) { console.log(`[${w}] ${tab}: FAILED, no tap target at all`); process.exitCode = 1; }
    // The first screen as the phone shows it, and the whole screen for the judge of the look.
    await o.page.screenshot({ path: `${F}${tab}-${w}.png` });
    const a = await audit(o.page);
    console.log(`[${w}] ${tab}: overflow ${a.overflow}, small targets ${a.small.length}, small text ${a.tiny.length}, console ${o.errs.length}`);
    for (const [kind, found] of Object.entries(await look(o.page))) for (const line of found) console.log(`   look, ${kind}: ${line}`);
    for (const e of o.errs) console.log(`   ${e}`);
    if (tab !== 'forge') await fullShot(o.page, `${F}${tab}-${w}-heel.png`);
    await o.browser.close();
  }
}
