// The running screen above the lock screen, the notification, the arrival time and the sounds: the web and the app of this branch.
// Temporary, on this branch only: the way from the Briefing to a guided run, with the web version that is online now.
import { _android as android } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const PKG = 'app.ascend.training.debug';
const OUT = process.env.OUT ?? 'out';
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => { const l = `${((Date.now() - t0) / 1000).toFixed(1)}s ${a.join(' ')}`; process.stdout.write(l + '\n'); fs.appendFileSync(`${OUT}/log.txt`, l + '\n'); };
const adb = (...a) => { try { return execFileSync('adb', a, { encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26 }); } catch (e) { return `ERR ${e.message.slice(0, 200)}`; } };
const sh = (c) => adb('shell', c);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const START = { lat: 52.09, lon: 5.35 };
let here = START;
const geo = (p, mps = 0) => { here = p; adb('emu', 'geo', 'fix', String(p.lon), String(p.lat), '10', '10', (mps * 1.94384).toFixed(2)); };
const results = [];
const check = (name, ok, note = '') => { results.push([ok, name]); log(ok ? 'PASS' : 'FAIL', name, note); };
const png = (n) => { try { fs.writeFileSync(`${OUT}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 30000 })); } catch { log('no screenshot', n); } };
function tapText(re) {
  sh('uiautomator dump /sdcard/u.xml');
  const xml = sh('cat /sdcard/u.xml');
  for (const m of xml.matchAll(/<node [^>]*>/g)) {
    const text = /text="([^"]*)"/.exec(m[0])?.[1] ?? '';
    if (!re.test(text)) continue;
    const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0]).slice(1).map(Number);
    sh(`input tap ${(b[0] + b[2]) >> 1} ${(b[1] + b[3]) >> 1}`);
    log('phone dialog:', text);
    return text;
  }
}
adb('root'); await sleep(5000); sh('settings put global auto_time 0'); { const t = new Date().toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', second: '2-digit' }).split(':'); log('date', sh(`date 1227${t[0]}${t[1]}2026.${t[2]}`).trim()); }
const [device] = await android.devices();
log(device.model(), 'sdk', sh('getprop ro.build.version.sdk').trim(), sh('dumpsys package com.google.android.webview | grep versionName').trim().split('\n')[0]);
device.setDefaultTimeout(60000);
let p;
const attach = async () => { const w = await device.webView({ pkg: PKG }); p = await w.page(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => log('PAGEERROR', e.message.slice(0, 200))); };
const text = () => p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ')).catch((e) => `no page ${e.message.slice(0, 80)}`);
const click = async (name, wait = 900, opt = {}) => { try { await p.getByRole('button', { name, ...opt }).last().click({ timeout: 12000 }); } catch { log('no button', String(name), (await text()).slice(-400)); } await sleep(wait); };
const running = () => /RouteCueService/.test(sh(`dumpsys activity services ${PKG}`));
const notice = () => { const d = sh('dumpsys notification --noredact'); const i = d.indexOf(`pkg=${PKG}`); const m = /android\.title=\S+ \(([^)]*)\)/.exec(i < 0 ? '' : d.slice(i, i + 6000)); return m?.[1]; };
const awake = () => /mWakefulness=(\w+)/.exec(sh('dumpsys power | grep mWakefulness='))?.[1];
const uid = () => /userId=(\d+)|uid=(\d+)/.exec(sh(`dumpsys package ${PKG} | grep -m1 -E "userId=|uid="`))?.slice(1).find(Boolean);
const vibes = () => (sh('dumpsys vibrator_manager').match(new RegExp(PKG.replaceAll('.', '\\.'), 'g')) ?? []).length;
const focus = () => sh('dumpsys audio').split('\n').filter((l) => l.includes(PKG) && /requestAudioFocus/.test(l)).length;
const players = () => { const u = uid(); return sh('dumpsys audio').split('\n').filter((l) => new RegExp(`u/pid:${u}/`).test(l) && /new player|state:started|event:started/.test(l)).length; };

const logs = () => sh(`run-as ${PKG} ls files/run-log`).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('ascend-loop'));
const rows = () => { const last = logs().sort().at(-1); return last ? sh(`run-as ${PKG} cat files/run-log/${last}`).split('\n').map((l) => l.trim()).filter(Boolean) : []; };
const feed = setInterval(() => { if (!moving) geo(here); }, 1000);
let moving = false;
const lockState = () => sh('dumpsys window policy').split('\n').filter((l) => /showing=|occluded=|KeyguardShowing|KeyguardOccluded/i.test(l)).map((l) => l.trim()).join(' ').slice(0, 300) + ' ' + (sh('dumpsys activity activities | grep -iE "mKeyguardShowing|mOccluded|Occluding"').replace(/\s+/g, ' ').slice(0, 200));
const occluded = () => /occluded=true|mOccluded=true/i.test(lockState());
const lockOn = async () => { log('pin:', sh('locksettings set-pin 1234').trim()); await sleep(1000); };
const code = async () => { sh('input text 1234'); await sleep(500); sh('input keyevent KEYCODE_ENTER'); await sleep(3000); };
const lockOff = async () => { sh('input keyevent KEYCODE_WAKEUP'); await sleep(800); sh('wm dismiss-keyguard'); await sleep(1500); await code(); log('pin off:', sh('locksettings clear --old 1234').trim()); await sleep(1000); };
try {
  adb('logcat', '-c');
  for (const r of ['COARSE', 'FINE']) sh(`pm grant ${PKG} android.permission.ACCESS_${r}_LOCATION`);
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`);
  await sleep(8000);
  await attach();
  await sleep(4000);
  for (let i = 0; i < 10; i++) {
    const v = p.getByRole('button', { name: /^(Verder|Overslaan|Niet nu|Begrepen|Later)$/ }).first();
    if (!(await v.isVisible().catch(() => false))) break;
    await v.click().catch(() => {}); await sleep(900);
  }
  const again = async () => { sh(`am force-stop ${PKG}`); await sleep(2000); sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(4000); };
  // Made-up trainings, with a long run today.
  const seed = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8'));
  await p.evaluate(async (data) => {
    const db = await new Promise((ok, no) => { const q = indexedDB.open('ascend-db'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const t = db.transaction([...db.objectStoreNames], 'readwrite');
    for (const n of db.objectStoreNames) { const st = t.objectStore(n); st.clear(); for (const [v, k] of data.stores[n] ?? []) { if (k === undefined) st.put(v); else st.put(v, k); } }
    await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = () => no(t.error); }); db.close();
  }, seed);
  await again();
  const quiet = async () => { for (let i = 0; i < 8; i++) { const v = p.getByRole('button', { name: /^(Verder|Overslaan|Niet nu|Begrepen|Later)$/ }).first(); if (!(await v.isVisible().catch(() => false))) break; await v.click().catch(() => {}); await sleep(1200); } };
  await quiet(); log('start:', (await text()).slice(0, 600)); png('1-start');
  const dialogs = async (n = 4) => { for (let i = 0; i < n; i++) { if (!tapText(/^(While using the app|Allow|Only this time)$/)) break; await sleep(1200); } };
  await p.getByRole('link', { name: /Meer: inst/ }).click(); await sleep(1200); await click(/^De app/); await click(/^Plaats/);
  await p.getByText('Volgt je locatie').last().click(); await sleep(2000);
  await p.getByPlaceholder('Een plaatsnaam').fill('Utrecht'); await p.keyboard.press('Enter'); await sleep(6000);
  await p.getByRole('button', { name: /^Utrecht/ }).first().click(); await sleep(4000);
  await p.evaluate(() => (location.hash = '#/')); await sleep(3000); await quiet();

  await click(/^Briefing: Lange duurloop/, 2500); png('2-briefing'); log('briefing:', (await text()).slice(-700));
  // The Briefing itself asks where the route starts, and runs it.
  const loop = () => p.getByRole('button', { name: 'Loop deze route' });
  const ready = async () => { const b = loop(); return (await b.count()) > 0 && (await b.last().isEnabled().catch(() => false)); };
  await click(/^Vanaf hier/, 3000); await dialogs(); png('2b-searching');
  for (let i = 0; i < 80 && !(await ready()); i++) {
    tapText(/^(While using the app|Allow)$/);
    if (i % 12 === 11) { log('still no route', (await text()).slice(0, 500)); png(`2b-${i}`); if (await p.getByRole('button', { name: /^Opnieuw/ }).count()) await click(/^Opnieuw/, 1000); }
    await sleep(2500);
  }
  check('the Briefing gives a route to run', await ready(), (await text()).slice(0, 400)); png('2c-route');
  await loop().last().click();
  const start = p.getByRole('button', { name: 'Start', exact: true });
  // The outside planner is often busy for a runner: the screen tries again by itself, and after that a person taps.
  const startReady = async () => {
    for (let i = 0; i < 300; i++) {
      if (await start.isVisible().catch(() => false) && await start.isEnabled().catch(() => false)) return;
      const again = p.getByRole('button', { name: 'Opnieuw proberen' });
      if (await again.isVisible().catch(() => false)) { log('planner busy, waiting'); await sleep(60000); await again.click().catch(() => {}); }
      await sleep(3000);
    }
    throw new Error('the planner stayed busy');
  };
  await startReady(); check('the start screen has its turns and Start', true);
  await sleep(1500); png('3-start-screen'); log('screen:', (await text()).slice(-500));

  const M = 111195; const dist = (a, b) => Math.hypot((b.lat - a.lat) * M, (b.lon - a.lon) * M * Math.cos((a.lat * Math.PI) / 180));
  // The line that was found last, which is the one on the Start screen. A kept route asks its turns again and can get another line.
  let run, along, turns;
  const readLine = async () => {
    run = (await p.evaluate(() => JSON.parse(localStorage.getItem('ascend.foundTurns') ?? 'null')))?.[0]?.line;
    if (!run) throw new Error('no turns found');
    along = [0]; for (let i = 1; i < run.points.length; i++) along.push(along[i - 1] + dist(run.points[i - 1], run.points[i]));
    // Straight on has no cue, so walking there proves nothing.
    turns = run.hints.filter((h) => h.kind !== 'straight').map((h) => Math.round(along[h.at]));
    log('loop', Math.round(along.at(-1)), 'm, turns at', turns.join(','), run.hints.map((h) => h.kind).join(','));
  };
  await readLine();
  const at = (m) => { let i = along.findIndex((a) => a >= m); if (i < 1) i = 1; const f = Math.min(1, (m - along[i - 1]) / (along[i] - along[i - 1] || 1)); const [a, b] = [run.points[i - 1], run.points[i]]; return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }; };
  geo(at(0));

  const press = async () => { await startReady(); await p.getByRole('button', { name: 'Start', exact: true }).click(); for (let i = 0; i < 6 && !running(); i++) { await sleep(1200); tapText(/^(While using the app|Allow|Precise)$/); } await sleep(2000); };
  await p.getByRole('switch', { name: 'Testmodus' }).click(); await sleep(600);
  const SPEED = 4; let m = 0;
  const go = async (to) => { moving = true; while (m < to) { const s = Date.now(); m = Math.min(to, m + SPEED); geo(at(m), SPEED); await sleep(Math.max(0, 1000 - (Date.now() - s))); } moving = false; };
  await press();
  check('second start works', running());
  await go(60); sh('input keyevent KEYCODE_HOME'); await sleep(1500);
  sh('cmd statusbar expand-notifications'); await sleep(2500); png('8-notification');
  if (!tapText(/^(Stoppen|STOPPEN)$/)) {
    // Folded in, the button is behind the arrow of the notification, the lowest one there.
    const xml = sh('uiautomator dump /sdcard/u.xml; cat /sdcard/u.xml');
    const arrow = [...xml.matchAll(/<node [^>]*(?:expand_button|content-desc="Expand")[^>]*>/g)].map((n) => /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n[0]).slice(1).map(Number)).sort((a, b) => b[1] - a[1])[0] ?? [936, 1080, 992, 1140];
    log('arrow', arrow); sh(`input tap ${(arrow[0] + arrow[2]) >> 1} ${(arrow[1] + arrow[3]) >> 1}`); await sleep(2000); png('8b-unfolded');
    if (!tapText(/^(Stoppen|STOPPEN)$/)) log('no Stoppen in the notification');
  }
  await sleep(3000); check('stop in the notification: the service is gone', !running());
  sh('cmd statusbar collapse'); sh(`am start -n ${PKG}/app.ascend.training.MainActivity`); await sleep(4000);
  png('9-back'); log('screen:', (await text()).slice(-300));
  check('back in the app: it says the cues stopped', /Seintjes gestopt|gestopt/.test(await text()));
  check('stop in the notification: the log says so', /"end":"notification"/.test(rows().at(-1)), rows().at(-1));
  fs.writeFileSync(`${OUT}/run-log-voice.txt`, rows().join('\n') + '\n');
  log('heard:', rows().filter((l) => l.includes('"heard"')).join(' '));
  await click('Klaar', 1500, { exact: true });
  // The run ends while the phone is locked: the lock screen comes back, nothing of the app stays above it.
  m = 0; geo(at(0)); await click('Loop deze route', 3000); await press(); await go(40); await lockOn();
  sh('input keyevent KEYCODE_SLEEP'); await sleep(2500); sh('input keyevent KEYCODE_WAKEUP'); await sleep(2500); const above = occluded();
  await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'stop', {})); for (let i = 0; i < 10 && occluded(); i++) await sleep(1000); png('l10-ended-locked');
  check('the run ends while locked: the lock screen is back', above && !occluded(), lockState());
  await lockOff(); sh(`am start -n ${PKG}/app.ascend.training.MainActivity`); await sleep(3000);
  check('unlocked again: the app says the cues stopped', /Seintjes gestopt/.test(await text()));
  await click('Klaar', 2000, { exact: true });
  // The same with the screen off, as in a pocket.
  m = 0; geo(at(0)); await click('Loop deze route', 3000); await press(); await go(40); await lockOn();
  sh('input keyevent KEYCODE_SLEEP'); await sleep(2500);
  await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'stop', {})); await sleep(3000); sh('input keyevent KEYCODE_WAKEUP'); await sleep(3000); png('l11-ended-dark');
  check('the run ends with the screen off: the lock screen is back', !occluded(), lockState());
  await lockOff(); sh(`am start -n ${PKG}/app.ascend.training.MainActivity`); await sleep(3000); await click('Klaar', 2000, { exact: true });
  const more = logs().length;
  // Killed halfway: what was written stays.
  m = 0; geo(at(0)); await click('Loop deze route', 3000); await press(); await go(60);
  sh(`am force-stop ${PKG}`); await sleep(1500);
  check('app killed: the log is still there', logs().length === more + 1 && rows().length > 10 && !/"end"/.test(rows().at(-1)), rows().length);
} catch (e) {
  check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); log((p ? await text() : '').slice(-600));
}
clearInterval(feed);
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
fs.writeFileSync(`${OUT}/audio.txt`, sh('dumpsys audio')); fs.writeFileSync(`${OUT}/vibrator.txt`, sh('dumpsys vibrator_manager')); fs.writeFileSync(`${OUT}/notice.txt`, sh('dumpsys notification --noredact').slice(0, 200000));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /AndroidRuntime.*Process: app\.ascend|ANR in app\.ascend|libc.*Fatal signal.*ascend/.test(l));
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
