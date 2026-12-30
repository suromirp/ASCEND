/* oxlint-disable */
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
const near = (on) => log('sensor', on ? 'near' : 'far', adb('emu', 'sensor', 'set', 'proximity', on ? '0' : '10').trim());
const display = () => /Display Power: state=(\w+)/.exec(sh('dumpsys display | grep "Display Power: state="') || sh('dumpsys power | grep "Display Power"'))?.[1] ?? /mScreenState=(\w+)/.exec(sh('dumpsys display | grep mScreenState='))?.[1];
const locks = () => sh('dumpsys power').split('\n').filter((l) => /WAKE_LOCK/.test(l) && /'ascend:route/.test(l)).map((l) => l.trim().slice(0, 90));
const events = (n) => rows().slice(n).filter((l) => /"event"/.test(l)).map((l) => JSON.parse(l)).map((l) => `${(l.ms / 1000).toFixed(0)}s ${l.event}`);
const saver = (on) => { if (on) { sh('settings put global battery_saver_constants location_mode=1'); sh('dumpsys battery unplug'); sh('cmd power set-mode 1'); } else { sh('cmd power set-mode 0'); sh('dumpsys battery reset'); sh('settings delete global battery_saver_constants'); } };
// The made-up strap: orders in a file, and what it did every second in another.
const order = (what) => { fs.writeFileSync('strap.cmd', what); log('strap', what); };
const did = () => fs.readFileSync('strap.log', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const strapNow = () => did().at(-1);
const until = async (what, ms) => { const s = Date.now(); while (Date.now() - s < ms) { if (await what()) return (Date.now() - s) / 1000; await sleep(1000); } return undefined; };
const bpm = async () => { const m = /Hartslag\s*\|?\s*(\d+)/.exec(await text()); return m ? +m[1] : undefined; };
try {
  if (sh('date +%m%d').trim() !== '1227') { sh('settings put global auto_time 0'); log('clock:', sh('su 0 date 122715002026').trim()); await sleep(3000); }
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
  await click('Plaats zoeken', 1200);
  await p.getByPlaceholder('Een plaatsnaam').fill('Utrecht'); await p.keyboard.press('Enter'); await sleep(6000);
  await p.getByRole('button', { name: /^Utrecht/ }).first().click(); await sleep(4000);

  // Pairing the way you do it.
  await p.evaluate(() => (location.hash = '#/more/lichaam')); await sleep(2500);
  await p.locator('button[aria-label^="Hartslag"]').first().click(); await sleep(1500);
  await p.locator('[role=dialog] button[aria-label^="Live hartslag"]').first().click(); await sleep(1500);
  order('on');
  await click('Zoek je band', 2500); tapText(/^(Allow|While using the app)$/); 
  const row = p.getByRole('button', { name: /Proefband/ }).first();
  await row.waitFor({ timeout: 40000 }).catch(() => {}); png('0a-found');
  check('the strap is found', await row.isVisible().catch(() => false), (await text()).slice(-200));
  await row.click(); 
  check('paired: the heart rate is live in the settings', (await until(async () => strapNow().reads > 0, 40000)) !== undefined, JSON.stringify(strapNow())); await sleep(3000); png('0b-paired'); log((await text()).slice(-300));
  await p.evaluate(() => (location.hash = '#/')); await sleep(2500); await p.reload(); await sleep(6000); await quiet();
  check('nobody looks: the strap is let go', (await until(() => strapNow().links === 0, 15000)) !== undefined);
  order('off');
  await p.evaluate(() => (location.hash = '#/')); await sleep(3000); await quiet();

  await click(/^Briefing: Lange duurloop/, 2500); png('2-briefing');
  const runIt = () => p.getByRole('button', { name: 'Loop deze route' }).last();
  const ready = async () => (await p.getByRole('button', { name: 'Loop deze route' }).count()) > 0 && (await runIt().isEnabled().catch(() => false));
  await click(/Vanaf hier/, 3000); await dialogs(); log('after the tap:', (await text()).slice(-500));
  for (let i = 0; i < 70 && !(await ready()); i++) {
    tapText(/^(While using the app|Allow|Precise)$/);
    if (i % 12 === 6) { png(`2b-searching-${i}`); log('searching:', (await text()).slice(0, 500)); }
    const retry = p.getByRole('button', { name: /^(Opnieuw|Opnieuw proberen|Zoek opnieuw)$/ }).first();
    if (await retry.isVisible().catch(() => false)) { log('again'); await sleep(20000); await retry.click().catch(() => {}); }
    await sleep(2500);
  }
  check('the Briefing gives a route to run', await ready(), (await text()).slice(0, 500));
  await sleep(2000); png('2c-route');
  await runIt().click();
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
  await startReady();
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
  await p.getByRole('switch', { name: 'Testmodus' }).click(); await sleep(800);
  // What the app really hands to the phone: a bend without a choice has no cue.
  await p.evaluate(() => { const real = window.Capacitor.nativePromise.bind(window.Capacitor); window.Capacitor.nativePromise = (plugin, method, options) => { if (plugin === 'RouteCues' && method === 'start') window.__cues = options.cues.map((c) => ({ key: c.key, atM: Math.round(c.atM) })); return real(plugin, method, options); }; });
  // The strap is paired but not there: the run starts all the same.
  await press();
  const given = await p.evaluate(() => window.__cues); log('cues:', JSON.stringify(given));
  check('the cues of the run are known', given?.length > 5);
  const silent = turns.filter((t) => !given.some((c) => Math.abs(c.atM - t) < 8)); log('bends without a cue:', silent.join(','));
  turns = given.map((c) => c.atM);
  check('strap away: the run starts', running() && /isForeground=true/.test(sh(`dumpsys activity services ${PKG}`)));
  const SPEED = 4; let m = 0;
  const go = async (to) => { moving = true; while (m < to) { const s = Date.now(); m = Math.min(to, m + SPEED); geo(at(m), SPEED); await sleep(Math.max(0, 1000 - (Date.now() - s))); } moving = false; };
  const heardOf = () => [vibes(), players() + focus()];
  /** Walks to the next turn that is far enough and says whether its cue came. */
  const turn = async (name, during) => {
    const next = turns.find((t) => t > m + 90); if (!next) throw new Error('no turns left');
    const [v, s] = heardOf(); const walk = go(next - 5); if (during) await during(); await walk; await sleep(1000);
    const [v2, s2] = heardOf(); check(`${name}: the cue comes, felt and heard`, v2 > v && s2 > s && running(), `vibrations ${v} ${v2}, sounds ${s} ${s2}, at ${Math.round(m)} of turn ${next}`);
  };
  await turn('strap away');
  check('strap away: the bar of the pace, no heart rate', (await bpm()) === undefined && /Tempo nu/.test(await text()), (await text()).slice(-250)); png('4-without');
  order('on');
  const came = await until(async () => (await bpm()) !== undefined, 60000);
  check('the strap comes during the run: the zone bar', came !== undefined && /1[\s|]+2[\s|]+3[\s|]+4[\s|]+5/.test(await text()), `after ${came} s, ${(await text()).slice(-250)}`); png('5-zones');

  // Screen off: cue and heart rate both go on.
  sh('input keyevent KEYCODE_SLEEP'); await sleep(3000);
  check('the screen is off', awake() !== 'Awake', awake());
  const from = did().length;
  await turn('screen off'); await turn('screen off, second turn');
  const dark = did().slice(from);
  const sent = dark.at(-1).sent - dark[0].sent; const secs = dark.at(-1).t - dark[0].t;
  check('screen off: the strap stays connected and is read all the time', awake() !== 'Awake' && dark.every((d) => d.reads > 0) && sent > secs * 0.8, `${sent} beats in ${Math.round(secs)} s, away ${dark.filter((d) => !d.reads).length} s`);
  sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await sleep(2500);
  const [seen, real] = [await bpm(), strapNow().bpm]; png('6-awake');
  check('awake: the heart rate of now', seen !== undefined && Math.min(Math.abs(seen - real), 20 - Math.abs(seen - real)) <= 4, `${seen} on the screen, ${real} from the strap`);

  // Drops out and comes back with the screen off.
  sh('input keyevent KEYCODE_SLEEP'); await sleep(2000); order('off');
  await turn('drops out with the screen off');
  order('on');
  await turn('comes back with the screen off');
  const again2 = await until(() => strapNow().reads > 0, 60000);
  check('screen off: the strap is found again', again2 !== undefined && awake() !== 'Awake', JSON.stringify(strapNow()));
  sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await sleep(3000);
  check('awake again: the zone bar is back', (await bpm()) !== undefined); png('7-back');

  // Power saving puts the gps to sleep in the pocket: the phone is woken for it, and the strap goes on.
  sh('input keyevent KEYCODE_SLEEP'); await sleep(2500); near(true); saver(true);
  const [line0, beat0] = [rows().length, did().length];
  await turn('gps asleep');
  check('gps asleep: the phone is woken and it helped', events(line0).some((l) => /woken/.test(l)) && events(line0).some((l) => /waking helped/.test(l)), `${events(line0).join(' ; ')} ${awake()} ${display()}`);
  check('gps asleep: the screen stays dark in the pocket', /OFF/i.test(display() ?? ''), `${display()} ${awake()}`);
  { const part = did().slice(beat0); const beats = part.at(-1).sent - part[0].sent; const sec = part.at(-1).t - part[0].t;
    check('gps asleep: the strap is read all the time', part.every((d) => d.reads > 0) && beats > sec * 0.8, `${beats} beats in ${Math.round(sec)} s`); }
  order('off'); await turn('gps asleep and the strap drops out'); order('on');
  const back = await until(() => strapNow().reads > 0, 90000);
  check('gps asleep: the strap is found again', back !== undefined, `after ${back} s, ${display()} ${awake()}`);
  await turn('gps asleep, strap back');
  near(false); saver(false); await sleep(1500); sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await sleep(3000);
  check('out of the pocket: the zone bar', (await until(async () => (await bpm()) !== undefined, 15000)) !== undefined, (await text()).slice(-250)); png('7b-after-gps');

  await p.reload(); await sleep(9000);
  check('page loaded again during the run: the map and the heart rate come back', running() && (await until(async () => (await bpm()) !== undefined, 40000)) !== undefined, (await text()).slice(-250));

  // Bluetooth itself goes off during the run.
  sh('svc bluetooth disable'); await sleep(8000);
  check('Bluetooth off: the bar of the pace', (await bpm()) === undefined && running()); png('8-bluetooth-off');
  await turn('Bluetooth off');
  sh('svc bluetooth enable');
  check('Bluetooth on again: the zone bar is back', (await until(async () => (await bpm()) !== undefined, 90000)) !== undefined, JSON.stringify(strapNow()));

  // Swiped away: the cues go on, and stopping in the notification lets the strap go.
  sh('input keyevent KEYCODE_APP_SWITCH'); await sleep(2500); sh('input swipe 540 1200 540 100 200'); await sleep(4000);
  check('swiped away: the run goes on', running());
  await turn('swiped away');
  sh('cmd statusbar expand-notifications'); await sleep(2500); png('9a-notification');
  if (!tapText(/^(Stoppen|STOPPEN)$/)) { sh('input swipe 540 1120 540 1700 300'); await sleep(1500); tapText(/^(Stoppen|STOPPEN)$/); }
  await sleep(3000); sh('cmd statusbar collapse');
  check('stopped in the notification: the service is gone and the strap is let go', !running() && (await until(() => strapNow().links === 0, 15000)) !== undefined, JSON.stringify(strapNow()));
  fs.writeFileSync(`${OUT}/run-log.txt`, rows().join('\n') + '\n');
  {
    // The heart rate in the log against what the made-up strap sent, second by second.
    const all = rows().map((l) => { try { return JSON.parse(l); } catch { return {}; } });
    const beats = all.filter((l) => l.heart !== undefined);
    const phases = all.filter((l) => /^strap /.test(l.event ?? '')).map((l) => `${Math.round(l.ms / 1000)}s ${l.event}`);
    const t0 = all[0].started;
    const strapRows = did(); const first = strapRows.findIndex((r) => r.t * 1000 >= t0 - (strapRows[0].t * 1000 > t0 ? 1e12 : 0));
    const inRun = strapRows.slice(Math.max(1, first)); const sentInRun = strapRows.at(-1).sent;
    let same = 0; for (const b of beats) if (b.heart >= 140 && b.heart < 160) same++;
    let worst = 0; const gaps = []; for (let i = 1; i < beats.length; i++) { const g = beats[i].ms - beats[i - 1].ms; if (g > 5000) gaps.push(`${Math.round(beats[i - 1].ms / 1000)}s +${Math.round(g / 1000)}s`); worst = Math.max(worst, g); }
    // The strap counts up by one each second, and starts again after twenty: a repeated or invented number would break that.
    let steps = 0; for (let i = 1; i < beats.length; i++) { const d = (beats[i].heart - beats[i - 1].heart + 20) % 20; const sec = Math.round((beats[i].ms - beats[i - 1].ms) / 1000) % 20; if (Math.min((d - sec + 20) % 20, (sec - d + 20) % 20) <= 1) steps++; }
    const offAt = all.filter((l) => l.event === 'screen off').map((l) => l.ms); const onAt = all.filter((l) => l.event === 'screen on').map((l) => l.ms);
    const dark = beats.filter((b) => offAt.some((o) => b.ms > o && !onAt.some((w) => w > o && w < b.ms))).length;
    log('heart rows', beats.length, 'sent by the strap in all', sentInRun, 'dark', dark, 'gaps', gaps.join(' ; '), 'phases', phases.join(' ; '), 'zones', JSON.stringify(all[0].about?.zones), 'rows', inRun.length);
    check('log: the heart rate stands in it', beats.length > 100 && same === beats.length, `${beats.length}`);
    check('log: nothing invented, the numbers run with the clock of the strap', steps >= (beats.length - 1) * 0.98, `${steps} of ${beats.length - 1}`);
    check('log: also with the screen off', dark > 60, `${dark}`);
    check('log: a drop-out is a gap and is named', gaps.length >= 2 && phases.some((l) => /searching/.test(l)) && phases.some((l) => /bluetooth/.test(l)));
    check('log: the zones stand on top', all[0].about?.zones?.length === 5);
    check('log: places and cues go on beside it', all.filter((l) => l.lat !== undefined).length > 300 && all.some((l) => l.cue));
    check('log: closed', all.at(-1).end !== undefined);
  }
  check('stopped: nothing keeps the phone awake', !locks().length, locks().join(' '));
  await again(); await quiet();
  // Unpaired: nothing connects any more.
  await p.evaluate(() => (location.hash = '#/more/lichaam')); await sleep(2500);
  await p.locator('button[aria-label^="Hartslag"]').first().click(); await sleep(1500);
  await p.locator('[role=dialog] button[aria-label^="Live hartslag"]').first().click(); await sleep(2000);
  await click('Band ontkoppelen', 6000); png('9-unpaired');
  check('unpaired: the strap is free and the app asks for one again', strapNow().links === 0 && /Zoek je band/.test(await text()), (await text()).slice(-200));
} catch (e) {
  check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); log((p ? await text() : '').slice(-600));
}
clearInterval(feed);
fs.copyFileSync('strap.log', `${OUT}/strap.log`);
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /FATAL EXCEPTION|ANR in/.test(l) );
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
// Second round: with the repairs of the review.
