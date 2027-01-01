import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import pkg from './package.json' with { type: 'json' };
import app from './app.json' with { type: 'json' };

/** Lists every finished file with its SHA-256 and size. Installed apps read it to fetch only what changed. shell = the oldest Android part these files work with. */
const list = (): Plugin => ({
  name: 'file-list', apply: 'build',
  // The opening needs its picture in the very first frame, so it travels inside the page
  transformIndexHtml: html => html.replace('src="/p-wink.webp"', () => `decoding="sync" src="data:image/webp;base64,${readFileSync('public/p-wink.webp').toString('base64')}"`),
  closeBundle() {
    writeFileSync('dist/get.html', readFileSync('dist/get.html', 'utf8').replaceAll('__SERVER__', app.server));
    const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).filter(f => !/dist\/(files\.json|files\.sig|get\.html|_headers)$/.test(f.replaceAll('\\', '/'))).sort();
    writeFileSync('dist/files.json', JSON.stringify({ version: pkg.version, shell: app.shell, files: Object.fromEntries(files.map(f => { const d = readFileSync(f); return [f.replaceAll('\\', '/').slice(4), [createHash('sha256').update(d).digest('hex'), d.length]]; })) }));
  },
});
const dzNames = () => readdirSync('dzpack', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name).replaceAll('\\', '/').slice(7)).filter(n => n !== 'people.json').sort();
const dzPart = (kind: string) => { let total = 0; const files = Object.fromEntries(dzNames().filter(n => (/^(fine|songs|bera|bon)\//.exec(n)?.[1] ?? '') === kind).map(n => { const d = readFileSync(`dzpack/${n}`); total += d.length; return [n, [d.length, createHash('sha256').update(d).digest('hex').slice(0, 16)]]; })); return { total, files }; };
const dzList = JSON.stringify({ v: pkg.version, ...dzPart(''), extra: dzPart('fine'), songs: dzPart('songs'), bera: dzPart('bera'), bon: dzPart('bon') }); // bon: the jungle. extra: pictures for close up, only High and Ultra fetch them. songs: come after the game
/** Phones that still have 3.8 or older ask for files.json and find there what they know: their own files lie in dzold/ and stay. From 3.9 on the list is list9.json. */
/** The large files of Dead Zone. The server offers them under /dz; they are not in the list above, so the app and its updates stay small. */
const deadzone = (): Plugin => {
  return {
    name: 'dead-zone',
    configureServer(s) { s.middlewares.use('/dz', (q, r, next) => { const n = q.url!.split('?')[0]!.slice(1); if (n === 'list9.json') return void r.end(dzList); const at = existsSync(`dzpack/${n}`) ? 'dzpack' : 'dzold'; if (!existsSync(`${at}/${n}`)) return next(); if (n.endsWith('.js')) r.setHeader('content-type', 'text/javascript'); if (n.endsWith('.wasm')) r.setHeader('content-type', 'application/wasm'); r.end(readFileSync(`${at}/${n}`)); }); },
    generateBundle(_, b) { for (const k of Object.keys(b)) if (k.includes('basis_transcoder')) delete b[k]; },  // the pack brings its own
    closeBundle() { for (const d of ['dzold', 'dzpack']) cpSync(d, 'dist/dz', { recursive: true, filter: f => !f.endsWith('people.json') }); writeFileSync('dist/dz/list9.json', dzList); },
  };
};
export default defineConfig({
  plugins: [react(), tailwind(), list(), deadzone()],
  define: { __VERSION__: JSON.stringify(pkg.version), __SERVER__: JSON.stringify(app.server), __DZLIST__: JSON.stringify(createHash('sha256').update(dzList).digest('hex')) },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
