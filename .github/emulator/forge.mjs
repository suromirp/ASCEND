// Temporary, on this branch only: Forge above the lock screen on an emulator with a code.
import { _android as android } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const PKG = 'app.ascend.training.debug';
const OUT = 'out';
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => { const l = `${((Date.now() - t0) / 1000).toFixed(1)}s ${a.join(' ')}`; process.stdout.write(l + '\n'); fs.appendFileSync(`${OUT}/log.txt`, l + '\n'); };
const adb = (...a) => { try { return execFileSync('adb', a, { encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26 }); } catch (e) { return `ERR ${e.message.slice(0, 200)}`; } };
const sh = (c) => adb('shell', c);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, note = '') => { results.push([ok, name]); log(ok ? 'PASS' : 'FAIL', name, note); };
const png = (n) => { try { fs.writeFileSync(`${OUT}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 30000 })); } catch { log('no screenshot', n); } };
// Before anything connects: this starts adb again.
adb('root'); await sleep(5000); sh('settings put global auto_time 0'); log('date', sh('date 103108002026.00').trim());
const [device] = await android.devices();
device.setDefaultTimeout(60000);
let p;
const ev = (f, a) => Promise.race([p.evaluate(f, a), sleep(15000).then(() => 'NO ANSWER')]).catch((e) => `ERR ${e.message.slice(0, 160)}`);
// Playwright stores what is not plain JSON in an encoded form.
const plain = (v) => v === null || typeof v !== 'object' ? v : 'v' in v ? (v.v === 'null' ? null : undefined) : 'd' in v ? new Date(v.d) : 'a' in v ? v.a.map(plain) : 'o' in v ? Object.fromEntries(v.o.map(({ k, v: x }) => [k, plain(x)])) : v;
const attach = async () => { const w = await device.webView({ pkg: PKG }); p = await w.page(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => log('PAGEERROR', e.message.slice(0, 200))); };
const text = () => ev(() => document.body.innerText.replace(/\n+/g, ' | '));
const lockText = () => ev(() => document.querySelector('[data-testid=forge-lock]')?.innerText.replace(/\n+/g, ' | ') ?? 'none');
const click = async (sel, wait = 900) => { try { await p.locator(sel).last().click({ timeout: 8000 }); } catch { log('no', sel, String(await text()).slice(-300)); } await sleep(wait); };
// An older web view starts under the status bar.
const barTop = async () => (Number(await ev(() => innerHeight * devicePixelRatio)) < 2330 ? 128 : 0);
// A real finger on the glass, not a click in the page.
const finger = async (label) => { const at = await ev((l) => { const b = [...document.querySelectorAll('[data-testid=forge-lock] button')].filter((x) => !x.closest('[inert]')).filter((x) => (x.getAttribute('aria-label') ?? x.innerText).includes(l)).pop(); if (!b) return null; const r = b.getBoundingClientRect(); return [(r.left + r.width / 2) * devicePixelRatio, (r.top + r.height / 2) * devicePixelRatio]; }, label); if (!Array.isArray(at)) return log('no button', label, at); sh(`input tap ${Math.round(at[0])} ${Math.round(at[1] + await barTop())}`); await sleep(1200); };
const keyguard = () => sh('dumpsys activity activities | grep -iE "KeyguardShowing|Occluded"').replace(/\s+/g, ' ').trim().slice(0, 240) + ' ' + sh('dumpsys window policy | grep -iE "showing=|occluded="').replace(/\s+/g, ' ').trim().slice(0, 200);
const locked = () => /KeyguardShowing=true|showing=true/i.test(keyguard());
const front = () => sh('dumpsys activity activities | grep -m1 -iE "topResumedActivity|ResumedActivity"').trim();
const notice = () => { const d = sh('dumpsys notification --noredact'); const i = d.indexOf('id=7360'); if (i < 0) return undefined; const part = d.slice(i, i + 9000).split('NotificationRecord(')[0]; return Object.fromEntries(['title', 'text', 'showChronometer', 'chronometerCountDown', 'template', 'shortCriticalText', 'requestPromotedOngoing', 'progress'].map((k) => [k, new RegExp(`android\\.${k}=(?:\\S+ \\()?([^)\\n]*)`).exec(part)?.[1]]).concat([['flags', /flags=(\S+)/.exec(part)?.[1]], ['vis', /vis=(\S+)/.exec(part)?.[1]]])); };
const off = async (ms = 2500) => { sh('input keyevent KEYCODE_SLEEP'); await sleep(ms); };
const on = async (ms = 2500) => { sh('input keyevent KEYCODE_WAKEUP'); await sleep(ms); };
const code = async () => { sh('input text 1234'); await sleep(500); sh('input keyevent KEYCODE_ENTER'); await sleep(3000); };
try {
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('settings put system screen_off_timeout 1800000');
  sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(9000); await attach(); await sleep(3000);
  const state = JSON.parse(fs.readFileSync('state-strength.json', 'utf8')).origins[0];
  for (const s of state.indexedDB[0].stores) for (const r of s.records) { if (r.value === undefined) r.value = plain(r.valueEncoded); if (r.key === undefined) r.key = plain(r.keyEncoded); }
  log('state', JSON.stringify(await ev(async (s) => {
    for (const { name, value } of s.localStorage) localStorage.setItem(name, value);
    const db = await new Promise((ok, no) => { const r = indexedDB.open('ascend-db'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    let n = 0;
    for (const store of s.indexedDB[0].stores) {
      if (!db.objectStoreNames.contains(store.name)) continue;
      await new Promise((ok, no) => { const tx = db.transaction(store.name, 'readwrite'); const o = tx.objectStore(store.name); o.clear(); for (const r of store.records) { if (store.keyPath) o.put(r.value); else o.put(r.value, r.key); n += 1; } tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    }
    db.close(); return n;
  }, state)));
  await ev(() => { location.hash = '#/week'; location.reload(); }); await sleep(9000); await attach();
  for (let i = 0; i < 6 && /Verder/.test(String(await text())); i++) await click('text=Verder', 1500);
  png('01-week'); log((String(await text())).slice(0, 300));
  await click('[aria-label*="olgende week"]', 1500);
  await click('button[data-sheet-from]:has-text("Bovenlichaam") >> nth=0', 1500);
  await click('[role=dialog] >> text=Vandaag al doen', 3500);
  png('02-forge');
  log('plugin', JSON.stringify(await ev(() => window.Capacitor.isPluginAvailable('ForgeLock'))));
  log('pin:', sh('locksettings set-pin 1234').trim()); await sleep(1000);

  await off(); await on(); png('03-set');
  check('locked, and Forge stands above it', locked() && /MainActivity/.test(front()), `${keyguard()} ${front()}`);
  check('with only its own screen', /Set gedaan/.test(await lockText()), await lockText());
  check('no notification before you train', notice() === undefined);
  await finger('Set gedaan'); let now = notice();
  check('a finger ticks a set without the code', locked() && now !== undefined, JSON.stringify(now));
  for (let i = 0; i < 5 && !/\| Set 1 van/.test(await lockText()); i++) await finger(/Overslaan/.test(await lockText()) ? 'Overslaan' : 'Set gedaan');
  for (let i = 0; i < 6; i++) { await finger('Meer kg'); }
  png('04-work'); log(await lockText());
  await finger('Set gedaan'); await sleep(800); png('05-rest'); now = notice(); log(await lockText());
  check('the rest counts down in the notification', now?.showChronometer === 'true' && now?.chronometerCountDown === 'true' && /^Rust/.test(now?.title ?? ''), JSON.stringify(now));
  log('promoted', sh(`dumpsys notification --noredact | grep -iE "promot" | head -8`).trim());
  await finger('3 over'); check('your own number', /zelf ingevuld/.test(await lockText()));
  sh('input keyevent KEYCODE_BACK'); await sleep(1200);
  check('back does not leave it', /Straks set/.test(await lockText()) && locked(), await lockText());
  await off(20000); await on(); png('06-rest-later');
  check('after a while dark it still stands there, with the rest further', /Straks set/.test(await lockText()) && locked(), await lockText());
  const h = await ev(() => [innerWidth * devicePixelRatio / 2, innerHeight * devicePixelRatio]); sh(`input swipe ${Math.round(h[0])} ${Math.round(h[1] - 130)} ${Math.round(h[0])} ${Math.round(h[1] - 1300)} 250`); await sleep(1200); png('07-all');
  check('the whole training pulled up with a finger', /Afronden en wisselen/.test(await lockText()) && await ev(() => document.querySelector('[data-testid=forge-lock] .pull-sheet button').getAttribute('aria-expanded') === 'true'));
  sh('input keyevent KEYCODE_HOME'); await sleep(2500); png('08-home-locked'); log('home while locked', front(), keyguard());
  // The rest ends while the phone sleeps: the notification says the set again once the screen is on.
  await off(500); await on(2000); if (!/MainActivity/.test(front())) { sh('wm dismiss-keyguard'); await sleep(1500); png('08b-code'); await code(); sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(3000); await off(); await on(); }
  check('and above the lock again', locked() && /MainActivity/.test(front()), front());
  await finger('Overslaan'); await finger('Je training inklappen'); await finger('Set gedaan'); await finger('korter'); for (let i = 0; i < 9; i++) await finger('korter');
  now = notice(); log('short rest', JSON.stringify(now)); await off(60000); await on(1500); now = notice(); png('09-rest-over');
  check('the rest is over after sleeping: the set is back', now !== undefined && !/^Rust/.test(now.title ?? '') && now.showChronometer !== 'true', JSON.stringify(now));
  await finger('Op slot'); await sleep(1500); png('10-code'); await code(); png('11-unlocked');
  check('the code opens all of Forge', !locked() && (await lockText()) === 'none', keyguard());
  // The power button right after the code: the phone locks at once and Forge stays covered.
  for (let i = 0; i < 3; i++) { await off(); await on(); await finger('Op slot'); await sleep(1500); sh('input text 1234'); await sleep(500); sh('input keyevent KEYCODE_ENTER'); await sleep(150 + i * 250); sh('input keyevent KEYCODE_SLEEP'); await sleep(2500); const dark = await lockText(); await on(1200); check(`locked again ${150 + i * 250} ms after the code: still covered`, !locked() || (dark !== 'none' && (await lockText()) !== 'none'), `${String(dark).slice(0, 40)} ${keyguard()}`); }
  png('11b-again'); await finger('Op slot'); await sleep(1500); await code();
  check('and the code opens Forge again', !locked() && (await lockText()) === 'none', keyguard());
  sh('cmd statusbar expand-notifications'); await sleep(2000); png('12-shade'); sh('cmd statusbar collapse'); await sleep(1000);
  sh('input keyevent KEYCODE_HOME'); await sleep(2000); png('13-chip');
  await off(); await on(); png('14-lock-from-home');
  check('locked from another app: the ordinary lock screen with the notification', locked() && notice() !== undefined, front());
  sh('wm dismiss-keyguard'); await sleep(1500); await code(); sh(`am start -W -n ${PKG}/app.ascend.training.MainActivity`); await sleep(3000);
  // All sets, then Afronden with the code: the app must stay in front.
  await off(); await on();
  for (let i = 0; i < 60; i++) { const t = String(await lockText()); if (/Al je sets|none/.test(t)) break; await finger(/Overslaan/.test(t) ? 'Overslaan' : 'Set gedaan'); }
  png('17-all-done'); await finger('Afronden'); await sleep(1500); await code(); await sleep(1500); png('18-finish');
  check('Afronden after the code: the app stays in front', !locked() && /MainActivity/.test(front()) && /Afronden/.test(String(await text())), `${front()} ${String(await text()).slice(-200)}`);
  sh('input keyevent KEYCODE_BACK'); await sleep(1500);
  sh('input keyevent KEYCODE_BACK'); await sleep(3000); png('15-left');
  check('leaving Forge takes the notification away', notice() === undefined, JSON.stringify(notice()));
  await off(); await on(); png('16-behind'); check('and the app is behind the lock again', locked() && !/occluded=true/i.test(keyguard()), `${front()} ${keyguard()}`);
} catch (e) { check('the walk came to its end', false, e.message.slice(0, 400)); png('x-error'); }
fs.writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
const crash = fs.readFileSync(`${OUT}/logcat.txt`, 'utf8').split('\n').filter((l) => /AndroidRuntime.*Process: app\.ascend|ANR in app\.ascend|libc.*Fatal signal.*ascend/.test(l));
check('no crash', !crash.length, crash.join(' '));
log(results.filter(([ok]) => ok).length, 'of', results.length, 'passed');
process.exit(results.every(([ok]) => ok) ? 0 : 1);
