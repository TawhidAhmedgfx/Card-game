import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import pkg from './package.json' with { type: 'json' };
import app from './app.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwind()],
  define: { __VERSION__: JSON.stringify(pkg.version), __SERVER__: JSON.stringify(app.server) },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
