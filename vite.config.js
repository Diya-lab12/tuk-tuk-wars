import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
// the site-wide security headers from vercel.json, so `npm run preview` behaves like production
const siteHeaders = Object.fromEntries((vercel.headers.find(h => h.source === '/(.*)')?.headers || []).map(h => [h.key, h.value]));

// Runs api/ai.js and api/voice.js (the Vercel Functions) inside `npm run dev` and `npm run preview`, so live AI can be tried locally.
// Server-only variables (ANTHROPIC_*, AI_*, UPSTASH_*) are read from .env / .env.local into process.env here;
// they are never exposed to the browser bundle (only VITE_* variables are, and the game uses none).
function localApi(mode){
  const env = loadEnv(mode, root, '');
  for (const [k, v] of Object.entries(env)) if (/^(ANTHROPIC_|AI_|UPSTASH_|SARVAM_|VOICE_)/.test(k) && process.env[k] === undefined) process.env[k] = v;
  const attach = server => {
    for (const name of ['ai', 'voice']) server.middlewares.use(`/api/${name}`, async (req, res) => {
      try {
        const mod = await import(pathToFileURL(`${root}api/${name}.js`).href);
        const handler = mod[req.method];
        if (typeof handler !== 'function') { res.statusCode = 405; res.setHeader('allow', 'GET, POST'); res.end(); return; }
        const chunks = []; let size = 0;
        for await (const c of req) { size += c.length; if (size > 64 * 1024) break; chunks.push(c); }
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && !k.startsWith(':')) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        headers.set('x-real-ip', req.socket.remoteAddress || '127.0.0.1');
        const request = new Request(`http://${req.headers.host}${req.originalUrl || req.url}`, {
          method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
        });
        const response = await handler(request);
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (err) {
        console.error(`[api/${name} local]`, err);
        res.statusCode = 500; res.setHeader('content-type', 'application/json'); res.end('{"error":"local_api_failed"}');
      }
    });
  };
  return { name: 'arw-local-api', configureServer: attach, configurePreviewServer: attach };
}

export default defineConfig(({ mode }) => ({
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 800, // three.js is one ~700 kB chunk, loaded on demand by init3D()
  },
  preview: { headers: siteHeaders },
  plugins: [
    localApi(mode),
    VitePWA({
      registerType: 'autoUpdate', // a new version takes over by itself; src/platform/pwa.js reloads into it only from the main menu
      injectRegister: false,      // registered from src/platform/pwa.js
      manifest: false,            // public/manifest.webmanifest is used as is
      workbox: {
        cacheId: 'tuk-tuk-wars',
        // everything the game needs to run offline; the iOS splash screens are only fetched at install time
        globPatterns: [
          '**/*.{js,css,html,webmanifest,ico,svg}',
          'icons/pwa-*.png', 'icons/maskable-*.png', 'icons/apple-touch-icon-*.png',
          'assets/*-latin-*.woff2', 'assets/*-kannada-700-*.woff2',
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,         // also frees players whose browsers still hold an older copy of the game
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // the drivers' recorded voice clips are not precached (several MB); each is kept once it has played
        runtimeCaching: [{ urlPattern: /\/voices\/.*\.(mp3|json)$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'tuk-voices', expiration: { maxEntries: 400 } } }],
      },
    }),
  ],
}));
