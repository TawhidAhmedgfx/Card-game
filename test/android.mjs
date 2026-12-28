// The real app on an Android emulator, against a server on this machine. Run by .github/workflows/build.yml
import { _android as android } from 'playwright';
import { execFile, execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const PKG = 'com.tawhidahmed.tashadda', ZONE = 'com.tawhidahmed.deadzone', OUT = process.argv[2] ?? '.', SERVER = 'http://localhost:8787';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 5e7, timeout: 120_000 }), sh = c => adb('shell', c), sleep = ms => new Promise(r => setTimeout(r, ms));
// the same without holding up everything else: the made-up phones of the hotspot live in this process, and a phone that is silent for 7 seconds counts as gone
const later = (a, o = {}) => new Promise((ok, no) => execFile('adb', a, { maxBuffer: 5e7, timeout: 120_000, ...o }, (e, out) => e ? no(Object.assign(e, { stdout: out })) : ok(out))), ash = c => later(['shell', c]), ashot = async n => writeFileSync(`${OUT}/${n}.png`, await later(['exec-out', 'screencap', '-p'], { encoding: 'buffer' }));
const shot = n => writeFileSync(`${OUT}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
// ONLY="Dead Zone" runs just that step after the sign-up. Such a short run never counts as passed
const ONLY = process.env.ONLY; let fails = 0, n = 0;
async function step(name, f) {
  if (ONLY && n >= 2 && !name.includes(ONLY)) return;
  try { const v = await f(); console.log('ok  ', name, v ?? ''); } catch (e) { fails++; console.log('FAIL', name, String(e.message ?? e).split('\n')[0], String(e.stderr ?? '').slice(0, 300)); }
  try { shot(`${String(++n).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-').slice(0, 40)}`); } catch { /* the picture is optional */ }
}
const until = async (f, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { try { const v = await f(); if (v) return v; } catch { /* again */ } if (Date.now() > end) throw new Error(`timed out: ${what}`); await sleep(300); } };
/** how much of the 3D picture is plain grey or black, and how many colours it has */
const PAINTED = "(()=>{const g=__dz,c=g.gl.getContext();g.gl.setRenderTarget(null);g.gl.render(g.scene,g.cam);const W=c.drawingBufferWidth,H=c.drawingBufferHeight,p=new Uint8Array(W*H*4);c.readPixels(0,0,W,H,c.RGBA,c.UNSIGNED_BYTE,p);let k=0,q=new Set();for(let i=0;i<p.length;i+=4){const a=p[i],b=p[i+1],d=p[i+2];q.add(a>>2<<12|b>>2<<6|d>>2);if((a===b&&b===d)||a+b+d<18)k++}return [Math.round(k/(W*H)*100),q.size]})()";
const must = (x, what) => { if (!x) throw new Error(what); };
/** Finds something on the phone's own screens (picker, notifications) and taps it. */
const nodes = () => { try { sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1'); } catch { return []; } return [...sh('cat /sdcard/u.xml').matchAll(/<node [^>]*>/g)].map(m => m[0]).map(x => ({ x, text: /text="([^"]*)"/.exec(x)?.[1] ?? '', desc: /content-desc="([^"]*)"/.exec(x)?.[1] ?? '', id: /resource-id="([^"]*)"/.exec(x)?.[1] ?? '', b: /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(x).slice(1).map(Number) })); };
const tapNode = async (match, what, ms = 12000) => { const k = await until(() => nodes().find(match), what, ms); sh(`input tap ${(k.b[0] + k.b[2]) >> 1} ${(k.b[1] + k.b[3]) >> 1}`); return k; };

// A friend, played by this script
const post = async (p, b) => { const r = await fetch(SERVER + p, { method: 'POST', body: JSON.stringify(b), headers: { 'content-type': 'application/json' } }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j; };
async function friend(name) {
  const { token } = await post('/api/signup', { name, pin: '1234', code: 'adda71', lang: 'bn' }), ws = new WebSocket(SERVER.replace('http', 'ws') + '/ws'), got = [];
  await new Promise(r => (ws.onopen = r)); ws.onmessage = e => { if (typeof e.data === 'string' && e.data !== 'pong') got.push(JSON.parse(e.data)); };
  ws.send(JSON.stringify({ t: 'auth', token, active: true, v: '9.0.0' })); setInterval(() => ws.send('ping'), 15000);
  const hello = await until(() => got.find(m => m.t === 'hello'), 'friend online');
  return { me: hello.me, got, users: hello.users, say: m => ws.send(JSON.stringify(m)) };
}

let device; const connect = async () => { [device] = await android.devices(); device.setDefaultTimeout(30000); }; await connect();
let page, swapping = false; const errors = []; // swapping: this test itself has stopped the server
// A page that was closed stays in the tool's memory while the app's process lives on, so a dead one means: connect afresh.
const ready = async w => { const p = await w.page(); return (await p.evaluate(() => document.readyState === 'complete')) && p; };
const attach = async (pkg = PKG) => {
  page = await until(async () => {
    const w = device.webViews().find(x => x.pkg() === pkg); if (!w) return;
    try { return await Promise.race([ready(w), sleep(8000).then(() => { throw new Error('no answer'); })]); }
    catch (e) { console.log('     (connecting to the app page again)', String(e.message).split('\n')[0]); await device.close().catch(() => {}); await connect(); }
  }, 'the app page', 60000);
  page.setDefaultTimeout(12000); await page.locator('#splash').waitFor({ state: 'detached', timeout: 15000 }); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && !(swapping && /handshake response/.test(m.text())) && errors.push(`${m.text()} ${m.location().url} (after step ${n})`));
};
const btn = (name, exact = false) => page.getByRole('button', { name, exact });
const shown = () => page.evaluate(() => document.documentElement.dataset.v); // the version on the screen
const box = async l => { const b = await l.boundingBox(), k = await page.evaluate(() => devicePixelRatio); return { x: Math.round((b.x + b.width / 2) * k), y: Math.round((b.y + b.height / 2) * k), b, k }; };
const touch = async l => { const p = await box(l); sh(`input tap ${p.x} ${p.y}`); }; // a real finger, not a scripted click
/** The emulator draws without a graphics card and now and then loses a tap. Taps up to three times and says how many it took. */
const touchFor = async (l, seen) => { for (let k = 1; k <= 3; k++) { await touch(l); try { await (typeof seen === 'function' ? until(seen, 'the effect', 4000) : seen.waitFor({ timeout: 4000 })); return k; } catch { /* again */ } } throw new Error('three taps did nothing'); };

const startUpdate = async () => { const was = await shown(); return touchFor(btn('আপডেট করো'), async () => { try { return (await page.getByRole('alertdialog').count()) || (await shown()) !== was; } catch { return true; } }); }; // the page is gone: Android is installing already

/** Films the opening of the app, as nobody can judge an animation from single pictures. */
const film = async name => { const r = spawn('adb', ['shell', 'screenrecord', '--time-limit', '14', '--size', '540x1168', '/sdcard/o.mp4'], { stdio: 'ignore' }); await sleep(1200); sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await new Promise(ok => r.on('exit', ok)); await sleep(500); try { adb('pull', '/sdcard/o.mp4', `${OUT}/${name}.mp4`); } catch { /* optional */ } };
await step('app opens', async () => {
  for (const p of ['POST_NOTIFICATIONS', 'RECORD_AUDIO', 'CAMERA']) try { sh(`pm grant ${PKG} android.permission.${p}`); } catch { /* older Android */ }
  await film('opening-first'); await attach(); await btn('নতুন অ্যাকাউন্ট').waitFor({ timeout: 30000 });
  return await page.evaluate(() => navigator.userAgent.match(/Chrome\/\S+/)[0]);
});
await step('sign up with touch', async () => {
  await touch(btn('নতুন অ্যাকাউন্ট')); await page.getByLabel('নাম').fill('Tawhid'); await page.getByLabel('গোপন পিন').fill('1234'); 
  await btn('অ্যাকাউন্ট খোলো').click(); await page.locator('nav').waitFor({ timeout: 20000 }); await sleep(1500);
});
const pal = await friend('Ayon');
let me; pal.say({ t: 'find', q: 'Tawhid', from: 0 }); await until(() => (me = pal.got.find(m => m.t === 'found')?.users[0]?.id), 'my id');
const tab = name => page.locator('nav').getByRole('button', { name }).click(), top = () => page.locator('.page').last();
await step('friend request is accepted by touch', async () => { pal.say({ t: 'friend', uid: me, do: 'add' }); await page.locator('nav').getByRole('button', { name: 'বন্ধুরা' }).click({ timeout: 60000 }); await btn('গ্রহণ করো').waitFor(); /* the emulator may stand still for a while after its start */ await touch(btn('গ্রহণ করো')); await until(() => pal.got.some(m => m.t === 'rel' && m.rel === 'friend'), 'friends'); });
await step('the new app over the version before: account, friends and settings stay', async () => {
  if (!existsSync('app-old.apk')) return 'no older app here'; const was = await shown(), keep = () => page.evaluate(() => [localStorage.getItem('token'), localStorage.getItem('prefs')].join(' ')); await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('prefs') ?? '{}'); localStorage.setItem('prefs', JSON.stringify({ ...p, back: 'green' })); }); await sleep(9000); /* the phone writes it down only after a few seconds */ const k = await keep(), one = sh(`dumpsys package ${PKG}`).match(/userId=\d+|appId=\d+/)?.[0];
  adb('install', '-r', '-g', 'app-now.apk'); await sleep(1500); sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await sleep(4000); await attach(); await page.locator('nav').waitFor({ timeout: 40000 }); must((await shown()) !== was, `still ${was}`); { const now = await keep(); must(now === k, `something was lost: ${k.slice(-160)} / ${now.slice(-160)}`); } must(sh(`dumpsys package ${PKG}`).match(/userId=\d+|appId=\d+/)?.[0] === one, 'Android took it for another app'); await page.locator('nav').getByRole('button', { name: 'বন্ধুরা' }).click(); await page.getByText('Ayon').first().waitFor(); return `${was} -> ${await shown()}`;
});
await step('page keeps clear of the status bar', async () => { const v = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat'))); must(v > 10, `--sat ${v}`); return `${v}px`; });

await step('picture chooser opens', async () => { await tab('প্রোফাইল'); await sleep(400); await touch(btn('ছবি বদলাও')); await sleep(4500); });
await step('picture is picked and cropped', async () => {
  const pick = k => /photo\.jpg|Photo taken/i.test(k.text + k.desc) || /icon_thumb|thumbnail|item_media/i.test(k.id);
  // Android now and then hands over a photo that cannot be read at all. The app says so, and the person picks it once more
  let tries = 0; const cannot = e => /could not be (read|decoded)/.test(e), use = btn('এই ছবি দাও'), said = page.getByText('ছবিটা খোলা গেল না');
  for (let open = false; !open;) {
    if (++tries > 3) throw new Error('three picks, no picture'); if (tries > 1) { console.log('     (that photo could not be read, picking it again)', errors.filter(cannot).join(' | ')); errors.splice(0, errors.length, ...errors.filter(e => !cannot(e))); await said.waitFor({ state: 'detached' }); await touch(btn('ছবি বদলাও')); await sleep(4500); }
    try { await tapNode(pick, 'the picture', 8000); } catch (e) { writeFileSync(`${OUT}/picker.txt`, nodes().map(k => `${k.id} | ${k.text} | ${k.desc} | ${k.b}`).join('\n')); throw e; }
    open = await until(async () => (await said.count()) || errors.some(cannot) && !(await use.count()) ? 'no' : (await use.count()) && (await use.isEnabled()) && 'yes', 'the photo opens or is refused', 20000) === 'yes';
  }
  await sleep(600); shot('crop'); await touch(use); await until(() => page.locator('img[src*="/api/avatar/"]').first().evaluate(e => e.complete && e.naturalWidth === 512), 'saved picture'); return `opened on pick ${tries}`;
});

await step('practice table opens upright and turns with the button', async () => {
  await tab('হোম'); await page.locator('nav').getByRole('button', { name: 'তাসঘর' }).click(); await top().getByRole('button', { name: 'কল ব্রিজ', exact: true }).click(); await sleep(500); await touch(top().getByRole('button', { name: 'বটের সাথে প্র্যাকটিস' })); await btn('প্র্যাকটিস শুরু').click(); await sleep(1200);
  must(await page.evaluate(() => innerWidth < innerHeight), 'upright first'); shot('upright'); const taps = await touchFor(btn('মেনু'), btn('ফোন ঘোরাও')); await sleep(600); const turns = await touchFor(btn('ফোন ঘোরাও'), () => page.evaluate(() => innerWidth > innerHeight)); await sleep(1300);
  const tip = nodes().find(k => k.text === 'Got it'); if (tip) sh(`input tap ${(tip.b[0] + tip.b[2]) >> 1} ${(tip.b[1] + tip.b[3]) >> 1}`); // Android's own one-time hint
  return `${await page.evaluate(() => `${innerWidth}x${innerHeight}`)}, menu opened on tap ${taps}, turned on tap ${turns}`;
});
await step('shuffle runs smoothly', () => page.evaluate(() => new Promise(r => { let k = 0; const from = performance.now(), f = () => { k++; performance.now() - from < 1500 ? requestAnimationFrame(f) : r(`${Math.round(k / 1.5)} frames a second on an emulator without a graphics card`); }; f(); })));
await step('a card is dragged to the table with a finger', async () => {
  const bid = page.locator('.sheet button[aria-label$=" কল"]'), legal = page.locator('.hand button[data-legal]');
  await until(async () => { if (await bid.count()) await touch(bid.nth(1)); return legal.count(); }, 'my turn', 40000); await sleep(800); shot('turn');
  const left = await page.locator('.hand button').count(), p = await box(legal.first()), s = await page.evaluate(() => [innerWidth, innerHeight]);
  sh(`input swipe ${p.x - Math.round(p.b.width * p.k * .35)} ${p.y} ${Math.round(s[0] * p.k / 2)} ${Math.round(s[1] * p.k * .42)} 450`);
  await until(async () => (await page.locator('.hand button').count()) < left, 'card leaves the hand', 5000);
});
await step('back button leaves the table and turns upright', async () => {
  sh('input keyevent 4'); await top().waitFor(); let how = '';
  // With auto-rotate on, the phone's own sensor decides. When this emulator's sensor is asleep, the same is checked with auto-rotate off
  try { await until(() => page.evaluate(() => innerWidth < innerHeight), 'portrait', 8000); } catch { how = 'with auto-rotate off. ' + sh('dumpsys window displays').split('\n').filter(l => /mLastOrientation|UserRotationMode|mProposedRotation|mPredictedRotation|mCurrentAppOrientation/.test(l)).map(l => l.trim()).join(' ').slice(0, 400); sh('settings put system user_rotation 0'); sh('settings put system accelerometer_rotation 0'); await until(() => page.evaluate(() => innerWidth < innerHeight), 'portrait'); }
  return how;
});
await step('the phone itself may turn the screen too', async () => { sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1'); await until(() => page.evaluate(() => innerWidth > innerHeight), 'landscape'); await sleep(900); sh('input keyevent 4'); await sleep(500); sh('input keyevent 4'); await sleep(900); shot('home-sideways'); sh('settings put system user_rotation 0'); await until(() => page.evaluate(() => innerWidth < innerHeight), 'portrait'); await sleep(1500); });

// low is for weak phones, medium for most others: finer light, shadows and bumps. This machine draws with its processor, so the picture is small
for (const level of ['low', 'medium']) await step(`Dead Zone (${level}): opens, falls, the town is painted, closes`, async () => {
  const notes = []; page.on('console', m => (/^Dead Zone/.test(m.text()) || (m.type() === 'warning' && /GL/.test(m.text()))) && notes.length < 12 && notes.push(m.text().slice(0, 300)));
  await page.evaluate(preset => localStorage.setItem('dz-settings', JSON.stringify({ picked: true, preset, own: { dots: .5, view: 150 } })), level); const first = level === 'low'; if (!first) { await page.evaluate(() => location.reload()); await sleep(6000); await page.locator('nav').waitFor({ timeout: 30000 }); }
  await btn('ডেড জোন').first().click(); const t0 = Date.now(); if (first) await btn('নামানো শুরু').click(); await btn('একা খেলো').waitFor({ timeout: 120000 }); const files = Date.now() - t0;
  await until(() => page.evaluate(() => innerWidth > innerHeight), 'sideways'); const t2 = Date.now(); await page.waitForFunction(() => [...document.querySelectorAll('[data-dz] *')].some(e => e.style.opacity === '1' && e.style.left), null, { timeout: 120000, polling: 500 }); const stood = Date.now() - t2; await sleep(9500); shot(`dz-square-${level}`); await btn('একা খেলো').click(); await btn('শুরু করো').last().click(); const t1 = Date.now(); const phase = (...l) => page.waitForFunction(l => l.includes(globalThis.__dz?.hud.phase), l, { timeout: 240000, polling: 500 });
  await phase('ship', 'sky', 'play'); const took = Date.now() - t1; await sleep(1500); shot(`dz-ship-${level}`); await page.waitForFunction(() => { const g = globalThis.__dz; return g.hud.phase !== 'ship' || g.go && g.go - g.link.now() < 11800; }, null, { timeout: 60000, polling: 100 }); shot(`dz-jump-${level}`); if (await btn('বাদ দাও').count()) await btn('বাদ দাও').dispatchEvent('pointerdown', undefined, { timeout: 2500 }).catch(() => { /* they are in the sky already, there the button is gone */ }); await phase('play'); await sleep(3000); shot(`dz-fall-${level}`); const y = () => page.evaluate(() => __dz.me.y), y0 = await y(); await until(async () => (await y()) < y0 - 5, 'falling', 60000);
  await page.evaluate(() => { const g = __dz, m = g.link.match.at(0), y = g.w.land(62, 31); Object.assign(g.me.b, { x: 62, z: 31, y, vy: 0, ground: true }); Object.assign(m, { x: 62, z: 31, y, f: 0, at: 0, past: [] }); g.hud.fall = g.hud.chute = false; g.input.pitch = -.25; /* he stands about for minutes here while pictures are taken: nobody may kill him meanwhile */ setInterval(() => { const f = g.link.match.at(0); if (f && !f.dead) f.hp = 200; }, 150); }); await sleep(9000); shot(`dz-town-${level}`);
  const seen = await page.evaluate(PAINTED), s = await page.evaluate(() => { const g = __dz.gl, c = g.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'), n = performance.memory?.usedJSHeapSize; return `${__dz.hud.fps} frames a second, ${innerWidth}x${innerHeight}, ${Math.round((n ?? 0) / 1e6)} MB of memory, ${e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''}, error ${c.getError()}`; }); if (notes.length) console.log('     ', notes.join(' | '));
  await page.evaluate(() => { const g = __dz, m = g.me, s = g.link.match.at(0), held = [{ k: 'ak', fit: [] }, { k: 'dmr', fit: [] }, { k: 'p9', fit: [] }, null]; for (const x of [m, s]) Object.assign(x, { vest: 2, helm: 2, bag: 1, cur: 0, held }); g.dress(m); m.fig.carry(held, 0, true); g.input.yaw += 2.2; }); await sleep(9000); shot(`dz-gun-${level}`);  // to be looked at: whole people, hands on the gun, on the graphics driver of a phone
  if (!first) { // at the wheel of the car on a village road: dashboard, glass and wheels on the graphics driver of a phone, and the real buttons for driving
    await page.evaluate(() => { __dz.input.pitch = -.08; __dz.emote(24); }); /* a picture takes seconds here: not from the beginning, but from the middle */ await until(() => page.evaluate(() => { const f = __dz.me.fig; if (f?.showing !== 'drum' || !f.emo) return false; f.emo.t = 1.2; f.emoW = 1; return true; }), 'an emote is shown', 20000); await sleep(9000); shot('dz-emote-medium'); await until(() => page.evaluate(() => { const f = __dz.me.fig; f.emote(''); return !f.showing; }), 'and ends', 9000);
    // an ice wall with the two real buttons: into the hand, then up; what the graphics driver of a phone makes of the ice
    await page.evaluate(() => { const g = __dz, M = g.link.match, f = M.at(0), x = 2, z = 100, y = g.w.land(x, z); f.items.wall = 3; Object.assign(f, { x, z, y, at: 0, past: [] }); Object.assign(g.me.b, { x, z, y, vy: 0, ground: true }); g.input.yaw = 0; g.input.pitch = -.12; M.show(f); }); const wall = page.locator('[data-dz] [data-k=wall]'); await wall.waitFor({ timeout: 60000 }); await sleep(9000); /* another part of the town: the first pictures there take long */ page.setDefaultTimeout(60000); await touch(wall); await until(() => page.evaluate(() => __dz.hud.wall === 'ok' || __dz.ice.walls.size === 1), 'the wall is in his hand', 40000); /* at one picture a second the finger is down longer than a tap: then it stands at once, as it should */ if (await page.evaluate(() => !__dz.ice.walls.size)) await touch(page.locator('[data-dz] [data-k=fire]')); page.setDefaultTimeout(12000); await until(() => page.evaluate(() => __dz.ice.walls.size === 1 && __dz.link.match.walls.size === 1 && __dz.hud.me.items.wall === 2), 'it stands, the referee agrees', 40000); await sleep(9000); shot('dz-ice-medium'); await page.evaluate(() => { const M = __dz.link.match, q = [...M.walls.values()][0]; q.hp = 110; M.chip(q, 5, 0, __dz.link.now()); }); await sleep(7000); shot('dz-ice2-medium');
    const id = await page.evaluate(() => { const g = __dz, M = g.link.match, c = g.cars.find(c => c.k === 'car' && !c.dead), x = -380, z = -60, y = g.w.land(x, z); for (const o of [c, M.cars[c.id]]) Object.assign(o, { x, y, z, yaw: 0 }); Object.assign(g.me.b, { x: x + 2.2, z, y, vy: 0, ground: true }); Object.assign(M.at(0), { x: x + 2.2, z, y, at: 0, past: [] }); g.me.b.yaw = 0; g.link.send(['ride', c.id]); return c.id; });
    await until(() => page.evaluate(id => __dz.me.car === id, id), 'he sits in the car', 30000); await sleep(9000); shot('dz-car-medium'); await page.evaluate(() => { __dz.input.yaw += 2.4; __dz.input.pitch = -.12; }); await sleep(6000); shot('dz-car2-medium'); notes.push(`car ${id}`);
  }
  sh('input keyevent 4'); const out = page.locator('[data-dz]').getByRole('button', { name: 'বের হও' }).last(); await out.waitFor({ timeout: 90000 }); await out.evaluate(e => e.click(), null, { timeout: 90000 }); await btn('একা খেলো').waitFor({ timeout: 60000 }); await sleep(1000); sh('input keyevent 4'); await until(() => page.evaluate(() => innerWidth < innerHeight), 'upright again', 30000); await sleep(600);
  must(seen[0] < 30 && seen[1] > 600, `the town is not painted: ${seen}`); return `files after ${files} ms, somebody stands in the square after ${stood} ms, match after ${took} ms, ${s}, ${seen[0]}% grey, ${seen[1]} colours`;
});
// Only with [2gb] in the message: a phone with 2 GB, three matches one after the other. Android throws a page out of memory when it takes too much, then its process has another number
if (ONLY?.startsWith('Three')) await step('Three matches one after the other with 2 GB', async () => {
  await page.evaluate(() => { localStorage.removeItem('dz-settings'); }); await btn('ডেড জোন').first().click(); await btn('নামানো শুরু').click(); await btn('একা খেলো').waitFor({ timeout: 200000 }); const pid = () => sh('ps -A -o PID,NAME').split('\n').filter(l => /webview.*sandboxed|sandboxed_process/.test(l)).map(l => l.trim().split(/\s+/)[0]).join(), p0 = pid(), out = [], phase = (...l) => page.waitForFunction(l => l.includes(globalThis.__dz?.hud.phase), l, { timeout: 300000, polling: 500 }); await sleep(15000); const chosen = await page.evaluate(() => JSON.parse(localStorage.getItem('dz-settings') ?? '{}').preset);
  for (let k = 0; k < 3; k++) {
    await btn('একা খেলো').click({ timeout: 60000 }); await btn('শুরু করো').last().click(); await phase('play'); await sleep(2000);
    for (const [x, z] of [[62, 31], [2, 100], [-60, -88]]) { await page.evaluate(([x, z]) => { const g = __dz, m = g.link.match.at(0), y = g.w.land(x, z); Object.assign(g.me.b, { x, z, y, vy: 0, ground: true }); Object.assign(m, { x, z, y, f: 0, at: 0, past: [], hp: 200 }); g.hud.fall = g.hud.chute = false; g.input.pitch = -.1; }, [x, z]); await sleep(8000); } shot(`2gb-match-${k + 1}`);
    out.push(await page.evaluate(() => `${Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6)} MB, ${__dz.hud.fps} a second`)); const seen = await page.evaluate(PAINTED); must(seen[0] < 30 && seen[1] > 600, `the town is not painted: ${seen}`); must(pid() === p0, `the page was thrown out: ${p0} ${pid()}`);
    sh('input keyevent 4'); const o = page.locator('[data-dz]').getByRole('button', { name: 'বের হও' }).last(); await o.waitFor({ timeout: 90000 }); await o.evaluate(e => e.click(), null, { timeout: 90000 }); await btn('একা খেলো').waitFor({ timeout: 90000 }); await sleep(2500);
  }
  must(chosen === 'low', `chose ${chosen} with 2 GB`); return `${out.join(' | ')}; whole app ${/TOTAL PSS:\s+(\d+)/.exec(sh(`dumpsys meminfo ${PKG}`))?.[1]} KB; free ${/MemAvailable:\s+(\d+)/.exec(sh('cat /proc/meminfo'))?.[1]} KB of ${/MemTotal:\s+(\d+)/.exec(sh('cat /proc/meminfo'))?.[1]}`;
});
// A match that is still open would slow down everything that follows: this machine needs seconds for one picture
if (await page.locator('[data-dz]').count().catch(() => 1)) { await page.evaluate(() => location.reload()); await sleep(8000); await page.locator('nav').waitFor({ timeout: 60000 }); }
await step('background connection runs', async () => { await until(() => sh(`dumpsys activity services ${PKG}`).includes('NotifyService'), 'service'); await until(() => adb('logcat', '-d', '-s', 'TashNotify').includes('ready'), 'server answered', 20000); });
await step('message notification while the app is closed', async () => {
  sh('input keyevent 3'); await sleep(2500); pal.say({ t: 'msg', conv: [pal.me, me].sort().join(':'), text: 'khelbi naki dost', cid: 'x1' });
  await until(() => sh('dumpsys notification --noredact').includes('khelbi naki dost'), 'notification', 15000); sh('cmd statusbar expand-notifications'); await sleep(1800);
});
await step('tapping it opens that chat', async () => { await tapNode(k => /khelbi naki dost/.test(k.text), 'notification on screen'); await sleep(2500); await attach(); await page.getByLabel('মেসেজ লেখো').waitFor(); must(await page.getByText('khelbi naki dost').count(), 'message is shown'); });
await step('keyboard does not cover the message box', async () => {
  await touch(page.getByLabel('মেসেজ লেখো')); await sleep(2500); const h = await page.evaluate(() => [innerHeight, screen.height, document.querySelector('textarea').getBoundingClientRect().bottom]);
  must(h[2] <= h[0] + 1, `box at ${h[2]} of ${h[0]}`); sh('input text asteci'); await sleep(500); await touch(btn('পাঠাও', true)); await until(() => pal.got.some(m => m.t === 'msg' && m.msg.text === 'asteci'), 'friend got the answer');
  await sleep(1500); const h2 = await page.evaluate(() => [innerHeight, document.activeElement.tagName]); must(h2[0] === h[0] && h2[1] === 'TEXTAREA' && /mInputShown=true/.test(sh('dumpsys input_method')), `keyboard went away: ${h2}`); shot('keyboard-stays'); return h.join(' ');
});
await step('voice note is recorded on the phone and reaches the friend', async () => { await touch(btn('ভয়েস রেকর্ড')); await sleep(2600); shot('recording'); await touch(btn('পাঠাও', true)); const m = await until(() => pal.got.find(x => x.t === 'msg' && x.msg.kind === 'voice'), 'voice note'); const f = await fetch(`${SERVER}/api/file/${m.msg.text.split('|')[0]}`); must(f.ok && f.headers.get('content-type').startsWith('audio/'), 'it is a sound file'); return `${m.msg.text.split('|')[1]}s ${(await f.arrayBuffer()).byteLength} bytes`; });
await step('still works after swiping the app away', async () => {
  sh('input keyevent 4'); await sleep(500); sh('input keyevent 187'); await sleep(2500); const s = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number); sh(`input swipe ${s[0] >> 1} ${Math.round(s[1] * .5)} ${s[0] >> 1} 50 180`); await sleep(2500); sh('input keyevent 3'); await sleep(1500);
  pal.say({ t: 'msg', conv: [pal.me, me].sort().join(':'), text: 'app bondho ekhon', cid: 'x2' }); await until(() => sh('dumpsys notification --noredact').includes('app bondho ekhon'), 'notification', 25000);
});
await step('call rings while the app is closed', async () => { pal.say({ t: 'call', to: me, video: false }); await until(() => /channel=calls/.test(sh('dumpsys notification --noredact')), 'call notification', 15000); sh('cmd statusbar expand-notifications'); await sleep(2000); });
await step('answering the call', async () => {
  try { await tapNode(k => /কল দিচ্ছে/.test(k.text), 'call on screen', 5000); } catch { sh(`am start -n ${PKG}/.MainActivity`); }
  try { sh('cmd statusbar collapse'); } catch { /* already gone */ } await sleep(4000); await attach(); await btn('কল ধরো').waitFor({ timeout: 20000 }); await touch(btn('কল ধরো'));
  await until(() => pal.got.some(m => m.t === 'call' && m.call?.live), 'call is live'); await until(() => pal.got.some(m => m.t === 'voice' && m.members.length), 'phone joined the voice'); await sleep(1500);
  must(sh(`dumpsys activity services ${PKG}`).includes('CallService'), 'microphone may stay on in the background');
});
await step('voice of the phone reaches a friend', async () => {
  const v = pal.got.filter(m => m.t === 'voice').at(-1), call = pal.got.filter(m => m.t === 'call').at(-1).call; pal.say({ t: 'voice', ch: `call:${call.id}`, mic: true, cam: false });
  await until(() => pal.got.some(m => m.t === 'rtc' && (m.data.sdp || m.data.relay)), 'phone starts the voice link', 20000); await btn('কল শেষ করো').click(); return `${v.members.length} member`;
});
await step('the app can be shared to other apps', async () => {
  await tab('হোম').catch(() => {}); while (await page.locator('.page').count()) { await btn('ফিরে যাও').last().click(); await sleep(400); } await tab('হোম'); await btn('সেটিংস').click(); await sleep(500); await touch(top().getByRole('button', { name: 'অ্যাপ শেয়ার করো' })); await until(() => nodes().some(k => /\/get/.test(k.text)) || sh('dumpsys activity activities').includes('ChooserActivity'), 'share window', 12000); await sleep(800); shot('share'); sh('input keyevent 4'); await sleep(900);
});
await step('news still arrives when Android has closed the connection', async () => {
  try {
  sh('input keyevent 3'); await sleep(800); sh(`su 0 pm disable ${PKG}/.NotifyService`); await sleep(1500);
  // as if Android did not let it run
  pal.say({ t: 'msg', conv: [pal.me, me].sort().join(':'), text: 'ghum theke otho', cid: 'x9' }); await sleep(500); sh(`cmd jobscheduler run -f ${PKG} 11`);
  await until(() => sh('dumpsys notification --noredact').includes('ghum theke otho'), 'notification', 25000); await sleep(500); const how = /checked, \d+ notices/.exec(adb('logcat', '-d', '-s', 'TashNotify'))?.[0]; must(how, 'it came another way'); return how;
  } finally { sh(`su 0 pm enable ${PKG}/.NotifyService`); }
});
// ---- the app Dead Zone beside Plaxo, with the same account ----
const inFront = () => /(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/.exec(sh('dumpsys activity activities'))?.[0] ?? '', open = pkg => sh(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`), of = pkg => sh('dumpsys notification --noredact').split('NotificationRecord(').filter(x => x.includes(`pkg=${pkg} `)).join('\n'), version = pkg => /versionName=(\S+)/.exec(sh(`dumpsys package ${pkg}`))?.[1];
/** out of the room, whichever window he is in */ const LEAVE = () => new Promise(async ok => { const w = new WebSocket('ws://localhost:8787/ws'); await new Promise(r => (w.onopen = r)); w.send(JSON.stringify({ t: 'auth', token: localStorage.getItem('token'), active: false, v: '9.9.9' })); w.onmessage = e => { if (JSON.parse(e.data).t === 'hello') { w.send('{"t":"fight","do":"leave"}'); setTimeout(() => { w.close(); ok(); }, 800); } }; });
let room; const callMe = async () => { pal.got.length = 0; pal.say({ t: 'fight', do: 'leave' }); await sleep(400); pal.say({ t: 'fight', do: 'make', kind: 'squad', rules: {}, open: false }); room = (await until(() => pal.got.find(m => m.t === 'fight' && m.room), 'the friend has a room')).room.code; pal.say({ t: 'fight', do: 'invite', uid: me }); };
const inTeam = () => until(() => pal.got.some(m => m.t === 'fight' && m.room?.players?.some(p => p.uid === me)), 'he came into the room', 60000), WAS = 'app-dz.apk';
if (existsSync(WAS) && !ONLY) {
  await step('Dead Zone is installed beside Plaxo and signs in with the same account', async () => {
    adb('install', '-r', '-g', WAS); sh(`appops set ${ZONE} REQUEST_INSTALL_PACKAGES allow`); must(version(ZONE) && version(PKG), 'both are there'); open(ZONE); await sleep(4000); await attach(ZONE); await btn('লগইন').waitFor({ timeout: 40000 }); must(!(await btn('বটের সাথে').count()), 'cards are offered'); must(await page.evaluate(() => Shell.app() === 'dz' && innerWidth < innerHeight), 'upright until signed in'); await sleep(800); shot('zone-sign-in');
    await touch(btn('লগইন')); await page.getByLabel('নাম').fill('Tawhid'); await page.getByLabel('গোপন পিন').fill('1234'); await page.locator('form button').last().click(); await until(async () => { try { return await page.evaluate(() => !!localStorage.getItem('token')); } catch { return true; } }, 'signed in', 30000); return version(ZONE); });
  // the server here says that a newer app exists, so Dead Zone brings itself up to date: it must fetch its own file, never that of Plaxo
  await step('Dead Zone fetches its own update, Plaxo is not touched', async () => {
    const was = version(PKG); for (let k = 0; k < 40 && version(ZONE) !== '9.0.0'; k++) { await sleep(2000); const ask = nodes().find(x => /^(Update|Install)$/i.test(x.text)); if (ask) { shot('zone-update'); sh(`input tap ${(ask.b[0] + ask.b[2]) >> 1} ${(ask.b[1] + ask.b[3]) >> 1}`); } } must(version(ZONE) === '9.0.0', `Dead Zone is ${version(ZONE)}`); must(version(PKG) === was, `Plaxo is ${version(PKG)}`);
    await sleep(2500); open(ZONE); await sleep(4000); await attach(ZONE); await btn('নামানো শুরু').waitFor({ timeout: 60000 }); must(await page.evaluate(() => innerWidth > innerHeight), 'sideways after signing in'); await sleep(1500); shot('zone-first'); return `Dead Zone ${version(ZONE)}, Plaxo ${version(PKG)}`; });
  await step('Dead Zone alone: a practice match', async () => {
    await page.evaluate(() => localStorage.setItem('dz-settings', JSON.stringify({ picked: true, preset: 'low', own: { dots: .5, view: 120 } }))); await touch(btn('নামানো শুরু')); await btn('একা খেলো').waitFor({ timeout: 180000 }); await page.waitForFunction(() => !document.querySelector('[data-pic]') && [...document.querySelectorAll('[data-dz] *')].some(e => e.style.opacity === '1' && e.style.left), null, { timeout: 120000, polling: 500 }); await sleep(3000); shot('zone-lobby'); await btn('একা খেলো').click({ timeout: 60000 }); await btn('শুরু করো').last().click(); await page.waitForFunction(() => ['ship', 'sky', 'play'].includes(globalThis.__dz?.hud.phase), null, { timeout: 240000, polling: 500 }); await sleep(3000); const seen = await page.evaluate(PAINTED); shot('zone-match'); must(seen[1] > 200, `not painted: ${seen}`); await page.evaluate(() => location.reload()); await sleep(9000); await attach(ZONE); await btn('একা খেলো').waitFor({ timeout: 90000 }); return `${seen[1]} colours`; });
  await step('an invitation comes from Dead Zone and opens it', async () => {
    await until(() => sh(`dumpsys activity services ${ZONE}`).includes('NotifyService'), 'its background connection'); sh('input keyevent 3'); await until(() => page.evaluate(() => __lan.away()), 'Dead Zone knows that nobody looks', 30000); /* only then a notification is due */ await sleep(1500); await callMe(); await until(() => /ডেড জোনে ডাকছে/.test(of(ZONE)), 'notification of Dead Zone', 25000); await sleep(6000); must(!/ডেড জোনে ডাকছে/.test(of(PKG)), 'Plaxo says it too'); sh('cmd statusbar expand-notifications'); await sleep(1800); shot('zone-notice'); await tapNode(k => /ডেড জোনে ডাকছে/.test(k.text), 'on the screen'); await until(() => inFront().includes(ZONE), 'Dead Zone in front', 20000); await inTeam(); await sleep(6000); shot('zone-team'); });
  await step('Plaxo is still signed in, and hands an invitation over to Dead Zone', async () => {
    pal.say({ t: 'fight', do: 'leave' }); await attach(ZONE); await page.evaluate(LEAVE); sh('input keyevent 3'); await sleep(2500);
    open(PKG); await sleep(3500); await attach(); if (await page.locator('.page, [data-dz]').count()) { await page.evaluate(() => location.reload()); await sleep(7000); await attach(); } await page.locator('nav').waitFor({ timeout: 30000 }); await callMe(); await page.getByRole('alert').waitFor({ timeout: 20000 }); shot('zone-card-in-plaxo'); await touch(page.getByRole('alert').getByRole('button', { name: 'যোগ দাও' })); await until(() => inFront().includes(ZONE), 'Dead Zone in front', 20000); await inTeam(); pal.say({ t: 'fight', do: 'leave' }); });
  await step('Dead Zone goes, Plaxo stays as it was', async () => { await attach(ZONE).then(() => page.evaluate(LEAVE)).catch(e => console.log('     ', String(e.message).split('\n')[0])); adb('uninstall', ZONE); await sleep(2500); sh(`am force-stop ${PKG}`); await sleep(800); open(PKG); await sleep(5000); await attach(); /* from the very start, not from where it stood */ await page.locator('nav').waitFor({ timeout: 30000 }); must(!(await page.locator('[data-dz]').count()), 'Dead Zone is open in Plaxo'); must(await page.evaluate(() => !!localStorage.getItem('token')), 'signed out'); });
}

// ---- playing by hotspot. The internet is really cut: only 10.0.2.0/24 is left, that is this machine, like the other phones in a hotspot ----
let kit; const hotspot = async () => { if (!kit) { execSync('npx esbuild test/lan/steps.mjs --bundle --platform=node --format=esm --outfile=lansteps.gen.mjs --log-level=error'); kit = await import('../lansteps.gen.mjs'); } return kit; };
const su = c => { try { return sh(`su 0 ${c}`); } catch (e) { if (e.stdout) return String(e.stdout); /* ended by its time limit */ console.log('     ', c, String(e.stderr || e.message).slice(0, 120)); return ''; } };
const internet = async on => {
  if (!on) { swapping = true; su('iptables -N HOT'); su('iptables -F HOT'); su('iptables -A HOT -o lo -j RETURN'); su('iptables -A HOT -d 10.0.2.0/24 -j RETURN'); su('iptables -A HOT -j REJECT'); su('iptables -I OUTPUT 1 -j HOT'); su('ip6tables -I OUTPUT 1 ! -o lo -j REJECT'); try { adb('reverse', '--remove', 'tcp:8787'); } catch { /* was not there */ } return; }
  su('iptables -D OUTPUT -j HOT'); su('ip6tables -D OUTPUT ! -o lo -j REJECT'); adb('reverse', 'tcp:8787', 'tcp:8787'); await sleep(500); swapping = false;
};
// A guest needs WiFi. Android sometimes drops the WiFi of the emulator when it leads to no internet; on a real phone somebody would choose it again
const wifi = async () => { const on = () => /state: CONNECTED|state: COMPLETED|Wifi is connected/i.test(sh('cmd wifi status')); if (on()) return; console.log('      the WiFi of the emulator is gone, choosing it again'); for (let i = 0; i < 3; i++) { su('svc wifi enable'); await sleep(1500); su('cmd wifi connect-network AndroidWifi open'); try { await until(on, 'WiFi', 20000); await sleep(1500); return; } catch { su('svc wifi disable'); await sleep(2000); } } };
const fresh = async () => { sh(`am force-stop ${PKG}`); await sleep(800); sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await sleep(3500); await attach(); };
// Android tells an app that it was left only when the home screen has come to rest, at the latest after 10 seconds: a busy emulator needs all of them
const outside = async (g, held, back) => { const t = Date.now(); await page.evaluate(() => { if (globalThis.__T) return; const T = globalThis.__T = { l: [], raf: 0, tick: 0 }, t0 = Date.now(), L = s => { T.l.push(`${((Date.now() - t0) / 1000).toFixed(1)} ${s}`); if (T.l.length > 90) T.l.splice(8, 30, '…'); }, o = globalThis.onShellActive; globalThis.onShellActive = on => { L(`Android says ${on ? 'here' : 'left'}`); o(on); }; document.addEventListener('visibilitychange', () => L(document.visibilityState)); const f = () => { T.raf++; requestAnimationFrame(f); }; f(); setInterval(() => T.tick++, 100); setInterval(() => { const z = globalThis.__dz; L(`${T.raf} pictures ${T.tick} ticks${z ? ` ${z.hud?.phase} ${Math.round(z.link?.now?.() - z.t0)}` : ''} ${__lan.why?.() ?? ''}`); T.raf = T.tick = 0; }, 3000); });
  await ash('input keyevent 3'); console.log(`      home key ${Date.now() - t} ms`); try { await until(held, 'the others see that the host is away', 35000); console.log(`      away after ${Date.now() - t} ms`); } catch (e) { throw new Error(`${e.message}: ${await trace()}`); } await sleep(4000); await ashot('lan-home'); await ash(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); const u = Date.now(); await until(back, 'it goes on', 25000); console.log(`      back after ${Date.now() - u} ms`); };
/** the page has to answer; if it does not: where its threads and those of the web view stand */
let spy; const watch = async () => { spy = await page.context().newCDPSession(page); spy.seen = null; spy.on('Debugger.paused', e => { spy.seen = e.callFrames.map(f => `${f.functionName || '?'} ${f.url.split('/').pop()}:${f.location.lineNumber}:${f.location.columnNumber}`).join(' < '); }); await spy.send('Debugger.enable'); };
const alive = async () => { if (await Promise.race([page.evaluate(() => 1), sleep(20000).then(() => 0)])) return; const cpu = await ash('top -H -b -n 2 -d 3').catch(e => e.message); writeFileSync(`${OUT}/top.txt`, cpu); void spy?.send('Debugger.pause').catch(() => {}); await sleep(12000); console.log('      the page is at:', spy?.seen ?? 'nothing: it waits for something outside of its code'); const where = async (pid) => ash(`su 0 sh -c "for t in /proc/${pid}/task/*; do echo \$(cat \$t/comm) \$(cut -d' ' -f3,14,15 \$t/stat) \$(cat \$t/wchan) \$(cat \$t/syscall); done"`).catch(e => e.message); const pids = (await ash('ps -A -o PID,NAME')).split('\n').filter(l => /tashadda|sandboxed_process/.test(l)); let all = ''; for (const l of pids) { const [pid, name] = l.trim().split(/\s+/); all += `\n######## ${name} ${pid}\n${await where(pid)}\n${await ash(`su 0 debuggerd -b ${pid}`).catch(e => e.message)}`; } writeFileSync(`${OUT}/stacks.txt`, all); throw new Error('the page stands still'); };
/** what the page has noticed, for the time after something went wrong */
const trace = async () => { const l = await Promise.race([page.evaluate(() => [document.hidden, __lan.away(), !!__lan.lan(), Date.now(), ...(globalThis.__T?.l ?? [])].join(' | ')), sleep(6000).then(() => 'the page does not answer')]).catch(e => e.message); return `${l} || ${(await ash('dumpsys activity activities')).split('\n').filter(l => /ResumedActivity|mSleeping/.test(l)).join(' ')} ${(await later(['logcat', '-b', 'events', '-d'])).split('\n').filter(l => /wm_|am_anr|am_freeze/.test(l) && /tashadda|nexuslauncher|launcher3/.test(l)).slice(-14).join(' ; ')}`; };
let lans = 0; if (!ONLY || ONLY.startsWith('hotspot')) { if (ONLY) { /* the files of Dead Zone have to be there before the internet is gone */ await btn('ডেড জোন').first().click(); await btn('নামানো শুরু').click(); await btn('একা খেলো').waitFor({ timeout: 120000 }); } await internet(false); await fresh(); }
await step('hotspot: without internet the app opens and offers it', async () => { await btn('হটস্পটে খেলো').first().waitFor({ timeout: 20000 }); const out = await page.evaluate(async () => { const r = []; for (const u of ['https://raw.githubusercontent.com/TawhidAhmedgfx/Card-game/main/app.json', 'https://example.com', 'http://localhost:8787/api/health']) try { await fetch(u, { mode: 'no-cors', signal: AbortSignal.timeout(6000) }); r.push(u); } catch { /* good */ } return r; }); must(!out.length, `the internet is not off: ${out}`); });
await step('hotspot: this phone opens the room, a whole game of every card game', async () => {
  const { hostCards } = await hotspot(), took = []; adb('forward', 'tcp:45454', 'tcp:45454'); let heard = 'nobody asked';
  for (const g of ['callbridge', 'twentynine', 'marriage', 'rummy', 'teenpatti', 'bridge']) { took.push(await hostCards(page, 'localhost:45454', g, g === 'callbridge' ? { mid: async l => { await ashot('lan-table'); const ip = /inet (10\.0\.2\.\d+)/.exec(await ash('ip -4 addr show wlan0'))?.[1]; heard = (await ash(`su 0 sh -c "echo -n 'PLAXO?1' | timeout 3 nc -u ${ip} 45453"`).catch(e => String(e.stdout ?? ''))).slice(0, 60) || `no answer at ${ip}`; must(/mKeepScreenOn=true|KEEP_SCREEN_ON/.test(await ash('dumpsys window')), 'the screen stays on'); await outside(l, () => l.every(x => x.held), () => l.every(x => !x.held)); } } : {})); lans++; }
  return `${took.join(', ')}; asked who is there: ${heard}`;
});
await step('hotspot: a whole match of Dead Zone, two against two, this phone is the referee', async () => {
  await page.evaluate(() => localStorage.setItem('dz-settings', JSON.stringify({ picked: true, preset: 'low', own: { dots: .5, view: 120 } }))); await fresh(); const { hostZone } = await hotspot(); adb('forward', 'tcp:45454', 'tcp:45454'); if (ONLY) await watch(); let v; try { v = await hostZone(page, 'localhost:45454', { shot: ashot, mid: async ph => { for (let i = 1; i <= (ONLY?.length > 9 ? 6 : 1); i++) { const seen = ph.map(p => p.tells.filter(t => t[0] === 'hold').length); await outside(ph, () => ph.every((p, k) => p.tells.filter(t => t[0] === 'hold').length > seen[k]), () => ph.every(p => (p.hellos ?? 0) > i)).catch(e => { throw new Error(`guests ${JSON.stringify(ph.map((p, k) => ({ closed: !!p.closed, gone: p.gone, hellos: p.hellos, parcels: p.in, holds: [seen[k], p.tells.filter(t => t[0] === 'hold').length], last: p.tells.at(-1)?.[0] })))} ${e.message}`); }); await sleep(4000); await alive(); } } }); } catch (e) { throw new Error(`${e.message} ${await trace()}`); } lans++; return v;
});
await step('hotspot: this phone comes into the room of another one, loses the line and is back', async () => {
  await wifi(); await fresh(); const { joinCards } = await hotspot(), nc = spawn('adb', ['shell', `su 0 sh -c "echo '{\\\"p\\\":45460,\\\"n\\\":\\\"Ayon\\\",\\\"g\\\":\\\"callbridge\\\",\\\"v\\\":\\\"9\\\",\\\"c\\\":2,\\\"id\\\":\\\"x\\\",\\\"count\\\":3}' | nc -u -l -p 45453 -w 40"`], { stdio: 'ignore' }); const v = await joinCards(page, '10.0.2.2', 45460, 'dist', { shot: ashot }); nc.kill(); lans++; return v;
});
await step('hotspot: the results wait and go to the history with the next internet', async () => {
  must(lans > 0, 'nothing was played'); const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('lan-done') ?? '[]').length); must(kept === lans, `${kept} of ${lans} are kept`); await internet(true); await fresh(); await page.locator('nav').waitFor({ timeout: 30000 });
  await until(async () => (await page.evaluate(() => __lan.matches().filter(m => m.lan && m.id < 0).length)) >= Math.min(lans, 12), 'they are in the history', 30000); must((await page.evaluate(() => JSON.parse(localStorage.getItem('lan-done') ?? '[]').length)) === 0, 'nothing is sent twice'); await tab('আমি').catch(() => {}); await sleep(900); shot('lan-history'); return `${lans} results`;
});
await internet(true); if (await page.locator('.page, [data-dz]').count().catch(() => 1)) await fresh(); await page.locator('nav').waitFor({ timeout: 30000 }).catch(() => {});
await step('new version is announced on Home and in a notification', async () => {
  sh(`am force-stop ${PKG}`); await sleep(800); await film('opening'); await attach(); await btn('আপডেট করো').waitFor({ timeout: 15000 }); await until(() => /Plaxo 9\.0\.0/.test(sh('dumpsys notification --noredact')) || adb('logcat', '-d', '-s', 'TashNotify').includes('shown update'), 'notification about the update', 30000);
});
await step('update installs over the app and nobody is signed out', async () => {
  sh(`appops set ${PKG} REQUEST_INSTALL_PACKAGES allow`); await startUpdate(); const v = () => /versionName=(\S+)/.exec(sh(`dumpsys package ${PKG}`))[1];
  await sleep(6000); shot('updating'); const asked = nodes().find(k => /^(Update|Install)$/i.test(k.text)); if (asked) sh(`input tap ${(asked.b[0] + asked.b[2]) >> 1} ${(asked.b[1] + asked.b[3]) >> 1}`);
  await until(() => v() === '9.0.0', 'the new version', 60000); await until(() => /আপডেট হয়ে গেছে/.test(sh('dumpsys notification --noredact')), 'ready again notice', 15000); sh('cmd statusbar expand-notifications'); await sleep(1500); shot('updated-notice'); sh('cmd statusbar collapse');
  sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await sleep(4000); await attach(); await page.locator('nav').waitFor({ timeout: 20000 }); return `${asked ? 'Android asked once' : 'no question asked'}, now ${v()}`;
});
/** Puts other web files and another newest version online, like a push to GitHub does. */
const serve = async (dist, version) => { swapping = true;
  execSync('pkill -f "[w]rangler dev" || true; pkill workerd || true'); await sleep(1500); cpSync(dist, 'dist', { recursive: true, force: true });
  spawn('npm', ['run', 'server', '--', '--var', `LATEST:${version}`, '--var', 'APP_URL:http://localhost:8788/next.apk', '--var', 'DZ_URL:http://localhost:8788/dz-next.apk'], { detached: true, stdio: 'ignore' }).unref();
  await until(async () => (await (await fetch(`${SERVER}/api/health`)).json()).version === version, 'server with the new version', 60000);
};
const native = () => /versionName=(\S+)/.exec(sh(`dumpsys package ${PKG}`))[1];
await step('the next update opens inside the app, without installing', async () => {
  await serve('dist-91', '9.1.0'); await btn('আপডেট করো').waitFor({ timeout: 45000 }); shot('update-card'); const t0 = Date.now(); await startUpdate(); await sleep(350); shot('updating-inside');
  await until(async () => { try { return (await shown()) === '9.1.0'; } catch { await attach(); return false; } }, 'version 9.1.0 on the screen', 60000); const took = Date.now() - t0; await page.locator('nav').waitFor({ timeout: 20000 }); must(native() === '9.0.0', 'nothing was installed'); await sleep(2600); shot('updated-inside');
  sh(`am force-stop ${PKG}`); await sleep(600); sh(`monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`); await sleep(3500); await attach(); must((await shown()) === '9.1.0', 'and it stays'); await page.locator('nav').waitFor({ timeout: 20000 }); await sleep(1500); must(!(await btn('আপডেট করো').count()), 'no more update on Home');
  return `${took} ms, ${/TashWeb.*?: (\d+ files, \d+ bytes)/.exec(adb('logcat', '-d', '-s', 'TashWeb'))?.[1]}`;
});
await step('a broken update heals itself', async () => {
  await serve('dist-92', '9.2.0'); await btn('আপডেট করো').waitFor({ timeout: 45000 }); await startUpdate(); await until(() => /the new version did not open, going back/.test(adb('logcat', '-d', '-s', 'TashWeb')), 'giving up', 60000); await sleep(3500); await attach(); await page.locator('nav').waitFor({ timeout: 20000 }); must((await shown()) === '9.0.0', 'back on the packed version'); return 'still signed in';
});
await step('a newer version comes from the phone of a friend, only with our mark', async () => {
  const { takeNewer } = await hotspot(), sig = readFileSync('dist-93/files.sig'); await internet(false); await wifi(); await page.locator('nav').waitFor(); const door = async () => { if (!(await btn('হটস্পটে খেলো').count())) await tab('তাসঘর').catch(() => btn('তাসঘর').first().click()); await btn('হটস্পটে খেলো').first().waitFor({ timeout: 20000 }); };
  try {
    writeFileSync('dist-93/files.sig', Buffer.from(sig.toString().split('').reverse().join(''))); await door(); let x = await takeNewer(page, '10.0.2.2', 45470, 'dist-93', '9.3.0'); shot('lan-update'); await x.take(); await until(() => /this list was not made by us/.test(adb('logcat', '-d', '-s', 'TashWeb')), 'a wrong mark is refused', 30000); must((await shown()) === '9.0.0', 'nothing changed'); x.h.close(); await sleep(4000);
    writeFileSync('dist-93/files.sig', sig); if (await page.locator('.page').count()) { await btn('ফিরে যাও').last().click(); await sleep(500); } await door(); x = await takeNewer(page, '10.0.2.2', 45471, 'dist-93', '9.3.0'); await x.take(); await until(async () => { try { return (await shown()) === '9.3.0'; } catch { await attach(); return false; } }, 'version 9.3.0 on the screen', 60000); x.h.close(); return 'refused with a wrong mark, taken with ours, no internet';
  } finally { writeFileSync('dist-93/files.sig', sig); await internet(true); }
});
await step('no errors', async () => {
  const crash = adb('logcat', '-d', '-b', 'crash'); if (crash.includes(PKG)) { writeFileSync(`${OUT}/crash.txt`, crash); throw new Error('the app crashed, see crash.txt'); }
  // Android takes the graphics away from an app nobody looks at. Then three.js reports a shader with error number 0 and without a word of the compiler; a real one has lines with ERROR
  const gone = e => /Shader Error 0 - VALIDATE_STATUS false/.test(e) && !/ERROR:/.test(e);
  if (errors.length) writeFileSync(`${OUT}/page-errors.txt`, errors.join('\n\n----\n\n'));
  const bad = errors.filter(e => !gone(e) && !/raw\.githubusercontent|ERR_|Failed to fetch|favicon\.ico/.test(e)); must(!bad.length, bad.join(' | '));
});
try { writeFileSync(`${OUT}/logcat.txt`, adb('logcat', '-d').split('\n').filter(l => /Tash|chromium|AndroidRuntime|tashadda/.test(l) && !/AppsFilter|artd/.test(l)).slice(-600).join('\n')); } catch { /* optional */ }
console.log(fails ? `\n${fails} FAILED` : ONLY ? '\nONLY A PART WAS RUN' : '\nALL PASSED'); process.exit(fails || ONLY ? 1 : 0);
