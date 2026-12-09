// Fitly offline-tugi. Uuendamiseks muuda VERSION.
const VERSION = 'fitly-v1';
const CDN_HOSTS = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

const PRECACHE_LOCAL = ['./', 'index.html'];
const PRECACHE_CDN = [
    { url: 'https://cdn.tailwindcss.com', mode: 'no-cors' },
    { url: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap', mode: 'no-cors' }
];

self.addEventListener('install', e => {
    e.waitUntil((async () => {
        const cache = await caches.open(VERSION);
        for (const u of PRECACHE_LOCAL) {
            try { const res = await fetch(u, { cache: 'reload' }); if (res.ok) await cache.put(u, res); } catch (err) { /* proovime hiljem */ }
        }
        for (const c of PRECACHE_CDN) {
            try { const res = await fetch(c.url, { mode: c.mode }); if (res.ok || res.type === 'opaque') await cache.put(c.url, res); } catch (err) { /* pole kriitiline */ }
        }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', e => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

async function networkFirst(req, timeoutMs) {
    const cache = await caches.open(VERSION);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(req, { signal: ctrl.signal, cache: 'no-cache' });
        clearTimeout(timer);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
    } catch (err) {
        clearTimeout(timer);
        const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        throw err;
    }
}

async function staleWhileRevalidate(req) {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    const refresh = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
    }).catch(() => null);
    if (hit) return hit;
    const res = await refresh;
    if (res) return res;
    return Response.error();
}

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    // Lehe enda fail: kõigepealt võrk (et uuendused jõuaksid kohale), 4 s pärast vahemälu
    if (url.origin === self.location.origin) {
        e.respondWith(networkFirst(req, 4000));
        return;
    }
    // Tailwind, fondid ja skanneri teegid: vahemälust, uuendus taustal
    if (CDN_HOSTS.includes(url.hostname)) {
        e.respondWith(staleWhileRevalidate(req));
    }
    // Muu (Open Food Facts, harjutuste pildid) läheb otse võrku
});
