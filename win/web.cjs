// The files the window shows: those packed in the exe, or newer ones from our server. The same way as on the phones (Web.java):
// files.json lists every file with its SHA-256, files.sig is the mark of our key on that list. Only what changed is fetched, kept under
// its SHA-256, and a version that does not open is thrown away again. Sign-in and settings live elsewhere and are never touched.
const fs = require('node:fs'), path = require('node:path'), { createHash, verify } = require('node:crypto');
const sha = d => createHash('sha256').update(d).digest('hex');
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
class Web {
  /** packed: the folder in the exe; home: a folder of its own that we may write to; key: our public key; get(url) → Buffer */
  constructor({ packed, home, key, get }) { Object.assign(this, { packed, home, key, get, busy: false, trial: false }); fs.mkdirSync(home, { recursive: true }); this.own = JSON.parse(fs.readFileSync(path.join(packed, 'files.json'), 'utf8')); this.now = this.own; }
  file(n) { return path.join(this.home, n); }
  state(x) { let s = {}; try { s = JSON.parse(fs.readFileSync(this.file('state.json'), 'utf8')); } catch { /* the first time */ } if (x) { s = { ...s, ...x }; fs.writeFileSync(this.file('state.new'), JSON.stringify(s)); fs.renameSync(this.file('state.new'), this.file('state.json')); } return s; }
  /** where the bytes of one file are */
  place([h], p) { return this.own.files[p]?.[0] === h ? path.join(this.packed, p) : this.file(h); }
  /** chooses the version each time the window opens */
  start() {
    this.now = this.own; this.trial = false; if (!fs.existsSync(this.file('files.json'))) return this.tidy();
    try {
      const m = JSON.parse(fs.readFileSync(this.file('files.json'), 'utf8')), s = this.state(); if (!newer(m.version, this.own.version)) throw new Error('the exe itself is as new as ' + m.version);
      const works = s.ok === m.version || s.before === m.version; if (!works && (s.tries ?? 0) >= 2) throw new Error(m.version + ' did not open'); for (const [p, f] of Object.entries(m.files)) if (fs.statSync(this.place(f, p)).size !== f[1]) throw new Error('damaged: ' + p);
      if (!works) { this.state({ tries: (s.tries ?? 0) + 1 }); this.trial = true; } this.now = m;
    } catch (e) { console.log('back to the packed version:', e.message); this.drop(); }
  }
  /** the new version does not work: away with it, and never again; the one before it comes back */
  drop() { try { const v = JSON.parse(fs.readFileSync(this.file('files.json'), 'utf8')).version; if (this.state().ok !== v) this.state({ bad: v }); } catch { /* none */ } fs.rmSync(this.file('files.json'), { force: true }); this.now = this.own; this.trial = false; if (fs.existsSync(this.file('before.json'))) { fs.renameSync(this.file('before.json'), this.file('files.json')); this.start(); } else this.tidy(); }
  /** the page runs */
  ready() { if (this.now !== this.own) this.state({ ok: this.now.version, tries: 0 }); if (this.trial) fs.rmSync(this.file('before.json'), { force: true }); this.trial = false; this.tidy(); }
  tidy() { if (this.busy) return; const keep = new Set(Object.values(this.now.files).map(f => f[0])); try { for (const f of Object.values(JSON.parse(fs.readFileSync(this.file('before.json'), 'utf8')).files)) keep.add(f[0]); } catch { /* none */ } for (const n of fs.readdirSync(this.home)) if (/^[0-9a-f]{64}(\.part)?$/.test(n) && !keep.has(n)) fs.rmSync(this.file(n), { force: true }); }
  read(p) { const f = this.now.files[p]; if (!f) return null; const d = fs.readFileSync(this.place(f, p)); if (sha(d) !== f[0]) throw new Error('damaged: ' + p); return d; }
  /** fetches a newer version; say(0..99), then 'ready' or 'fail' */
  async update(server, say) {
    if (this.busy) return; this.busy = true;
    try {
      const list = await this.get(server + '/files.json'), sig = await this.get(server + '/files.sig'); if (!verify('sha256', list, this.key, Buffer.from(sig.toString('utf8').trim(), 'base64'))) throw new Error('the list does not carry our mark');
      const m = JSON.parse(list.toString('utf8')); if (!newer(m.version, this.now.version)) throw new Error('not newer: ' + m.version); if (this.state().bad === m.version) throw new Error(m.version + ' did not open before');
      for (const p of Object.keys(m.files)) if (!/^\/[\w./-]+$/.test(p) || p.includes('..')) throw new Error('strange name'); const have = ([h, p]) => this.own.files[p]?.[0] === h || fs.existsSync(this.file(h));
      const need = Object.entries(m.files).map(([p, f]) => [f[0], p, f[1]]).filter(f => !have(f)), total = need.reduce((a, f) => a + f[2], 0) || 1; let got = 0; say(1);
      const one = async () => { for (let f; (f = need.shift()); ) { const d = await this.get(server + f[1]); if (d.length !== f[2] || sha(d) !== f[0]) throw new Error('arrived damaged: ' + f[1]); fs.writeFileSync(this.file(f[0] + '.part'), d); fs.renameSync(this.file(f[0] + '.part'), this.file(f[0])); got += f[2]; say(Math.min(99, Math.round(got / total * 99))); } }; await Promise.all([one(), one(), one(), one()]);
      if (this.now !== this.own) { fs.copyFileSync(this.file('files.json'), this.file('before.json')); this.state({ before: this.now.version }); } fs.writeFileSync(this.file('files.new'), list); fs.renameSync(this.file('files.new'), this.file('files.json')); this.state({ tries: 0 }); say('ready');
    } catch (e) { console.log('update:', e.message); say('fail'); } finally { this.busy = false; }
  }
}
module.exports = { Web, newer };
