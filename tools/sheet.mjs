// node tools/sheet.mjs out a b c d : puts screenshots side by side.
import puppeteer from 'puppeteer-core'; import { readFileSync } from 'node:fs';
const [out, ...n] = process.argv.slice(2), b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true }), p = await b.newPage(); await p.setViewport({ width: 1800, height: Math.ceil(n.length / 2) * 508 });
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:2px">' + n.map((f) => `<img style="width:100%" src="data:image/png;base64,${readFileSync(`shots/${f}.png`).toString('base64')}">`).join('')); await p.screenshot({ path: `shots/${out}.png` }); await b.close();
