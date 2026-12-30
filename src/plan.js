// A day on the mountain: lifts and pistes in an order that can really be skied, back in the village at the end.
import { heightAt } from './land.js';
import { along } from './objects.js';

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'], DAYS = { half: 3, day: 5.5 };
const LIKE = [{ novice: 1.6, easy: 1 }, { novice: 0.5, easy: 1, intermediate: 0.9 }, { easy: 0.7, intermediate: 2.2, advanced: 2.4 }], VILLAGE = ['Goodaura', 'Soliko', 'Pirveli', 'Shino', 'Zuma'];

/** `items` are the lifts and pistes of Explore. Gives { steps: [{ i, at }], hours, length, drop } or null; `at` is the hour the step begins. */
export function makePlan(items, level, day) {
  const spot = (x, z) => ({ x, z, y: heightAt(x, z) }), legs = items.filter((i) => (level || !/Kobi/.test(i.n.en)) && (i.cat === 'lift' ? !i.lift.closed : i.run && LIKE[level][i.run.level] && (level || i.run.drop / i.run.len < 0.19))).map((i) => {
    if (i.lift) { const { base: b, end: e, D, gondola } = i.lift; return { i, a: spot(b.x, b.z), b: spot(e.x, e.z), h: (D / (gondola ? 5.5 : 3.5) / 60 + 6) / 60, len: 0, worth: 0 }; } // with a short queue
    const r = i.run, a = along(r, 0), e = along(r, r.len); return { i, a: spot(a.x, a.z), b: spot(e.x, e.z), h: (r.len / [2.5, 5, 7][level] / 60 + [8, 5, 4][level]) / 60, len: r.len, worth: r.len * LIKE[level][r.level] }; // with a stop to breathe
  });
  // from the end of one to the start of the next: close by, and not uphill
  for (const l of legs) l.next = legs.map((m) => ({ m, d: Math.hypot(l.b.x - m.a.x, l.b.z - m.a.z), up: m.a.y - l.b.y })).filter((q) => q.d < 330 && q.up < 10 && q.m !== l);
  const first = legs.find((l) => l.i.lift?.name === (level ? 'Goodaura' : 'Pirveli')), max = DAYS[day]; if (!first) return null;
  const home = level ? [first.a] : legs.filter((l) => l.i.lift && VILLAGE.includes(l.i.lift.name)).map((l) => l.a), back = (p) => home.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 420 && h.y - p.y < 15); // beginners start lower and may end anywhere in the village
  let beam = [{ l: first, up: null, h: first.h, score: 0, n: new Map([[first, 1]]) }], best = null;
  for (let k = 0; k < 40 && beam.length; k++) {
    const more = []; for (const s of beam) for (const { m, d } of s.l.next) { const h = s.h + m.h + d / 1.5 / 3600; if (h > max) continue; const c = s.n.get(m) || 0, n = new Map(s.n); n.set(m, c + 1); const q = { l: m, up: s, h, n, score: s.score + (m.len ? m.worth * [1, 0.3, 0.05][Math.min(2, c)] : -250 - c * 350) - d * 0.5 }; more.push(q); if (m.len && back(m.b) && (!best || q.score + q.h * 150 > best.score + best.h * 150)) best = q; }
    more.sort((a, b) => b.score / (b.h + 0.5) - a.score / (a.h + 0.5)); const seen = new Map(); beam = more.filter((q) => { const c = seen.get(q.l) || 0; seen.set(q.l, c + 1); return c < 40; }); // the best few for every place, so the far side is not forgotten
  }
  if (!best) return null; const steps = []; let length = 0, drop = 0; for (let s = best; s; s = s.up) { steps.unshift({ i: s.l.i, at: 9.5 + (s.up ? s.up.h : 0) }); if (s.l.len) { length += s.l.len; drop += s.l.a.y - s.l.b.y; } } return { steps, hours: best.h, length, drop };
}
