const VERSION = APP_VERSION;

// Incrementa VERSION a ogni rilascio: forza il ricaricamento della cache
// e la rimozione di quella vecchia sui dispositivi già installati.
const APP_CACHE = `meteo-clusone-app-v${VERSION}`;
const CDN_CACHE = `meteo-clusone-cdn-v${VERSION}`;

const APP_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app-config.js',
  './js/locations.js',
  './js/app.js',
  './js/sw.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/apple-touch-icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Librerie esterne con versione fissata (devono coincidere con index.html)
const CDN_ASSETS = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://unpkg.com/lucide@1.94.0/dist/umd/lucide.min.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'unpkg.com'];

const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const appCache = await caches.open(APP_CACHE);
    await appCache.addAll(APP_ASSETS.map(u => new Request(u, { cache: 'reload' })));

    // Le CDN non devono bloccare l'installazione se momentaneamente irraggiungibili
    const cdnCache = await caches.open(CDN_CACHE);
    await Promise.allSettled(CDN_ASSETS.map(async url => {
      // Prima in CORS (serve a Leaflet, caricato con crossorigin), poi opaca come ripiego
      let res = await fetch(url, { mode: 'cors' }).catch(() => null);
      if (!res || !res.ok) res = await fetch(url, { mode: 'no-cors' });
      if (res.ok || res.type === 'opaque') await cdnCache.put(url, res);
    }));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keep = [APP_CACHE, CDN_CACHE];
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // File dell'app: prima la rete (così gli aggiornamenti arrivano subito), poi la cache
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
    return;
  }

  // Librerie CDN con versione fissata: immutabili, quindi prima la cache
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // Tutto il resto (Open-Meteo, ARPA, RainViewer, tile OSM) va direttamente in rete
});

async function networkFirst(req) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await withTimeout(fetch(req, { cache: 'no-cache' }), NETWORK_TIMEOUT_MS);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' && await cache.match('./index.html'));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN_CACHE);
  const cached = await cache.match(req, { ignoreVary: true });
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}
