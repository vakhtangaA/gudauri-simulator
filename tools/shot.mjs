// node tools/shot.mjs <script.mjs> : opens the game in Chrome and hands the page to the script.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const phone = process.env.PHONE, b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: [`--use-angle=${process.env.ANGLE || 'vulkan'}`, '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio'], defaultViewport: phone ? { width: phone === 'tall' ? 390 : 844, height: phone === 'tall' ? 800 : 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { width: 1440, height: 810 } });
const p = await b.newPage(); p.on('console', (m) => { if (!/vite|GPU stall/.test(m.text())) console.log('[page]', m.type(), m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('[error]', String(e.stack || e).slice(0, 900)));
let dead; const died = new Promise((_, no) => { dead = no; }); died.catch(() => {}); p.on('pageerror', () => dead(new Error('page error')));
const kill = setTimeout(() => { console.log('timed out'); b.close(); process.exit(1); }, 58000);
try { const t = Date.now(); await p.goto(process.env.URL || 'http://127.0.0.1:5199/'); await Promise.race([died, p.waitForFunction('window.G && document.querySelector("#ski") && !document.querySelector("#ski").disabled', { timeout: 30000 })]); console.log('loaded in', Date.now() - t, 'ms');
  await (await import(pathToFileURL(process.argv[2]).href)).default(p, (n) => p.screenshot({ path: `shots/${n}.png` })); } catch (e) { console.log('FAILED', String(e).slice(0, 600)); } clearTimeout(kill); await b.close();
