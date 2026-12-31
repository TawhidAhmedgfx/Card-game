// Is the live server healthy and is the download there? Touches no account. Run by .github/workflows/live.yml
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const app = JSON.parse(readFileSync('app.json', 'utf8')), S = app.server; let bad = 0;
const check = async (name, f) => { try { console.log('ok  ', name, (await f()) ?? ''); } catch (e) { bad++; console.log('FAIL', name, e.message); } };
const must = (x, m) => { if (!x) throw new Error(m); };
await check('server answers', async () => { const j = await (await fetch(`${S}/api/health`)).json(); must(j.ok && j.app === 'plaxo' && j.version === app.version, JSON.stringify(j)); return `Plaxo ${j.version}, accounts kept: ${!j.fresh}, anybody may sign up: ${j.open}`; });
await check('web version loads', async () => { const h = await (await fetch(S)).text(), js = /\/assets\/index-[\w-]+\.js/.exec(h)?.[0]; must(js, 'no script'); const t = await (await fetch(S + js)).text(); must(t.includes('onShellUpdate'), 'old version is online'); return js; });
await check('phones can fetch this version inside the app', async () => {
  const j = await (await fetch(`${S}/files.json`)).json(), all = Object.entries(j.files); must(j.version === app.version && j.shell === app.shell && all.length > 80, `${j.version}, ${j.shell}, ${all.length} files`);
  for (const [path, [sha, size]] of all) { const d = Buffer.from(await (await fetch(S + path)).arrayBuffer()); must(d.length === size && createHash('sha256').update(d).digest('hex') === sha, `${path} differs`); } return `${all.length} files, every one as listed`;
});
await check('Dead Zone: every big file is there, and other addresses may read it', async () => {
  const r = await fetch(`${S}/dz/list9.json`), j = await r.json(), old = await (await fetch(`${S}/dz/files.json`)).json(), all = [...[j, old].flatMap(l => [...Object.entries(l.files), ...Object.entries(l.extra.files), ...Object.entries(l.songs.files), ...Object.entries(l.bera?.files ?? {})])]; must(j.v === app.version && j.total < 35e6 /* the three small grounds came with 4.0 */ && old.v === '3.8.0' && all.length > 150 && all.length > 60 && r.headers.get('access-control-allow-origin') === '*', `${j.v}, ${all.length} files, ${r.headers.get('access-control-allow-origin')}`);
  for (const [n, [size, sha]] of all) { const d = Buffer.from(await (await fetch(`${S}/dz/${n}?${sha}`)).arrayBuffer()); must(d.length === size && createHash('sha256').update(d).digest('hex').startsWith(sha), `${n} differs`); } return `${all.length} files, ${(j.total / 1e6).toFixed(1)} MB`;
});
await check('Dead Zone: the referee can open the town', async () => { const j = await (await fetch(`${S}/api/dz`)).json(); must(j.parts > 20000 && j.doors > 200, JSON.stringify(j)); return JSON.stringify(j); });  // at: the data centre of a match, hub: of the lobby
await check('Dead Zone: nobody gets into a match without a ticket', () => new Promise((ok, no) => { const w = new WebSocket(`${S.replace('http', 'ws')}/arena/0000000000000000?k=x`); setTimeout(() => no(new Error('no answer')), 15000); w.onerror = () => no(new Error('refused')); w.onmessage = e => String(e.data).includes('gone') && ok(); }));
await check('the page behind a shared link', async () => { const h = await (await fetch(`${S}/get`)).text(); must(h.includes(`${S}/icon-512.png`) && h.includes('href="/app"'), 'not there'); });
await check('wrong login is refused politely', async () => { const r = await fetch(`${S}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'nobody here', pin: '0000', code: '', lang: 'bn' }) }), j = await r.json(); must(j.error === 'login_wrong', JSON.stringify(j)); });
await check('live connection opens and talks back', () => new Promise((ok, no) => { const t = Date.now(), w = new WebSocket(`${S.replace('http', 'ws')}/ws`); setTimeout(() => no(new Error('no answer')), 15000); w.onerror = () => no(new Error('refused')); w.onopen = () => w.send(JSON.stringify({ t: 'auth', token: 'x', active: true })); w.onmessage = e => JSON.parse(e.data).t === 'logout' && ok(`${Date.now() - t} ms`); }));
await check('app may call the server from the phone', async () => { const r = await fetch(`${S}/api/login`, { method: 'OPTIONS', headers: { origin: 'https://localhost', 'access-control-request-method': 'POST' } }); must(r.headers.get('access-control-allow-origin') === '*', 'blocked'); });
await check('download link gives the Android app', async () => { const r = await fetch(`${S}/app`), b = new Uint8Array(await r.arrayBuffer()); must(b[0] === 80 && b[1] === 75 && b.length > 4e6, `${r.status}, ${b.length} bytes`); return `${(b.length / 1e6).toFixed(1)} MB`; });
await check('installed apps can find the server', async () => { const j = await (await fetch('https://raw.githubusercontent.com/TawhidAhmedgfx/Card-game/main/app.json')).json(); must(j.server === S && j.version === app.version, JSON.stringify(j)); return j.version; });
process.exit(bad ? 1 : 0);
