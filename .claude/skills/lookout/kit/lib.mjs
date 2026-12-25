// Lookout's fixed test kit: a browser at phone size with a processor slowed 4x, real touch, a made-up
// state (the strength demo program), an audit of tap targets, small text and overflow, and the measured look.
// Environment variables: LOOKOUT_PORT (default 4697), LOOKOUT_SHOTS (folder for screenshots).
// A state belongs to an origin with a port: another port gets a converted copy.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PORT = Number(process.env.LOOKOUT_PORT ?? 4697);
export const F = (process.env.LOOKOUT_SHOTS ?? join(process.cwd(), 'shots')) + '/';
mkdirSync(F, { recursive: true });
export const BASE = `http://localhost:${PORT}/ascend/`;

// `state` is the name after "state-" (default "strength") or the path of a separate file; the other made-up
// states come from scripts/app-map/make-states.mjs.
function stateFor(port, state = 'strength') {
  const source = state.includes('/') ? state : join(HERE, `state-${state}.json`);
  if (port === 4697 && !state.includes('/')) return source;
  const raw = readFileSync(source, 'utf8');
  const out = join(F, `${basename(source, '.json')}-${port}.json`);
  // A state saved on another port opens an empty app; on 4697 a named state is used as it is.
  const text = raw.replace(/http:\/\/localhost:\d+/g, `http://localhost:${port}`);
  // Written once: another screen may be reading the same file at this moment.
  if (!existsSync(out) || readFileSync(out, 'utf8') !== text) writeFileSync(out, text);
  return out;
}

// The fixed clock of the made-up states, the same as scripts/app-map/make-states.mjs#CLOCK. On the real date the
// app finds weeks without training and lays the sheet "Rustiger instap" over every screen. A backup by path
// (`state` with a /) uses the real clock, unless `clock` is a time; `clock: false` also turns it off for a named state.
export const CLOCK = '2026-10-31T08:00:00+01:00';

// `port` is for a second server beside the one of LOOKOUT_PORT (pair.mjs).
export async function open(w, { state, clock, port = PORT, ...opts } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState: stateFor(port, state), ...opts });
  const page = await ctx.newPage();
  if (clock !== false && (typeof clock === 'string' || !(state ?? '').includes('/'))) await page.clock.setFixedTime(new Date(typeof clock === 'string' ? clock : CLOCK));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  return { browser, ctx, page, cdp, errs, BASE: `http://localhost:${port}/ascend/` };
}

// Opens Forge on Bovenlichaam A of next week through "Vandaag al doen".
export async function startForge(w, opts) {
  const o = await open(w, opts);
  const { page } = o;
  await page.goto(BASE + '#/week'); await page.waitForTimeout(3500);
  await page.locator('[aria-label*="olgende"]').first().tap(); await page.waitForTimeout(1500);
  const r = page.locator('button[data-sheet-from]:has-text("Bovenlichaam")').first();
  await r.scrollIntoViewIfNeeded(); await r.tap(); await page.waitForTimeout(1000);
  await page.locator('[role=dialog] >> text=Vandaag al doen').first().tap(); await page.waitForTimeout(2500);
  return o;
}

// Tap targets under 44 px, text under 12 px, horizontal overflow.
export async function audit(page, rootSel) {
  return await page.evaluate((rootSel) => {
    const out = { overflow: document.documentElement.scrollWidth > innerWidth, small: [], tiny: [] };
    const root = (rootSel && document.querySelector(rootSel)) || document.body;
    root.querySelectorAll('button,a,[role=button],input').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.height < 43.5 || r.width < 43.5)) out.small.push((e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
    root.querySelectorAll('*').forEach((e) => { if (e.children.length === 0 && e.textContent.trim()) { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12 && e.getBoundingClientRect().width > 0) out.tiny.push(e.textContent.trim().slice(0, 20) + ' ' + fs); } });
    return out;
  }, rootSel);
}

