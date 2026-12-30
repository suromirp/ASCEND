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
const SEC = [20, 25, 0, 40];
const PARTS = [['warmup', 1], ['test', 3], ['race', 3], ['easy', 2]];
const start = async () => { geo(START); await sleep(1500); const out = await p.evaluate(async ({ line, sec, parts }) => { try { const say = Object.fromEntries([0, 1, 2, 3, 4].map((i) => ['step' + i, { say: 'Stap ' + i }])); const c = await window.Capacitor.nativePromise('RouteCues', 'check', {}); await window.Capacitor.nativePromise('RouteCues', 'start', { line: line.points.map((a) => [a.lat, a.lon]), cues: [], sounds: say, steps: sec, vibrate: true, leadSec: 8, language: 'nl-NL', log: { proof: 'steps' }, texts: { channel: 'Proef', stop: 'Stoppen', waiting: 'Wacht', testMode: 'Test', distance: '{m} m', distanceKm: '{km} km', left: '{km} km', back: '{time}', saver: 'Spaarstand', labels: { left: 'Links', right: 'Rechts' } }, signs: {} }); localStorage.setItem('ascend.guidedRun', JSON.stringify({ ...line, steps: parts.map(([part, zone], i) => ({ part, zone, ...(sec[i] ? { seconds: sec[i] } : {}) })) })); location.reload(); return JSON.stringify(c); } catch (e) { return 'refused ' + e.message; } }, { line: LINE, sec: SEC, parts: PARTS }).catch((e) => e.message.slice(0, 80)); log('start', out); };
const steps = () => json().filter((r) => /^step/.test(r.heard ?? r.event ?? '')).map((r) => `${(r.ms / 1000).toFixed(1)}s ${r.heard ? 'heard ' + r.heard + ' ' + r.how : r.event}`);
const status = () => p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'status', {})).catch((e) => ({ error: e.message }));
try {
  for (const r of ['COARSE', 'FINE']) sh(`pm grant ${PKG} android.permission.ACCESS_${r}_LOCATION`);
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('settings put system screen_off_timeout 1800000');
  sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  await start(); await sleep(1500);
  sh('settings put global stay_on_while_plugged_in 0'); await lockOn(); sh('input keyevent KEYCODE_SLEEP'); await sleep(1000);
  check('the screen is off', awake() !== 'Awake', `${awake()} ${display()}`);
  await run(LINE.points, 0, 180);
  log('steps', steps().join(' ; '));
  const at = (k) => json().find((r) => r.heard === k)?.ms / 1000;
  check('step 1 on time with the screen off', Math.abs(at('step1') - 20) < 3, String(at('step1')));
  check('step 2 on time with the screen off', Math.abs(at('step2') - 45) < 3, String(at('step2')));
  check('a step without a time waits', at('step3') === undefined || Number.isNaN(at('step3')));
  check('still off', awake() !== 'Awake', awake());
  sh('input keyevent KEYCODE_WAKEUP'); await sleep(2500); await attach().catch((e) => log('attach', e.message.slice(0, 100))); await sleep(2500);
  const s = await status(); log('status', JSON.stringify({ step: s.step, left: s.stepLeftSec, gone: s.stepSec }));
  check('the screen knows the step', s.step === 2 && s.stepLeftSec === undefined); png('n1-step'); log('screen', (await text()).slice(-400));
  await click('Nu beginnen', 1500); let u = await status(); check('a tap goes on above the lock', u.step === 3, JSON.stringify(u.step)); png('n2-tapped');
  sh('input keyevent KEYCODE_SLEEP'); await run(LINE.points, 180, 320); log('steps', steps().join(' ; '));
  check('the last step and the end are said', at('step3') > 0 && Math.abs(at('step4') - at('step3') - 40) < 4, `${at('step3')} ${at('step4')}`);
  check('the run goes on after it', running()); 
  sh('input keyevent KEYCODE_WAKEUP'); await sleep(2500); u = await status(); check('over', u.step === 4, JSON.stringify(u.step)); png('n3-over');
  fs.writeFileSync(`${OUT}/run-log.txt`, rows().join('\n') + '\n');
  await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'stop', {})); await lockOff();
} catch (e) { check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); }
clearInterval(feed);
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /AndroidRuntime.*Process: app\.ascend|ANR in app\.ascend|libc.*Fatal signal.*ascend/.test(l));
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
