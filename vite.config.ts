import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page app: index.html (login) + every page in app/.
const pages = Object.fromEntries([
  ['index', resolve(import.meta.dirname, 'index.html')],
  ['tentang', resolve(import.meta.dirname, 'tentang.html')],
  ...readdirSync(resolve(import.meta.dirname, 'app'))
    .filter((f) => f.endsWith('.html'))
    .map((f) => [`app/${f.replace('.html', '')}`, resolve(import.meta.dirname, 'app', f)]),
]);

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: { input: pages },
  },
  server: {
    port: 5173,
    strictPort: true,
    // The API runs on Node during development (see src/server/dev-server.ts).
    // xfwd adds X-Forwarded-Host so the API's Origin check sees the browser-facing host.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', xfwd: true } },
  },
});
