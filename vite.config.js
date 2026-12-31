import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { writeGuide } from './tools/guide.mjs';

// The data files keep their names, so their address carries a mark of what is in them: a new game never meets old heights.
const files = readdirSync('public/data').sort(), mark = createHash('sha1'); for (const f of files) mark.update(readFileSync(`public/data/${f}`)); const DATA = mark.digest('hex').slice(0, 8);

/** Writes sw.js: the list of everything the game needs without internet, and tools/sw.js that looks after it. */
let out = 'dist'; const offline = { name: 'offline', apply: 'build', configResolved(c) { out = c.build.outDir; }, closeBundle() {
  writeGuide(out);
  const own = readdirSync(`${out}/assets`).filter((f) => !/\.woff2?$/.test(f) || /-(latin|cyrillic|georgian)-/.test(f)).map((f) => `./assets/${f}`), list = ['./', ...own, ...files.map((f) => `./data/${f}?${DATA}`), './icon-192.png', './app.webmanifest'], all = createHash('sha1').update(readFileSync(`${out}/index.html`)).update(list.join()).digest('hex').slice(0, 10);
  writeFileSync(`${out}/sw.js`, `const VERSION = '${all}', FILES = ${JSON.stringify(list)};\n${readFileSync('tools/sw.js', 'utf8')}`);
} };
export default { base: './', build: { target: 'esnext', chunkSizeWarningLimit: 1500 }, define: { __DATA__: JSON.stringify(DATA) }, plugins: [offline] };