// Real touch through CDP: from (x0,y0) to (x1,y1) in n steps with ms per step.
export async function swipe(cdp, page, x0, y0, x1, y1, n = 12, ms = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(ms); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export const rowIds = (page) => page.evaluate(() => [...document.querySelectorAll('[data-row-id]')].map((r) => r.dataset.rowId));

// The look, measured: what a judge would otherwise have to count by eye. Per finding a short line.
//   mint      two filled mint buttons within one screen height (one mint accent per screen)
//   unnamed   a tap target without a visible text or an aria-label
//   nested    a tap target inside another tap target (which of the two answers the tap?)
//   upper     a button in capitals
//   dashes    visible text with U+2013 or U+2014
//   cut       text that is cut off with an ellipsis or by its box
//   spills    text that runs out of its own box sideways, over what stands beside it
// A layer under an open sheet or under Forge does not count: only what the user can reach.
export async function look(page, rootSel) {
  return await page.evaluate((rootSel) => {
    const root = (rootSel && document.querySelector(rootSel)) || [...document.querySelectorAll('[role=dialog]')].at(-1) || document.body;
    const seen = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && Number(s.opacity) > 0 && !e.closest('[inert],[aria-hidden="true"]'); };
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim();
    const TAP = 'button,a[href],[role=button],[role=switch],[role=tab],[role=checkbox],[role=radio]';
    const taps = [...root.querySelectorAll(TAP)].filter(seen);
    const out = { mint: [], unnamed: [], nested: [], upper: [], dashes: [], cut: [], spills: [] };

    // The fill of the primary button, read from the token so a change of the token moves with it.
    const probe = document.createElement('i'); probe.style.background = 'var(--color-action-fill)'; document.body.append(probe);
    const fill = getComputedStyle(probe).backgroundColor; probe.remove();
    const filled = taps.filter((e) => getComputedStyle(e).backgroundColor === fill && !e.disabled)
      .map((e) => ({ label: name(e).slice(0, 30), y: Math.round(e.getBoundingClientRect().top + scrollY) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < filled.length; i++) if (filled[i].y - filled[i - 1].y < innerHeight) out.mint.push(`"${filled[i - 1].label}" and "${filled[i].label}" ${filled[i].y - filled[i - 1].y} px apart`);

    for (const e of taps) {
      const n = name(e);
      if (!n && !e.getAttribute('aria-labelledby') && !e.title) out.unnamed.push(e.outerHTML.slice(0, 60));
      if (e.parentElement?.closest(TAP)) out.nested.push(`"${n.slice(0, 30)}" inside "${name(e.parentElement.closest(TAP)).slice(0, 30)}"`);
      if (e.matches('button,[role=button]') && n && (getComputedStyle(e).textTransform === 'uppercase' || (/\p{Lu}{4}/u.test(n) && n === n.toUpperCase()))) out.upper.push(n.slice(0, 30));
    }

    root.querySelectorAll('*').forEach((e) => {
      if (e.children.length > 0 || !e.textContent.trim() || !seen(e)) return;
      const t = e.textContent.trim();
      if (/[\u2013\u2014]/.test(t)) out.dashes.push(t.slice(0, 30));
      const s = getComputedStyle(e);
      if (s.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || (s.whiteSpace !== 'nowrap' && e.scrollHeight > e.clientHeight + 2 && s.webkitLineClamp === 'none'))) out.cut.push(t.slice(0, 30));
      else if (s.overflow === 'visible') {
        const range = document.createRange(); range.selectNodeContents(e);
        const box = e.getBoundingClientRect();
        if ([...range.getClientRects()].some((r) => r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1))) out.spills.push(t.slice(0, 30));
      }
    });
    return out;
  }, rootSel);
}

// Every tap target of the screen, in the order of the page: its name and whether it is switched off.
export const TAP = 'button,a[href],[role=button],[role=switch],[role=tab]';
const reachable = `(TAP) => [...([...document.querySelectorAll('[role=dialog]')].at(-1) || document.body).querySelectorAll(TAP)]
  .filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]'); })`;
export const tapTargets = (page) => page.evaluate(`(${reachable})(${JSON.stringify(TAP)}).map((e, i) => ({ i, off: e.disabled || e.getAttribute('aria-disabled') === 'true', here: e.hasAttribute('aria-current'),
  leaves: e.matches('a[href]') && !e.getAttribute('href').startsWith('#'), label: (e.getAttribute('aria-label') || e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40) }))`);
// Brings tap target i into view and gives its centre.
export const tapPoint = (page, i) => page.evaluate(`(() => { const e = (${reachable})(${JSON.stringify(TAP)})[${i}]; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);

// What the user can see or is told: the address, the text, the states of controls and what has the focus.
export const signature = (page) => page.evaluate(() => location.hash + '|' + document.body.innerText + '|'
  + [...document.querySelectorAll('[aria-pressed],[aria-expanded],[aria-checked],[aria-selected],[aria-current],[role=dialog],[open],input,textarea,select')]
    .map((e) => e.tagName + (e.getAttribute('aria-pressed') ?? '') + (e.getAttribute('aria-expanded') ?? '') + (e.getAttribute('aria-checked') ?? '') + (e.getAttribute('aria-selected') ?? '') + (e.getAttribute('aria-current') ?? '') + (e.value ?? '') + (e.checked ?? '')).join(',')
  + '|' + document.querySelectorAll('*').length + '|' + scrollY);

// Waits until the screen has tap targets and their number holds still, instead of a fixed sleep that a slow start
// outruns. Gives the number; 0 means the screen never came, and a check on it says nothing.
export async function ready(page, limitMs = 30000) {
  let last = -1;
  for (const end = Date.now() + limitMs; Date.now() < end;) {
    await page.waitForTimeout(1000);
    const n = (await tapTargets(page)).length;
    if (n > 0 && n === last) return n;
    last = n;
  }
  return Math.max(last, 0);
}

// One step to a sheet or a state of the screen: a tap on the first element with this text, or "css:<selector>".
export async function tapStep(page, step) {
  const target = step.startsWith('css:') ? page.locator(step.slice(4)) : page.getByText(step);
  await target.first().tap({ timeout: 15000 });
  await page.waitForTimeout(2000);
}

// A screenshot of the whole screen, also what is below the fold. The app scrolls inside its own frame, so Playwright's
// `fullPage` stops at the first screen height: the kit makes the window as tall as the content for the picture and
// puts it back. Capped at twelve screens.
export async function fullShot(page, path) {
  const size = page.viewportSize();
  const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')]
    .filter((e) => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))
    .map((e) => e.scrollHeight - e.clientHeight)));
  if (extra > 0) { await page.setViewportSize({ width: size.width, height: Math.min(size.height + extra, size.height * 12) }); await page.waitForTimeout(400); }
  await page.screenshot({ path, fullPage: true });
  if (extra > 0) await page.setViewportSize(size);
}
