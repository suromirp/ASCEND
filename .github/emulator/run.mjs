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
  await click(/^Kies waar je traint/, 2500); png('2a-start-screen'); log('start screen:', (await text()).slice(-700));
  const loop = () => p.getByRole('dialog', { name: 'Route kiezen op de kaart' }).getByRole('button', { name: 'Loop deze route' });
  // A route is there when its button can be tapped, not when it only stands there during a search.
  const ready = async () => { const b = loop(); return (await b.count()) > 0 && (await b.first().isEnabled().catch(() => false)); };
  if (!(await loop().count())) { await click(/^(Waar je nu bent|Vanaf hier)$/, 3000); await dialogs(); }
  for (let i = 0; i < 60 && !(await ready()); i++) {
    tapText(/^(While using the app|Allow)$/);
    if (await p.getByRole('button', { name: /^Opnieuw$/ }).count()) { log('no place yet, again'); await click(/^Opnieuw$/, 1000); }
    if (i === 6) png('2b-searching');
    await sleep(2500);
  }
  check('the start screen gives a route to run', await ready(), (await text()).slice(-300));
  await sleep(3000); png('2c-route'); log('route:', (await text()).slice(-600));
  await click(/^Paneel helemaal openen/, 1200); png('2d-panel-open'); await click(/^Paneel kleiner maken/, 1200); png('2e-panel-small'); log('panel small:', (await text()).slice(-200));
  check('the button stays with a small panel', await ready());
  await click(/^Paneel groter maken/, 1200);
  // The Briefing and back: the choice stays.
  await p.getByRole('dialog', { name: 'Route kiezen op de kaart' }).getByRole('button', { name: 'Terug' }).click(); await sleep(2500); png('2f-briefing-route'); log('briefing with route:', (await text()).slice(-600));
  check('the Briefing itself runs the route too', !!(await p.getByRole('button', { name: 'Loop deze route' }).count()));
  await click(/^Kies waar je traint/, 4000);
  for (let i = 0; i < 40 && !(await ready()); i++) await sleep(2000);
  check('opened again: the route is there at once', await ready()); png('2g-again');
  // A place elsewhere first gives the way there, and still lets you run.
  const place = p.locator('[aria-label="Waar doe je deze training"] button').filter({ hasNotText: /Vanaf hier|Thuis|Buiten|Binnen|Zonder klim|Andere plek|Hardlopen|Wandelen|Loopband|Vlak|Afwisselen/ }).first();
  if (await place.count()) {
    await place.click(); await sleep(4000); for (let i = 0; i < 40 && /Routes zoeken|Lussen zoeken/.test(await text()); i++) await sleep(2000);
    await sleep(3000); png('2h-elsewhere'); log('elsewhere:', (await text()).slice(-400));
    await p.locator('[aria-label="Waar doe je deze training"]').getByRole('button', { name: /^Vanaf hier/ }).first().click(); await sleep(4000);
    for (let i = 0; i < 40 && !(await ready()); i++) await sleep(2000);
    check('back to where you are: a route again', await ready()); png('2i-here');
  }
  await loop().first().click();
  const start = p.getByRole('button', { name: 'Start', exact: true });
  await start.waitFor({ timeout: 30000 });
  await p.waitForFunction(() => /Afslagen/.test(document.body.innerText) || /Opnieuw proberen/.test(document.body.innerText), null, { timeout: 90000 }).catch(() => {});
  for (let i = 0; i < 5 && /Opnieuw proberen/.test(await text()); i++) {
    log('planner busy, waiting'); await sleep(120000); await p.getByRole('button', { name: 'Opnieuw proberen' }).click();
    await p.waitForFunction(() => /Afslagen/.test(document.body.innerText) || /Opnieuw proberen/.test(document.body.innerText), null, { timeout: 90000 }).catch(() => {});
  }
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

  const press = async () => { await p.getByRole('button', { name: 'Start', exact: true }).click(); for (let i = 0; i < 6 && !running(); i++) { await sleep(1200); tapText(/^(While using the app|Allow|Precise)$/); } await sleep(2000); };
  await p.getByRole('switch', { name: 'Testmodus' }).click(); await sleep(600); png('3b-test-mode');
  await click(/^Wat elk seintje betekent/, 1200); png('3c-legend');
  for (const b of ['Links', 'Rechts', 'Van de route']) await click(new RegExp(`^${b}$`), 1500);
  await click('Terug', 800);
  await press();
  check('start: the service runs in the foreground', running() && /isForeground=true/.test(sh(`dumpsys activity services ${PKG}`)));
  check('start: a notification stands there', !!notice(), notice());
  png('4-running'); log('screen:', (await text()).slice(-300));

  const SPEED = 4; let m = 0;
  const go = async (to) => { moving = true; while (m < to) { const s = Date.now(); m = Math.min(to, m + SPEED); geo(at(m), SPEED); await sleep(Math.max(0, 1000 - (Date.now() - s))); } moving = false; };
  const [v0, f0, s0] = [vibes(), focus(), players()];
  await go(turns[0] - 5);
  await sleep(1000);
  log('vibrations', v0, vibes(), 'focus', f0, focus(), 'sounds', s0, players(), 'notice', notice());
  check('cue with the screen on: vibration', vibes() > v0);
  check('cue with the screen on: sound', players() > s0 || focus() > f0);
  png('5-first-turn'); log('screen:', (await text()).slice(-300));

  check('test mode: the screen says it', /je loop wordt bewaard/.test(await text()));
  check('the profile says heights and the slope', /(Helling|Over \d)[\s\S]*%/.test(await text()) && /\d m\b/.test(await text()), (await text()).slice(-200));
  check('test mode: lines are written', rows().length > 12, rows().length);
  // Your own pace is known after two minutes.
  await go(turns[0] + 40); const slow = m; await go(Math.max(slow, 620));
  await sleep(1000); png('l0-pace'); log('screen:', (await text()).slice(-300));
  const back = /Terug om\s*\|?\s*(\d\d):(\d\d)/.exec(await text());
  const expected = new Date(Date.now() + ((along.at(-1) - m) / SPEED) * 1000);
  const shownMin = back ? +back[1] * 60 + +back[2] : NaN; const [eh, em] = expected.toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  check('the time you are back is there and right within 2 minutes', Math.abs(shownMin - eh * 60 - em) <= 2, `${back?.[0]} expected ${eh}:${em}`);
  const status = () => p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'status', {}));
  const now = await status(); log('status:', JSON.stringify(now)); check('the pace right now is there', now.speedMps > 2 && now.speedMps < 5, now.speedMps);
  log('notice:', notice()); log(sh('dumpsys notification --noredact').split('\n').filter((l) => /flags=|requestPromoted|shortCritical|android.text=|android.title=/.test(l)).slice(0, 12).join(' ## '));
  check('the pace is on the screen, with what the training asks when it is known', /Tempo nu/.test(await text()));
  // Another sound while running.
  await click('Geluid wisselen', 1000); png('m1-sound');
  await p.getByRole('radio', { name: 'Stil', exact: true }).click(); await sleep(2500);
  check('silence from the screen: the phone knows it', (await status()).silent === true, JSON.stringify(await status()).slice(-120));
  await click('Geluid wisselen', 1000); await p.getByRole('radio', { name: 'Toon', exact: true }).click(); await sleep(3500);
  check('sound again from the screen', !(await status()).silent);
  // Power saving comes on during the run.
  sh('dumpsys battery unplug'); sh('cmd power set-mode 1'); await sleep(3500); png('m2-saver');
  check('power saving on: the screen says it', /Spaarstand staat aan/.test(await text()), (await text()).slice(0, 200));
  check('power saving on: the log says it, with what it does to the gps', rows().some((l) => /power saving on/.test(l)), rows().filter((l) => /power saving/.test(l)).join(' '));
  log('notice with power saving:', sh('dumpsys notification --noredact').split('\n').filter((l) => /android.text=/.test(l)).slice(0, 2).join(' '));
  await click(/^Spaarstand/, 3000); png('m3-saver-page'); log('page:', sh('dumpsys activity activities | grep topResumedActivity').trim());
  // The page itself crashes on this emulator (it misses a part of a real phone); the run has to survive that.
  check('one tap opens the page of the phone', /BATTERY_SAVER_SETTINGS/.test(sh('logcat -d -s ActivityTaskManager | grep START | tail -3')));
  if (/settings/i.test(sh('dumpsys activity activities | grep topResumedActivity'))) sh('input keyevent KEYCODE_BACK');
  await sleep(1500); sh('am start -n app.ascend.training.debug/app.ascend.training.MainActivity');
  check('the run is still on the screen after that', /Tempo nu/.test(await text())); sh('cmd power set-mode 0'); sh('dumpsys battery reset'); await sleep(3500);
  check('power saving off: the notice is gone', !/Spaarstand/.test(await text()));
  await lockOn();
  sh('input keyevent KEYCODE_SLEEP'); await sleep(3000); sh('input keyevent KEYCODE_WAKEUP'); await sleep(3000); png('l1-above-lock');
  check('locked: the run stands above the lock screen', occluded(), lockState()); log('screen:', (await text()).slice(-200));
  check('locked: the screen knows it', (await status()).locked === true);
  await click('Stoppen', 2500, { exact: true }); png('l2-stop-asks-code');
  check('locked: Stoppen first asks for the code', !(await p.getByRole('button', { name: 'Annuleren', exact: true }).isVisible().catch(() => false)) && running());
  sh('input keyevent KEYCODE_BACK'); await sleep(2500); png('l3-no-code'); check('no code: the run goes on, nothing asked', running() && !(await p.getByRole('button', { name: 'Annuleren', exact: true }).isVisible().catch(() => false)), lockState());
  if (!occluded()) { sh('input keyevent KEYCODE_SLEEP'); await sleep(2000); sh('input keyevent KEYCODE_WAKEUP'); await sleep(2500); }
  await click('Stoppen', 2500, { exact: true }); await code(); png('l4-code-given');
  check('with the code: it asks whether you want to stop', await p.getByRole('button', { name: 'Annuleren', exact: true }).isVisible().catch(() => false), lockState());
  await click('Annuleren', 1000, { exact: true });
  sh('input keyevent KEYCODE_HOME'); await sleep(2000); png('l5-status-bar'); await go(m + 40);
  sh('cmd statusbar expand-notifications'); await sleep(2500); png('l6-shade'); sh('cmd statusbar collapse'); await sleep(1000);
  sh('input keyevent KEYCODE_SLEEP'); await sleep(3000); sh('input keyevent KEYCODE_WAKEUP'); await sleep(3000); png('l7-notice-on-lock');
  check('another app in front: the lock screen itself, not the app', !occluded(), lockState());
  if (tapText(/^(Stoppen|STOPPEN)$/)) { await sleep(2500); png('l8-notice-stop'); check('locked: Stoppen in the notification asks for the code', running()); sh('input keyevent KEYCODE_BACK'); await sleep(1500); } else log('no stop button on the lock screen');
  await lockOff(); sh(`am start -n ${PKG}/app.ascend.training.MainActivity`); await sleep(4000); png('l9-back'); check('after all that the run still goes', running() && /Nog/.test(await text()));
  const before = rows().length;
  sh('input keyevent KEYCODE_SLEEP'); await sleep(3000);
  check('the screen is off', awake() !== 'Awake', awake());
  const [v1, f1, s1] = [vibes(), focus(), players()];
  const target = turns.find((t) => t > m + 60) ?? turns.at(-1); const noticeBefore = notice();
  await go(target - 5); await sleep(1000);
  log('screen off, vibrations', v1, vibes(), 'focus', f1, focus(), 'sounds', s1, players(), 'notice', noticeBefore, '->', notice());
  check('screen off: still running', running() && awake() !== 'Awake');
  check('screen off: vibration', vibes() > v1);
  check('screen off: sound', players() > s1 || focus() > f1);
  const dark = rows().slice(before).map((l) => JSON.parse(l)).filter((l) => l.lat);
  check('screen off: places are written, with the cue', dark.length > 12 && dark.some((l) => l.cue), dark.length);
  // A phone that lets the gps sleep with the screen off while it saves power, as on a real run.
  sh('settings put global battery_saver_constants location_mode=1'); sh('dumpsys battery unplug'); sh('cmd power set-mode 1'); await sleep(2000);
  await go(m + 100); await sleep(1000);
  const slept = rows().slice(before).filter((l) => /event/.test(l)); log('gps asleep, rows without gps:', rows().slice(before).filter((l) => /"src"/.test(l)).length, slept.join(' '), rows().slice(-12).join(' '));
  check('gps asleep with the screen off: it is asked again', slept.some((l) => /gps asked again/.test(l)));
  sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await go(m + 20); png('6-awake');
  check('gps awake again', rows().slice(before).some((l) => /gps back/.test(l)), rows().filter((l) => /event/.test(l)).slice(-6).join(' '));
  sh('cmd power set-mode 0'); sh('dumpsys battery reset'); sh('settings delete global battery_saver_constants'); await sleep(2000);
  log('screen:', (await text()).slice(-300));
  check('back on the screen: the map knows where you are', /Nog/.test(await text()));

  await click('Stoppen', 1200, { exact: true }); await click('Stoppen', 3000, { exact: true });
  check('stop in the app: the service is gone', !running());
  check('stop in the app: the notification is gone', !notice());
  png('7-stopped'); log('screen:', (await text()).slice(-300));
  check('test mode: the log has its end', /"end":"app"/.test(rows().at(-1)), rows().at(-1));
  fs.writeFileSync(`${OUT}/run-log.txt`, rows().join('\n') + '\n');
  await click('Deel je testloop', 4000);
  const top = sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity"');
  check('share: the share sheet of the phone opens', /Chooser|Resolver|intentresolver/i.test(top), top.trim().slice(0, 160)); png('7b-share');
  sh('input keyevent KEYCODE_BACK'); await sleep(2000);
  await click('Klaar', 2000, { exact: true });

  // Again, now from the background, and stopped in the notification.
  moving = false; m = 0; geo(at(0)); await sleep(2000);
  await click('Loop deze route', 3000);
  await click(/^Seintje/, 800); await click('Stem', 800, { exact: true }); await click('Luister naar de stem', 5000); png('7c-voice'); log('voice:', (await text()).slice(-400)); await click('Terug', 800);
  await press();
  check('second start works', running());
  check('test mode: a new file for a new run', logs().length === 2, logs().join(' '));
  sh('input keyevent KEYCODE_HOME'); await sleep(1500);
  const v2 = vibes(); await go(turns[0] - 5); await sleep(1000);
  check('app in the background: vibration', vibes() > v2 && running());
  await go(turns[1] - 5); await sleep(3000);
  await p.evaluate(() => window.Capacitor.nativePromise('RouteCues', 'change', { sounds: {}, vibrate: false, language: 'nl-NL' }));
  const v4 = vibes(); await go((turns.find((t) => t > m + 60) ?? m + 200) - 5); await sleep(1500);
  check('silent during a run: no vibration, and the log says so', vibes() === v4 && rows().some((l) => /"how":"muted"/.test(l)), rows().filter((l) => /"heard"/.test(l)).slice(-2).join(' '));
  sh('cmd statusbar expand-notifications'); await sleep(2500); png('8-notification');
  if (!tapText(/^(Stoppen|STOPPEN)$/)) { sh('input swipe 540 700 540 1300 300'); await sleep(1500); tapText(/^(Stoppen|STOPPEN)$/); }
  await sleep(3000); check('stop in the notification: the service is gone', !running());
  sh('cmd statusbar collapse'); sh(`am start -n ${PKG}/app.ascend.training.MainActivity`); await sleep(4000);
  png('9-back'); log('screen:', (await text()).slice(-300));
  check('back in the app: it says the cues stopped', /Seintjes gestopt|gestopt/.test(await text()));
  check('stop in the notification: the log says so', /"end":"notification"/.test(rows().at(-1)), rows().at(-1));
  fs.writeFileSync(`${OUT}/run-log-voice.txt`, rows().join('\n') + '\n');
  log('heard:', rows().filter((l) => l.includes('"heard"')).join(' '));
  await click('Klaar', 1500, { exact: true });
  // A route kept with the training: still there after the app was closed, and it runs too.
  const files = logs().length;
  await click(/^Bewaar voor deze training/, 4000); png('10-kept'); log('kept:', (await text()).slice(-300));
  await again(); await quiet(); log('today with a kept route:', (await text()).slice(0, 500));
  await click(/^Briefing: Lange duurloop/, 3000);
  check('kept: the Briefing still has the route after a restart', !!(await p.getByRole('button', { name: 'Loop deze route' }).count()));
  await click(/^Kies waar je traint/, 4000); png('11-kept-screen'); log('kept, screen:', (await text()).slice(-300));
  // The screen before the new one shows only where you train, with Klaar: then the Briefing runs the route.
  const old = !!(await p.getByRole('dialog', { name: 'Route kiezen op de kaart' }).getByRole('button', { name: 'Klaar', exact: true }).count());
  if (old) { log('kept: the old route screen'); await click('Klaar', 2500, { exact: true }); }
  else {
    check('kept: the route screen opens with it', (await ready()) && /Route verwijderen/.test(await text()));
    await click(/^Andere route/, 5000); for (let i = 0; i < 30 && !(await ready()); i++) await sleep(2000);
    png('12-kept-other'); await click(/^Annuleren/, 2500);
    check('kept: after another route was looked for it is still there', (await ready()) && /Route verwijderen/.test(await text()));
  }
  geo(at(0)); m = 0; await (old ? p.getByRole('button', { name: 'Loop deze route' }) : loop()).first().click(); await p.getByRole('button', { name: 'Start', exact: true }).waitFor({ timeout: 30000 });
  await p.waitForFunction(() => /Afslagen/.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {});
  await sleep(1000); await readLine(); geo(at(0)); await sleep(1500); await press();
  check('kept: start works', running(), notice());
  const v3 = vibes(); await go(turns[0] - 5); await sleep(1000); png('13-kept-running');
  check('kept: a cue at the first turn', vibes() > v3);
  await click('Stoppen', 1200, { exact: true }); await click('Stoppen', 3000, { exact: true });
  check('kept: stop works, with its log', !running() && logs().length === files + 1);
  await click('Klaar', 2000, { exact: true });
  fs.writeFileSync(`${OUT}/run-log-kept.txt`, rows().join('\n') + '\n');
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
