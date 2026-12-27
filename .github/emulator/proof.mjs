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
const line = () => { const pts = [START]; const k = Math.cos((START.lat * Math.PI) / 180) * 111195; for (const [e, n] of [[400, 0], [0, 400], [400, 0], [0, 400], [400, 0], [0, 400], [400, 0], [0, 400], [400, 0], [0, 400]]) { const a = pts.at(-1); for (let i = 1; i <= 20; i++) pts.push({ lat: a.lat + (n * i) / 20 / 111195, lon: a.lon + (e * i) / 20 / k }); } return pts; };
const way = line();
const at = (m) => { const i = Math.min(way.length - 2, Math.floor(m / 20)); const f = m / 20 - i; return { lat: way[i].lat + (way[i + 1].lat - way[i].lat) * f, lon: way[i].lon + (way[i + 1].lon - way[i].lon) * f }; };
const SPEED = 4; let m = 0;
const go = async (to) => { moving = true; while (m < to) { const s = Date.now(); m = Math.min(to, m + SPEED); geo(at(m), SPEED); await sleep(Math.max(0, 1000 - (Date.now() - s))); } moving = false; };
const near = (on) => log('sensor', on ? 'near' : 'far', adb('emu', 'sensor', 'set', 'proximity', on ? '0' : '10').trim());
const display = () => /Display Power: state=(\w+)/.exec(sh('dumpsys display | grep "Display Power: state="') || sh('dumpsys power | grep "Display Power"'))?.[1] ?? /mScreenState=(\w+)/.exec(sh('dumpsys display | grep mScreenState='))?.[1];
const locks = () => sh('dumpsys power').split('\n').filter((l) => /WAKE_LOCK/.test(l) && /'ascend:route/.test(l)).map((l) => l.trim().slice(0, 90));
const events = (n) => rows().slice(n).filter((l) => /"event"/.test(l)).map((l) => JSON.parse(l)).map((l) => `${(l.ms / 1000).toFixed(0)}s ${l.event}`);
const gap = (n) => { const g = rows().slice(n).map((l) => JSON.parse(l)).filter((l) => l.lat && !l.src).map((l) => l.ms); let most = 0; for (let i = 1; i < g.length; i++) most = Math.max(most, g[i] - g[i - 1]); return { places: g.length, most }; };
const start = async () => { m = 0; geo(at(0)); await sleep(1500); const out = await p.evaluate(async (pts) => { const cues = []; for (let i = 1; i < 10; i++) cues.push({ key: i % 2 ? 'left' : 'right', atM: i * 400, lastM: i * 400 }); try { return JSON.stringify(await window.Capacitor.nativePromise('RouteCues', 'start', { line: pts.map((a) => [a.lat, a.lon]), cues, sounds: {}, vibrate: true, leadSec: 8, language: 'nl-NL', log: { proof: 'sleep' }, texts: { channel: 'Proef', stop: 'Stoppen', waiting: 'Wacht', testMode: 'Test', distance: '{m} m', distanceKm: '{km} km', left: '{km} km', back: '{time}', saver: 'Spaarstand', labels: { left: 'Links', right: 'Rechts' } }, signs: {} })); } catch (e) { return 'refused ' + e.message; } }, way); log('start', out); await sleep(2500); };
const stop = async () => { await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'stop', {})); await sleep(2500); };
const saver = (on) => { if (on) { sh('settings put global battery_saver_constants location_mode=1'); sh('dumpsys battery unplug'); sh('cmd power set-mode 1'); } else { sh('cmd power set-mode 0'); sh('dumpsys battery reset'); sh('settings delete global battery_saver_constants'); } };
try {
  for (const r of ['COARSE', 'FINE']) sh(`pm grant ${PKG} android.permission.ACCESS_${r}_LOCATION`);
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('settings put system screen_off_timeout 15000'); log('stay on while plugged:', sh('settings get global stay_on_while_plugged_in').trim()); sh('settings put global stay_on_while_plugged_in 0');
  log('turn screen on:', sh(`dumpsys package ${PKG} | grep -i TURN_SCREEN_ON`).trim(), sh(`appops get ${PKG} TURN_SCREEN_ON`).trim());
  sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  near(false); await start(); check('it runs', running()); await go(60);
  // 1. A phone that keeps its gps sleeps as before.
  let n = rows().length; sh('input keyevent KEYCODE_SLEEP'); await go(300); await sleep(500);
  check('a phone that keeps its gps is not woken', awake() !== 'Awake' && !events(n).some((l) => /woken/.test(l)) && !locks().some((l) => /awake|dark/.test(l)), `${awake()} ${JSON.stringify(gap(n))} ${events(n).join(' ; ')} ${locks().join(' ')}`);
  // 1b. Under a bridge with a phone that keeps its gps: once awake, dark in the pocket, and asleep again after it.
  near(true); n = rows().length; sh('cmd location set-location-enabled false'); await sleep(12000); sh('cmd location set-location-enabled true'); await go(m + 100); await sleep(500);
  check('under a bridge: woken once, and it may sleep', events(n).filter((l) => /woken/.test(l)).length === 1 && events(n).some((l) => /phone may sleep/.test(l)) && !locks().some((l) => /route-awake/.test(l)), `${events(n).join(' ; ')} ${locks().join(' ')}`);
  check('under a bridge: the screen stays dark in the pocket', /OFF/i.test(display() ?? ''), `${display()} ${awake()}`);
  near(false); await go(m + 100); check('out of the pocket it goes to sleep by itself', awake() !== 'Awake' && !locks().some((l) => /awake|dark/.test(l)), `${awake()} ${display()} ${locks().join(' ')}`);
  // 2. Power saving stops the gps, in a pocket and locked with a code.
  sh('input keyevent KEYCODE_WAKEUP'); await sleep(1500); await lockOn(); sh('input keyevent KEYCODE_SLEEP'); await sleep(2500); near(true); saver(true); n = rows().length;
  await go(m + 60); log('events', events(n).join(' ; '), 'locks', locks().join(' '));
  check('gps asleep: the phone is woken', events(n).some((l) => /woken/.test(l)), awake());
  check('gps asleep: waking helped', events(n).some((l) => /waking helped/.test(l)), JSON.stringify(gap(n)));
  check('in the pocket the screen stays dark', /OFF/i.test(display() ?? ''), `${display()} ${awake()}`); png('s1-pocket');
  check('it stays locked', /true/.test(sh('dumpsys activity activities | grep -m1 -i "mKeyguardShowing\\|KeyguardShowing"')) || /showing=true/.test(lockState()), lockState());
  const later = rows().length; await go(m + 800);
  check('and the gps goes on for minutes', gap(later).most < 4000 && gap(later).places > 150, `${JSON.stringify(gap(later))} ${events(later).join(' ; ')} ${awake()} ${display()}`);
  check('with the cues on the way', rows().slice(later).filter((l) => /"cue":"(left|right)"/.test(l)).length >= 2, rows().slice(later).filter((l) => /"cue"/.test(l)).map((l) => JSON.parse(l)).map((l) => `${l.cue}@${l.along}`).join(' '));
  // 3. Out of the pocket: the screen of the run, and still locked.
  near(false); await go(m + 20); png('s2-out'); log('out of the pocket', display(), awake(), lockState());
  check('out of the pocket the screen comes on, still locked', /ON|DIM/i.test(display() ?? '') && /true/.test(sh('dumpsys activity activities | grep -m1 -i KeyguardShowing') + lockState()), display());
  // 4. You put it to sleep yourself: it may, and is woken when the gps falls silent again.
  n = rows().length; sh('input keyevent KEYCODE_SLEEP'); await sleep(1500); near(true); await go(m + 100);
  check('after your own button: again', events(n).some((l) => /may sleep/.test(l)) && events(n).some((l) => /waking helped/.test(l)), `${events(n).join(' ; ')} ${JSON.stringify(gap(n))}`);
  // 4b. Another way: straight on at the next corner, and left 200 m later.
  { const c = Math.ceil((m + 150) / 400) * 400; const i = c / 20; const a = way[i - 1]; const b = way[i]; const other = way.slice(0, i + 1);
    for (let k = 1; k <= 10; k++) other.push({ lat: b.lat + (b.lat - a.lat) * k, lon: b.lon + (b.lon - a.lon) * k });
    const e = other.at(-1); const kx = Math.cos((START.lat * Math.PI) / 180); const de = (b.lon - a.lon) * kx; const dn = b.lat - a.lat;
    for (let k = 1; k <= 20; k++) other.push({ lat: e.lat + de * k, lon: e.lon - (dn / kx) * k });
    n = rows().length;
    const out = await p.evaluate(async ([pts, c]) => { const cues = []; for (let x = 400; x < c; x += 400) cues.push({ key: (x / 400) % 2 ? 'left' : 'right', atM: x, lastM: x }); cues.push({ key: 'left', atM: c + 200, lastM: c + 200 }); try { return JSON.stringify(await window.Capacitor.nativePromise('RouteCues', 'goOn', { line: pts.map((q) => [q.lat, q.lon]), cues, leadSec: 8, sameM: c })); } catch (x) { return 'refused ' + x.message; } }, [other, c]);
    log('go on', out, 'corner', c, 'from', m); way.splice(0, way.length, ...other); await go(c + 350);
    const heard = rows().slice(n).filter((l) => /"cue"/.test(l)).map((l) => JSON.parse(l)).map((l) => `${l.cue}@${Math.round(l.along)}`);
    check('another way: only its own turn sounds', !/refused/.test(out) && heard.filter((h) => Number(h.split('@')[1]) > c - 100).length === 1 && /^left@/.test(heard.at(-1)) && Number(heard.at(-1).split('@')[1]) > c + 100, heard.join(' ')); png('s3-other-way'); }
  // 5. Power saving off: nothing changes for the run. Then it stops, and the phone may sleep.
  fs.writeFileSync(`${OUT}/run-log.txt`, rows().join('\n') + '\n');
  await stop(); check('stopped: nothing keeps the phone awake', !running() && !locks().length, locks().join(' '));
  await sleep(25000); check('stopped: it goes to sleep in the pocket', awake() !== 'Awake', `${awake()} ${display()}`);
  near(false); saver(false); await lockOff();
} catch (e) { check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); }
clearInterval(feed);
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /AndroidRuntime.*Process: app\.ascend|ANR in app\.ascend|libc.*Fatal signal.*ascend/.test(l));
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
