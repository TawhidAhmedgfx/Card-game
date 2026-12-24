import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
    const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).filter(f => !/dist\/(files\.json|get\.html)$/.test(f.replaceAll('\\', '/'))).sort();
    writeFileSync('dist/files.json', JSON.stringify({ version: pkg.version, shell: app.shell, files: Object.fromEntries(files.map(f => { const d = readFileSync(f); return [f.replaceAll('\\', '/').slice(4), [createHash('sha256').update(d).digest('hex'), d.length]]; })) }));
  },
});
export default defineConfig({
  plugins: [react(), tailwind(), list()],
  define: { __VERSION__: JSON.stringify(pkg.version), __SERVER__: JSON.stringify(app.server) },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
