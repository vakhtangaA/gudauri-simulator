// Goals: every piste, every peak, every medal. Kept on this device only.
import { t, name, lang } from './i18n.js';
import { along } from './objects.js';
const $ = (s) => document.querySelector(s), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Goals {
  /** `go` starts things: piste(run), peak(item), share(run, old, button). `race(run)` tells the best race: { old, medal, time }. */
  constructor({ runs, peaks, store, race, go, cheer }) {
    Object.assign(this, { runs, peaks, store, race, go, cheer }); this.done = store.get('goals', { piste: [], peak: [] }); this.wait = 0; this.seen = new Map(runs.map((r) => [r, new Set()]));
    this.spots = runs.flatMap((r) => Array.from({ length: Math.ceil(r.len / 30) }, (_, i) => { const a = along(r, i * 30); return { r, x: a.x, z: a.z, part: Math.min(9, Math.floor((i * 300) / r.len)) }; }));
  }
  has(kind, n) { return this.done[kind].includes(n); }
  add(kind, n, title) { if (this.has(kind, n)) return; this.done[kind].push(n); this.store.set('goals', this.done); const all = kind === 'piste' ? this.runs.length : this.peaks.length, k = this.done[kind].length; this.cheer(title, t(kind === 'piste' ? 'Piste {0} of {1}' : 'Peak {0} of {1}', k, all)); }
  /** A piste counts once you were on eight tenths of it, a peak once you stood near its top. */
  step(dt, p, ground) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.25; if (p.y - ground > 40) return;
    for (const s of this.spots) if (Math.abs(s.x - p.x) < 32 && Math.abs(s.z - p.z) < 32) { const q = this.seen.get(s.r); q.add(s.part); if (q.size > 7) this.add('piste', s.r.name, name(s.r.name)); }
    for (const i of this.peaks) if (Math.hypot(i.x - p.x, i.z - p.z) < 60) this.add('peak', i.id, i.n[lang]);
  }
  draw() {
    const box = $('#goalsin'), R = this.runs.map((r) => ({ r, ...this.race(r) })), n = (kind) => this.done[kind].length; box.replaceChildren(); const sum = el('div', 'sum');
    for (const [k, all, label] of [[n('piste'), this.runs.length, 'Pistes'], [n('peak'), this.peaks.length, 'Peaks'], [R.filter((q) => q.medal).length, this.runs.length, 'Medals']]) { const d = el('div'), b = el('b', '', String(k)), m = el('i'); b.append(el('small', '', `/${all}`)); m.style.width = (100 * k) / all + '%'; const w = el('span', 'meter'); w.append(m); d.append(b, el('span', '', t(label)), w); sum.append(d); } box.append(sum);
    const rows = (title, l) => { box.append(el('h3', '', t(title))); const ul = el('ul', 'rows'); for (const q of l) { const li = el('li'), b = el('button'), w = el('span'), tick = el('i', q.done ? 'tick on' : 'tick'); tick.setAttribute('role', 'img'); tick.setAttribute('aria-label', t(q.done ? 'Done' : 'Not yet')); w.append(el('b', '', q.n), el('small', '', q.sub)); b.append(tick, w); if (q.much) b.append(el('span', 'much ' + (q.medal || ''), q.much)); b.onclick = q.go; li.append(b); if (q.share) li.append(q.share); ul.append(li); } box.append(ul); };
    rows('Pistes', R.map(({ r, old, medal, time }) => { let share = null; if (old) { share = el('button', 'dareme', t('Challenge')); share.onclick = () => this.go.share(r, old, share); } return { n: name(r.name), sub: old ? `${medal ? t(medal) + ', ' : ''}${time}` : t('No race yet'), done: this.has('piste', r.name), go: () => this.go.piste(r), share }; }));
    rows('Peaks', this.peaks.map((i) => ({ n: i.n[lang], sub: `${i.e || Math.round(i.y)} ${t('m')}`, done: this.has('peak', i.id), go: () => this.go.peak(i) }))); box.append(el('p', 'fine', t('Ski most of a piste to tick it off, and stand on a peak or fly low over it. This list stays on this device.')));
  }
  open() { this.draw(); $('#goals').showModal(); $('#goals').scrollTop = 0; }
}
