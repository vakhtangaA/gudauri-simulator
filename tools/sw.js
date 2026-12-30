// Keeps the game for use without internet. VERSION and FILES are written in front by vite.config.js.
const HERE = 'gudauri-' + VERSION;
addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(HERE); await Promise.all(FILES.map(async (f) => { const old = f !== './' && (await caches.match(f)), r = old || (await fetch(f, { cache: 'no-cache' })); if (!r.ok) throw new Error(`${r.status} ${f}`); await c.put(f, r); })); await skipWaiting(); // what has not changed is not fetched again
})()));
addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('gudauri-') && k !== HERE) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', (e) => {
  const { request: q } = e, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin) return;
  if (q.mode === 'navigate') return e.respondWith((async () => { // the newest page if the internet answers soon, the kept one if not
    const kept = await caches.match('./'), net = fetch(q); if (!kept) return net; net.catch(() => {}); const r = await Promise.race([net.catch(() => null), new Promise((f) => setTimeout(f, 4000))]); return r && r.ok ? r : kept;
  })());
  e.respondWith((async () => (await caches.match(q)) || fetch(q))());
});
