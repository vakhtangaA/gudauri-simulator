// Writes tools/guide.json and public/pic/*.jpg from the running game (npm run dev): everything the readable pages need.
// Run it again after changing the map, the stories or the translations:  node tools/export-guide.mjs http://localhost:5173
import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1200, height: 630 } }), p = await b.newPage(); p.on('pageerror', (e) => console.log('page:', e.message));
await p.setRequestInterception(true); p.on('request', (r) => (/open-meteo/.test(r.url()) ? r.abort() : r.continue())); // the same light in every picture
await p.goto((process.argv[2] || 'http://localhost:5173') + '/?lang=en'); await p.waitForFunction('window.G&&!document.querySelector("#ski").disabled');
const data = await p.evaluate(async () => {
  const { setLang, t } = await import('/src/i18n.js'), L = ['en', 'ka', 'ru'], all = G.explorer.items, own = all.filter((i) => !i.osm), far = (a, x, z) => Math.hypot(a[0] - x, a[1] - z), base = (i) => [i.lift.base.x, i.lift.base.z], top = (i) => [i.lift.end.x, i.lift.end.z], start = (i) => i.run.p[0], end = (i) => i.run.p.at(-1), lifts = own.filter((i) => i.cat === 'lift'), runs = own.filter((i) => i.cat === 'piste'), near = (l, f, at, d = 330) => l.filter((q) => far(f(q), ...at) < d).map((q) => q.path);
  const say = (s) => Object.fromEntries(L.map((l) => { setLang(l); return [l, t(s)]; }));
  const items = own.map((i) => ({ path: i.path, cat: i.cat, n: i.n, kind: say(i.kind), color: i.color, height: i.e || Math.round(i.y), facts: i.facts?.map(([a, v, u]) => [say(a), v, u === '%' ? '%' : say(u)]), closed: !!i.lift?.closed, ll: [42.491 - i.z / 111080, 44.487 + i.x / 82090].map((v) => +v.toFixed(5)), text: i.story?.t, src: i.story?.src,
    ...(i.cat === 'lift' ? { down: near(runs, start, top(i)), on: near(lifts, base, top(i)).filter((q) => q !== i.path) } : i.cat === 'piste' ? { up: near(lifts, top, start(i)), next: near(lifts, base, end(i)) } : {}), about: own.filter((q) => q !== i && q.story && ((i.lift && q.lift === i.lift) || (i.cat === 'peak' && Math.hypot(q.x - i.x, q.z - i.z) < 300))).map((q) => q.path) }));
  const places = all.filter((i) => i.osm).map((i) => ({ path: i.path, cat: i.cat, n: i.n, kind: say(i.kind) })); setLang('en'); return { items, places };
});
mkdirSync('public/pic', { recursive: true }); await p.addStyleTag({ content: 'body>*:not(#view){display:none!important}' }); await p.evaluate(() => { G.explore(); G.hold = true; });
for (const i of data.items) {
  await p.evaluate((path) => { const e = G.explorer; e.chosen = true; e.slot = 1; e.pinned = false; e.goal = 10; e.select(e.items.find((q) => q.path === path)); document.querySelector('#card').hidden = true; e.fly.t = 1; for (let k = 0; k < 40; k++) G.step(0.05); G.render(); }, i.path); await p.screenshot({ path: `public/pic/${i.path.replace('/', '-')}.jpg`, type: 'jpeg', quality: 72 });
}
writeFileSync('tools/guide.json', JSON.stringify(data, null, 1)); console.log(data.items.length, 'pages,', data.places.length, 'places'); await b.close();
