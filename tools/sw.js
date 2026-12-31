// Keeps the game for use without internet. VERSION and FILES are written in front by vite.config.js.
const HERE = 'gudauri-' + VERSION;
addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(HERE); await Promise.all(FILES.map(async (f) => { const old = f !== './' && (await caches.match(f)), r = old || (await fetch(f, { cache: 'no-cache' })); if (!r.ok) throw new Error(`${r.status} ${f}`); await c.put(f, r); })); await skipWaiting(); // what has not changed is not fetched again
})()));
addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('gudauri-') && k !== HERE) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', (e) => {
  const { request: q } = e, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin) return;
  // the readable pages are not kept: without internet their link opens the same place in the game
  const root = new URL('./', location).pathname, deep = q.mode === 'navigate' && u.pathname !== root && u.pathname.slice(root.length).match(/^(en|ka|ru)(?:\/(.*?))?\/?$/); if (q.mode === 'navigate' && u.pathname !== root) { if (deep) e.respondWith(fetch(q).catch(() => Response.redirect(`${root}?lang=${deep[1]}${/^(story|lift|piste|peak)\//.test(deep[2]) ? '#/' + deep[2] : ''}`))); return; }
  if (q.mode === 'navigate') return e.respondWith((async () => { // the newest page if the internet answers soon, the kept one if not
    const kept = await caches.match('./'), net = fetch(q); if (!kept) return net; net.catch(() => {}); const r = await Promise.race([net.catch(() => null), new Promise((f) => setTimeout(f, 4000))]); return r && r.ok ? r : kept;
  })());
  e.respondWith((async () => (await caches.match(q)) || fetch(q))());
});
