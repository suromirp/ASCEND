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
const LINE = JSON.parse(fs.readFileSync(process.env.LINE, 'utf8'));
const START = LINE.points[0];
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
const [device] = await android.devices();
log(device.model(), 'sdk', sh('getprop ro.build.version.sdk').trim(), sh('dumpsys package com.google.android.webview | grep versionName').trim().split('\n')[0]);
device.setDefaultTimeout(60000);
let p;
const attach = async () => { const w = await device.webView({ pkg: PKG }); p = await w.page(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => log('PAGEERROR', e.message.slice(0, 200))); for (const [ev, say] of [['request', () => 'asked'], ['response', (r) => String(r.status())], ['requestfailed', (r) => `failed ${r.failure()?.errorText}`]]) p.on(ev, (r) => { if (/brouter|valhalla/.test(r.url())) log('net', say(r), new URL(r.url()).host, (ev === 'response' ? r.request() : r).method()); }); };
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

// A public street plan. Off the route in the pocket: does the app get a new route by itself, and does the phone follow it?
const R = Math.PI / 180;
const far = (a, b) => Math.hypot((b.lat - a.lat) * 111195, (b.lon - a.lon) * 111195 * Math.cos(a.lat * R));
const onto = (pts, m) => { let t = 0; for (let i = 1; i < pts.length; i++) { const d = far(pts[i - 1], pts[i]); if (t + d >= m && d > 0) { const f = (m - t) / d; return { lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * f, lon: pts[i - 1].lon + (pts[i].lon - pts[i - 1].lon) * f }; } t += d; } return pts.at(-1); };
const SPEED = 3;
const step = async (p) => { moving = true; const s = Date.now(); geo(p, SPEED); await sleep(Math.max(0, 1000 - (Date.now() - s))); moving = false; };
const run = async (pts, from, to) => { for (let m = from; m < to; m += SPEED) await step(onto(pts, m)); };
const json = () => rows().map((l) => { try { return JSON.parse(l); } catch { return {}; } });
const routes = () => json().filter((r) => r.line);
const heard = (n) => json().slice(n).filter((r) => r.cue || r.heard || r.event).map((r) => `${Math.round(r.ms / 1000)}s ${r.cue ?? r.heard ?? r.event}`);
const display = () => /Display Power: state=(\w+)/.exec(sh('dumpsys power | grep "Display Power"'))?.[1] ?? /mScreenState=(\w+)/.exec(sh('dumpsys display | grep mScreenState='))?.[1];
const start = async () => { geo(START); await sleep(1500); const out = await p.evaluate(async (line) => { try { const o = await window.Capacitor.nativePromise('RouteCues', 'start', { line: line.points.map((a) => [a.lat, a.lon]), cues: [], sounds: {}, vibrate: true, leadSec: 8, language: 'nl-NL', log: { proof: 'new route' }, texts: { channel: 'Proef', stop: 'Stoppen', waiting: 'Wacht', testMode: 'Test', distance: '{m} m', distanceKm: '{km} km', left: '{km} km', back: '{time}', saver: 'Spaarstand', labels: { left: 'Links', right: 'Rechts' } }, signs: {} }); localStorage.setItem('ascend.guidedRun', JSON.stringify(line)); location.reload(); return JSON.stringify(o ?? {}); } catch (e) { return 'refused ' + e.message; } }, LINE).catch((e) => e.message.slice(0, 80)); log('start', out); await sleep(9000); await attach().catch((e) => log('attach', e.message.slice(0, 100))); await sleep(4000); };
const native = (m, o = {}) => p.evaluate(([m, o]) => window.Capacitor.nativePromise('PhoneRoutes', m, o), [m, o]);
const flight = async (on) => { log('flight mode', String(on), sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`).trim()); await sleep(on ? 3000 : 12000); };
const until = async (what, ms, f) => { const s = Date.now(); while (Date.now() - s < ms) { const v = await f().catch(() => undefined); if (v) return v; await sleep(400); } log('waited in vain:', what); return undefined; };
const says = (re, ms) => until(String(re), ms, async () => re.test(await text()));
const PLACES = ['3.61,51.50', '4.90,52.37', '5.70,50.85', '5.97,52.21', '6.57,53.22', '6.89,52.22', '5.11,52.09', '4.75,53.05'];
const question = (at) => { const [lon, lat] = at.split(',').map(Number); return `lonlats=${at}|${(lon + 0.02).toFixed(4)},${(lat + 0.01).toFixed(4)}|${(lon + 0.02).toFixed(4)},${(lat - 0.008).toFixed(4)}|${at}&profile=hiking-mountain&profile:consider_noise=1&profile:turnInstructionMode=2&alternativeidx=0&format=geojson`; };
const metres = (t) => Number(/"track-length": "(\d+)"/.exec(t)?.[1]);
const kept = () => sh(`run-as ${PKG} sh -c 'du -sk no_backup files 2>/dev/null'`).trim().replace(/\s+/g, ' ');
const openSheet = async () => { await p.evaluate(() => { location.hash = '#/more/app'; }); await sleep(2500); await p.locator('[data-row="zonder-internet"] button, [data-row="zonder-internet"]').first().click({ timeout: 15000 }); await sleep(1500); };
try {
  for (const r of ['COARSE', 'FINE']) sh(`pm grant ${PKG} android.permission.ACCESS_${r}_LOCATION`);
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('settings put system screen_off_timeout 1800000');
  sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  for (let i = 0; i < 12 && /welkom/i.test(await text()); i++) { await p.getByText(/^(Niet nu|Sla over|Naar de app|Verder|Klaar|Begrepen|Later)$/).first().click({ timeout: 4000 }).catch(() => undefined); await sleep(900); }
  log('first', JSON.stringify(await native('check')));
  await openSheet(); await says(/107 MB|10\d MB/, 25000); png('o1-empty'); check('the size stands there before a tap', /1\d\d MB/.test(await text()), (await text()).slice(-400));
  await click('Ophalen', 500, { exact: true }); if (/Toch ophalen/.test(await text())) { log('asks first: no wifi'); await click('Toch ophalen', 100); }
  const part = await until('8 MB in', 60000, async () => { const c = await native('check'); return c.have > 8e6 && c.fetching ? c : undefined; });
  await flight(true); png('o2-broken');
  const broken = await until('stopped', 60000, async () => { const c = await native('check'); return c.fetching ? undefined : c; });
  check('a broken download keeps what is in', !!part && broken?.have >= part.have && !broken.ready, `${part?.have} ${broken?.have} ${(await text()).slice(-300)}`);
  sh(`am force-stop ${PKG}`); await flight(false); sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  const again = await native('check'); check('also after the app was closed', again.have === broken?.have, String(again.have));
  await openSheet(); await says(/Verder ophalen/, 20000); png('o3-half');
  await click('Verder ophalen', 300); if (/Toch ophalen/.test(await text())) await click('Toch ophalen', 100);
  const on = await until('going on', 30000, async () => { const c = await native('check'); return c.fetching && c.have > 0 ? c : undefined; });
  check('it goes on where it was', on?.have >= (broken?.have ?? Infinity), String(on?.have));
  check('ready', !!(await says(/Klaar voor gebruik/, 300000)), JSON.stringify(await native('check')).slice(0, 200)); png('o4-ready'); log('kept', kept());
  // The same question online and on the phone, one at a time.
  for (const at of PLACES.slice(0, 3)) {
    const own = await native('ask', { query: question(at), limitMs: 6000 });
    const online = () => p.evaluate(async (q) => (await fetch(`https://brouter.de/brouter?${q}`)).text(), question(at)).catch((e) => e.message);
    let net = await online(); await sleep(5000);
    // Crowded is no difference.
    for (let i = 0; i < 2 && /killed|watchdog|overload/i.test(net); i++) { await sleep(15000); net = await online(); }
    check(`the same way as online at ${at}`, Math.abs(metres(own.text) - metres(net)) <= 0.02 * metres(net), `${metres(own.text)} ${metres(net)} ${net.slice(0, 80).replace(/\s+/g, ' ')}`);
  }
  await click('Plek kiezen', 1500); await p.locator('input:visible').first().fill('Surhuisterveen'); await sleep(3000); png('o5-place');
  await p.getByRole('button', { name: /Surhuisterveen/ }).first().click({ timeout: 12000 }).catch(async (e) => log('no place', e.message.slice(0, 100), (await text()).slice(-400))); await sleep(500);
  if (/Toch ophalen/.test(await text())) await click('Toch ophalen', 100);
  check('the map around a place is kept', !!(await says(/Vernieuwen/, 180000)), (await text()).slice(-500)); png('o6-map');
  log('where', sh(`run-as ${PKG} sh -c 'du -k app_webview | sort -rn | head -14'`).trim().replace(/\n/g, ' | '));
  await flight(true);
  check('the page knows there is no internet', await p.evaluate(() => !navigator.onLine));
  const ms = []; let good = 0;
  for (const at of PLACES) { const s = Date.now(); const a = await native('ask', { query: question(at), limitMs: 1500 }); ms.push(Date.now() - s); if (a.status === 200 && metres(a.text) > 1000) good++; else log('no route', at, a.status, a.text.slice(0, 120)); }
  check('eight places in flight mode', good === 8, ms.join(' '));
  sh(`am force-stop ${PKG}`); sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  await start(); check('the run goes without internet', running(), (await text()).slice(0, 200)); await sleep(8000); png('r1-start');
  await run(LINE.points, 0, 300); png('r2-on');
  await lockOn(); sh('settings put global stay_on_while_plugged_in 0'); sh('input keyevent KEYCODE_SLEEP'); await sleep(3000);
  check('the screen is off', awake() !== 'Awake', `${awake()} ${display()}`);
  const a = onto(LINE.points, 300); const k = Math.cos(a.lat * R); const b = { lat: a.lat + 60 / 111195, lon: a.lon + 90 / 111195 / k };
  let n = json().length; await run([a, b], 0, far(a, b)); const left = Date.now();
  let made; for (let i = 0; i < 70 && !(made = routes()[1]); i++) await step({ lat: b.lat + ((i % 4) * 1.5) / 111195, lon: b.lon });
  check('a new route with the screen off and no internet', !!made, `${((Date.now() - left) / 1000).toFixed(1)} s, ${heard(n).join(' ; ')}`);
  if (made) {
    const pts = made.line.map(([lat, lon]) => ({ lat, lon })); const ahead = pts.slice(made.jumps?.[0]);
    n = json().length; await run(ahead, 0, 300);
    const later = heard(n); check('the phone follows it', later.some((l) => / on$/.test(l)) && !later.some((l) => / off$/.test(l)), later.join(' ; '));
    sh('input keyevent KEYCODE_WAKEUP'); await sleep(5000); png('r3-new'); log('screen', (await text()).slice(0, 300));
  }
  fs.writeFileSync(`${OUT}/run-log.txt`, rows().join('\n') + '\n');
  await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'stop', {})); await lockOff(); await sleep(2000);
  await native('remove'); const gone = await native('check'); check('removing leaves nothing', !gone.ready && gone.have === 0, kept());
} catch (e) { check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); log((await text().catch(() => '')).slice(0, 600)); }
clearInterval(feed);
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /AndroidRuntime.*Process: app\.ascend|ANR in app\.ascend|libc.*Fatal signal.*ascend/.test(l));
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
