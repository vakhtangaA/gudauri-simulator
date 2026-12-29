// Today: the real weather, asked from Open-Meteo at most every 15 minutes, and shown on the mountain too.
import { t, lang, onLang } from './i18n.js';
import { clamp } from './land.js';
const DAYS = ['კვი', 'ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ'];
const $ = (s) => document.querySelector(s), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const URL_ = 'https://api.open-meteo.com/v1/forecast?latitude=42.473,42.51&longitude=44.492,44.503&elevation=2200,3250&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code,cloud_cover,snowfall&hourly=snowfall&daily=temperature_2m_max,temperature_2m_min,snowfall_sum,weather_code,sunrise,sunset&past_hours=24&forecast_hours=0&forecast_days=4&timezone=Asia%2FTbilisi';
const sky = (c) => (c === 0 ? 'Clear' : c < 3 ? 'Partly cloudy' : c === 3 ? 'Overcast' : c < 50 ? 'Fog' : c < 70 || (c > 79 && c < 83) ? 'Rain' : c < 90 ? 'Snow' : 'Thunder'), deg = (v) => `${v < -0.5 ? '−' : ''}${Math.abs(Math.round(v))}°`, snows = (c) => sky(c) === 'Snow';

export class Today {
  constructor(onWeather) { this.onWeather = onWeather; this.data = null; this.state = 'wait'; onLang(() => this.draw()); $('#wx').onclick = () => this.open(); this.load(); setInterval(() => { if (!document.hidden) this.load(); }, 15 * 60e3); }
  async load() {
    try { const old = JSON.parse(localStorage['gudauri.weather'] || 'null'); if (old && Date.now() - old.at < 14 * 60e3) return this.got(old); } catch { /* ask again */ }
    try { const r = await fetch(URL_, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); const [low, high] = await r.json(); if (!Number.isFinite(low.current.temperature_2m) || !Number.isFinite(high.current.temperature_2m)) throw new Error('no numbers'); const d = { at: Date.now(), low, high }; try { localStorage['gudauri.weather'] = JSON.stringify(d); } catch { /* private window */ } this.got(d); }
    catch { if (!this.data || Date.now() - this.data.at > 3 * 3600e3) { this.data = null; this.state = 'none'; this.onWeather(null); } this.draw(); }
  }
  got(d) { this.data = d; this.state = 'ok'; const c = d.low.current; this.onWeather({ cover: clamp(c.cloud_cover / 100, 0, 1), snow: snows(c.weather_code) ? clamp(0.25 + c.snowfall * 0.4, 0.25, 0.55) : 0 }); this.draw(); }
  draw() {
    const b = $('#wx'), d = this.data; b.replaceChildren(d ? deg(d.low.current.temperature_2m) : t('Today')); $('#todaygo').textContent = d ? `${t('Now in Gudauri')}: ${deg(d.low.current.temperature_2m)}, ${t(sky(d.low.current.weather_code)).toLowerCase()}` : t('Today'); if (d) b.append(el('span', '', '  ' + t(sky(d.low.current.weather_code)))); b.setAttribute('aria-label', `${t('Weather now')}: ${b.textContent}`); const p = $('#todayin'); p.replaceChildren(); if (!d) { p.append(el('p', '', t(this.state === 'wait' ? 'Loading the weather' : 'No weather right now. Try again later.'))); this.links(p); return; }
    const cm = (v) => `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)} ${t('cm')}`, sum = (w) => w.hourly.snowfall.reduce((a, v) => a + (v || 0), 0), two = el('div', 'two'); for (const [n, h, w] of [['Village_', 2200, d.low], ['Summit_', 3250, d.high]]) { const c = w.current, s = el('section'); s.append(el('h3', '', `${t(n)}, ${h} ${t('m')}`), el('b', 'deg', deg(c.temperature_2m)), el('p', '', t(sky(c.weather_code))), el('p', '', `${t('feels like')} ${deg(c.apparent_temperature)}`), el('p', '', `${t('Wind')} ${Math.round(c.wind_speed_10m)} ${t('km/h')}, ${t('gusts')} ${Math.round(c.wind_gusts_10m)}`), el('p', '', `${t('New snow, last 24 hours')}: ${cm(sum(w))}`)); two.append(s); }
    const D = d.low.daily, day = (s) => lang === 'ka' ? `${DAYS[new Date(s + 'T00:00Z').getUTCDay()]}, ${+s.slice(8)}` : new Intl.DateTimeFormat({ en: 'en-GB', ka: 'ka-GE', ru: 'ru-RU' }[lang], { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(s + 'T00:00Z')), ul = el('ul', 'days');
    D.time.slice(1).forEach((s, i) => { const li = el('li'); li.append(el('b', '', day(s)), el('span', '', t(sky(D.weather_code[i + 1]))), el('span', '', `${deg(D.temperature_2m_min[i + 1])} … ${deg(D.temperature_2m_max[i + 1])}`), el('span', '', cm(D.snowfall_sum[i + 1]))); ul.append(li); });
    const row = (a, v) => { const q = el('p', 'row'); q.append(el('span', '', a), el('b', '', v)); return q; }; p.append(two, row(t('Sun'), `${D.sunrise[0].slice(11)} – ${D.sunset[0].slice(11)}`), el('h3', '', t('Next days in the village')), ul); this.links(p);
    const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tbilisi' }).format(d.at), f = el('p', 'fine', t('Updated {0}. Model forecast by', time) + ' '), a = el('a', '', 'Open-Meteo.com (CC BY 4.0)'); a.href = 'https://open-meteo.com/'; a.target = '_blank'; a.rel = 'noopener'; f.append(a, '. ', t('This weather is on the mountain here too.')); p.append(f);
  }
  links(p) { const d = el('div', 'acts'), a = el('a', 'main', t('Lift status and cameras')); a.href = 'https://mta.ski/en/resorts/gudauri-kobi'; a.target = '_blank'; a.rel = 'noopener'; d.append(a); p.append(d, el('p', 'fine', t('We do not know which lifts are open. The official site does.'))); }
  open() { this.draw(); $('#today').showModal(); }
}
