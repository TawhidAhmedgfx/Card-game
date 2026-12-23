// Makes one HTML file with the practice games, for sharing a quick look: node preview.mjs out.html
import { build } from 'vite';
import { writeFileSync } from 'node:fs';
process.env.VITE_SERVER = 'https://localhost'; // no server: practice only
const { output } = await build({ logLevel: 'error', build: { write: false, assetsInlineLimit: 1e8, rollupOptions: { output: { inlineDynamicImports: true } } } });
const get = ext => output.filter(f => f.fileName.endsWith(ext)).map(f => String(f.code ?? f.source)).join('\n');
const html = get('.html').replace(/<script type="module"[^>]*><\/script>|<link rel="(stylesheet|manifest|icon|apple-touch-icon)"[^>]*>/g, '')
  .replace('</head>', () => `<style>${get('.css')}</style></head>`).replace('</body>', () => `<script type="module">${get('.js').replaceAll('</script', '<\\/script')}</script></body>`);
writeFileSync(process.argv[2], html);
