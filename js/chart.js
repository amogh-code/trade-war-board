// The chart: islands, customs walls, dots of money, crates of work.
import { Water, distances } from './water.js';
import { Routes, along } from './routes.js';
import { NAMES } from './wars.js';

const INK = '#2b2721', LAND = '#f1dfae', WALL = '#a8126c', SHIP = '#24506e', GAIN = '#17734f', HOLE = 'rgba(43,39,33,.5)';
const FINE = 2, GRID = 6;                                   // chart units per cell: coast mask, sea lanes
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
const settleIn = u => u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(9 * u);      // lags, overshoots, settles
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Real income change to colour: poorer goes magenta, richer goes green, untouched stays land. */
export function tint(x) {
  const u = clamp(Math.abs(x) / .006, 0, 1) ** .6, to = x < 0 ? [168, 18, 108] : [23, 115, 79], from = [241, 223, 174];
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * u * .88)).join()})`;
}

export class Chart {
  constructor(sea, ink, data) {
    Object.assign(this, { ink, data, ctx: ink.getContext('2d'), water: new Water(sea), codes: Object.keys(data.wide.islands), things: [], walls: new Map(), tags: new Map(), tone: null, lit: new Set(), clock: 0, last: 0, rate: 1 });
    this.index = new Map(this.codes.map((c, i) => [c, i])); this.tick = this.tick.bind(this);
  }

  /** Fits the chart into a rectangle of the screen, choosing the wide or the tall version. */
  fit(box) {
    const w = this.ink.clientWidth, h = this.ink.clientHeight, kind = box.w / box.h > 1.15 ? 'wide' : 'tall', c = this.data[kind], ratio = Math.min(2, devicePixelRatio || 1);
    const zoom = Math.min(box.w / c.w, box.h / c.h); this.view = { zoom, x: box.x + (box.w - c.w * zoom) / 2, y: box.y + (box.h - c.h * zoom) / 2 }; this.ratio = ratio;
    if (this.kind !== kind) { this.kind = kind; this.map = c; this.shape(); }
    this.ink.width = Math.round(w * ratio); this.ink.height = Math.round(h * ratio); this.drawLand(); this.wake();
  }

  shape() {
    const { w, h, islands } = this.map, path = lists => { const p = new Path2D(); for (const l of lists) { p.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); p.closePath(); } return p; };
    this.isl = this.codes.map(c => ({ ...islands[c], code: c, path: path(islands[c].land), ticks: this.fence(islands[c].wall) })); this.at = this.isl.map(i => i.at);
    const W = this.fw = Math.ceil(w / FINE), H = this.fh = Math.ceil(h / FINE), m = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = m.getContext('2d', { willReadFrequently: true });
    g.scale(1 / FINE, 1 / FINE); this.isl.forEach((i, k) => { g.fillStyle = `rgb(${(k + 1) * 3},0,0)`; g.fill(i.path); });
    const px = g.getImageData(0, 0, W, H).data, own = this.own = new Int16Array(W * H).fill(-1); for (let i = 0; i < own.length; i++) if (px[i * 4 + 3] > 127) own[i] = Math.round(px[i * 4] / 3) - 1;
    // Where the coast is straight above each island's name: the tariff rate is pinned there.
    this.isl.forEach((i, k) => { const X = i.at[0] / FINE | 0; let Y = i.at[1] / FINE | 0; while (Y > 0 && own[(Y - 1) * W + X] === k) Y--; i.roof = Y * FINE; });
    const deep = distances(own, W, H); this.water.floor(Uint8Array.from(deep, d => Math.min(255, d * FINE / 64 * 255)), W, H, [w, h]);
    const s = GRID / FINE, gw = Math.ceil(w / GRID), gh = Math.ceil(h / GRID), gd = new Float32Array(gw * gh), gl = new Int16Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const f = Math.min(H - 1, y * s + 1) * W + Math.min(W - 1, x * s + 1); gd[y * gw + x] = deep[f] / s; gl[y * gw + x] = own[f]; }
    this.routes = new Routes(gd, gl, gw, gh, GRID);
    // Things already on the board move to the same place on the new chart.
    const need = new Map(), count = i => need.set(i, (need.get(i) || 0) + 1); for (const t of this.things) { count(t.legs.at(-1).to); if (t.kind === 'crate') count(t.legs[0].from); }
    const seat = new Map([...need].map(([i, n]) => [i, this.berths(i, n)])), sit = i => seat.get(i).pop() || this.at[i];
    for (const t of this.things) { const to = t.legs.at(-1).to, from = t.legs[0].from; t.at = sit(to); if (t.kind === 'crate') { t.start = sit(from); t.size = Math.min(seat.get(from).size, 2.9); t.last = Math.min(seat.get(to).size, 2.9); } else t.size = seat.get(to).size; }
    if (this.follow) this.follow.trail = [];
  }

  /** The chart sign for a restricted area: a dashed line with a tooth on each dash. */
  fence(lists) {
    const teeth = [];
    for (const l of lists) {
      let left = 0; const n = l.length; let area = 0; for (let i = 0; i < n; i += 2) area += l[i] * l[(i + 3) % n] - l[(i + 2) % n] * l[i + 1]; const side = area > 0 ? 1 : -1;
      for (let i = 0; i < n; i += 2) { const x = l[i], y = l[i + 1], dx = l[(i + 2) % n] - x, dy = l[(i + 3) % n] - y, far = Math.hypot(dx, dy) || 1; for (; left < far; left += 9) teeth.push([x + dx * left / far, y + dy * left / far, dx / far, dy / far, side]); left -= far; }
    }
    return teeth;
  }

  lane(a, b) { return this.routes.between(a, b, this.at); }

  /** Works out lanes a few at a time, so that a war of everyone against everyone does not freeze the page. */
  async survey(pairs) { let t = performance.now(); for (const [a, b] of pairs) { this.lane(a, b); if (performance.now() - t > 14) { await new Promise(f => setTimeout(f)); t = performance.now(); } } }

  /** Evenly spaced resting places inside an island. */
  berths(i, count) {
    const isl = this.isl[i], [x0, y0, x1, y1] = isl.box, area = Math.PI * isl.r ** 2; let gap = clamp(Math.sqrt(area * .95 / Math.max(1, count)), 2.6, 12), out = [];
    const land = (x, y) => this.own[clamp(y / FINE | 0, 0, this.fh - 1) * this.fw + clamp(x / FINE | 0, 0, this.fw - 1)] === i, e = Math.min(3, gap * .4);
    for (let tries = 0; tries < 12; tries++, gap *= .9) {
      out = []; let row = 0; for (let y = y0 + gap * .3; y < y1; y += gap * .866, row++) for (let x = x0 + (row % 2 ? gap / 2 : 0); x < x1; x += gap) if (land(x - e, y) && land(x + e, y) && land(x, y - e) && land(x, y + e)) out.push([x, y]);
      if (out.length >= count) break;
    }
    if (!out.length) out.push(isl.at); for (let k = out.length - 1; k > 0; k--) { const r = Math.random() * (k + 1) | 0; [out[k], out[r]] = [out[r], out[k]]; }
    out.size = clamp(gap * .37, 1.1, 3.4); return out;
  }

  /** Which island is at a point of the screen, allowing for fingers. */
  find(x, y) {
    const { zoom } = this.view, X = (x - this.view.x) / zoom, Y = (y - this.view.y) / zoom, reach = 14 / zoom; let best = -1, near = 1e9;
    const cx = X / FINE | 0, cy = Y / FINE | 0; if (cx >= 0 && cy >= 0 && cx < this.fw && cy < this.fh && this.own[cy * this.fw + cx] >= 0) return this.own[cy * this.fw + cx];
    this.isl.forEach((i, k) => { const d = Math.hypot(Math.max(i.box[0] - X, 0, X - i.box[2]), Math.max(i.box[1] - Y, 0, Y - i.box[3])) + Math.hypot(i.at[0] - X, i.at[1] - Y) * .05; if (d < near && d < reach + 3) { near = d; best = k; } });
    return best;
  }
  toScreen(i) { const p = this.at[i]; return [this.view.x + p[0] * this.view.zoom, this.view.y + p[1] * this.view.zoom]; }

  // ---------- what can happen on the board ----------

  clear() { this.things = []; this.walls.clear(); this.tags.clear(); this.tone = null; this.water.rings = []; this.done = null; this.follow = null; this.wake(); }
  raise(i, label) { if (!this.walls.has(i)) this.walls.set(i, { born: this.clock, label }); else this.walls.get(i).label = label; this.wake(); }

  /** Act one. Each walk becomes a dot: cargo until it meets the wall, money after it. */
  async pay(walks, onLand, onDone, still = () => true) {
    await this.survey(walks.flatMap(w => w.slice(1).map((s, k) => [w[k][0], s[0]]).filter(p => p[0] !== p[1]))); if (!still()) return;
    this.things = []; this.tags.clear(); this.tone = null; this.water.tone = [.68, .07, .43]; const ends = new Map(), t0 = this.clock + .5; let end = 0; const made = [];
    for (const w of walks) { const e = w.at(-1)[0]; ends.set(e, (ends.get(e) || 0) + 1); } const seat = new Map([...ends].map(([k, n]) => [k, this.berths(k, n)]));
    walks.forEach((w, k) => {
      const legs = []; let t = t0 + (k % 97) / 97 * 2.6 + Math.random() * .3, here = w[0][0], wait = 0;
      const go = to => { const far = this.lane(here, to).far, d = .7 + far / 750; legs.push({ from: here, to, t0: t, t1: t += d }); here = to; };
      go(w[1][0]); for (const [n] of w.slice(2)) { if (n === here) { if (wait++ < 5) t += .16; continue; } t += .25; go(n); wait = 0; }
      const s = seat.get(here), at = s.pop() || this.at[here]; legs.push({ from: here, to: here, t0: t, t1: t += .35 }); end = Math.max(end, t);
      made.push({ kind: 'dot', legs, at, seat: here, size: s.size, side: (Math.random() - .5) * 7, turns: legs[0].t1, end: t, land: () => onLand?.(here) });
    });
    this.play(made, end, onDone);
  }

  /** Act two. Work leaves the losers' islands and is taken up elsewhere. */
  async move(pairs, onDone, still = () => true) {
    await this.survey(pairs.map(p => [p.from, p.to])); if (!still()) return;
    this.things = []; this.tags.clear(); this.tone = null; this.water.tone = [.09, .36, .42]; const t0 = this.clock + .7, made = []; let end = 0; const need = new Map(); for (const p of pairs) for (const i of [p.from, p.to]) need.set(i, (need.get(i) || 0) + 1);
    const seat = new Map([...need].map(([k, n]) => [k, this.berths(k, n)]));
    for (const p of pairs) {
      const a = seat.get(p.from), b = seat.get(p.to), start = a.pop() || this.at[p.from], stop = b.pop() || this.at[p.to], t = t0 + (p.late ? 1.4 : 0) + Math.random() * 2.2, d = .8 + this.lane(p.from, p.to).far / 700; end = Math.max(end, t + d);
      made.push({ kind: 'crate', start, at: stop, legs: [{ from: p.from, to: p.to, t0: t, t1: t + d }], size: Math.min(a.size, 2.9), last: Math.min(b.size, 2.9), side: (Math.random() - .5) * 8, end: t + d });
    }
    this.play(made, end, onDone);
  }

  play(made, end, onDone) { this.things = made; this.finish = end; this.done = onDone; if (calm.matches) this.clock = end; this.wake(); }
  skip() { if (this.done || this.follow) { this.clock = Math.max(this.clock, this.finish || 0); this.wake(); } }

  /** Act three. The islands change colour. */
  tide(values) { this.things = []; this.water.rings = []; this.tags.clear(); this.tone = { values, born: this.clock }; this.wake(); }
  tag(i, text, colour) { this.tags.set(i, { text, colour, born: this.clock }); this.wake(); }

  /** One dollar, slowly. Calls onStop at each stop on its way. */
  trace(walk, onStop, onDone) {
    const legs = []; let t = this.clock + .3, here = walk[0][0]; const stops = [{ at: t, step: 0 }];
    walk.slice(1).forEach(([n], k) => { const d = n === here ? .75 : 1 + this.lane(here, n).far / 420; legs.push({ from: here, to: n, t0: t, t1: t += d }); stops.push({ at: t, step: k + 1 }); t += .55; here = n; });
    this.things = []; this.tags.clear(); this.follow = { legs, stops, onStop, trail: [] }; this.finish = t; this.done = onDone; if (calm.matches) this.clock = t; this.wake();
  }

  // ---------- drawing ----------

  wake() { if (!this.awake) { this.awake = true; this.last = 0; requestAnimationFrame(this.tick); } }
  tick(now) {
    const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016; this.last = now; this.clock += dt * this.rate; this.draw();
    const busy = this.done || this.follow || this.water.busy(this.clock) || this.drag || [...this.walls.values(), ...this.tags.values(), this.tone].some(x => x && this.clock - x.born < 1.6) || this.water.rings.length && !this.settled;
    if (this.done && this.clock >= this.finish) { const f = this.done; this.done = null; this.follow = null; f(); }
    if (busy) requestAnimationFrame(this.tick); else this.awake = false;
  }

  drawLand() {
    this.baked = {}; const c = this.land = Object.assign(document.createElement('canvas'), { width: this.ink.width, height: this.ink.height }), g = c.getContext('2d'), { zoom, x, y } = this.view, r = this.ratio, W = c.width / r, H = c.height / r;
    g.scale(r, r); g.save(); g.translate(x, y); g.scale(zoom, zoom); this.rose(g); g.lineJoin = 'round';
    for (const i of this.isl) { g.fillStyle = LAND; g.fill(i.path); g.save(); g.clip(i.path); g.strokeStyle = 'rgba(176,137,62,.34)'; g.lineWidth = 7; g.stroke(i.path); g.restore(); g.strokeStyle = INK; g.lineWidth = clamp(.95 / zoom, .7, 1.5); if (i.code === 'ROW') g.setLineDash([7, 5]); g.stroke(i.path); g.setLineDash([]); }
    g.restore();
    // The graduated border every chart has.
    const s = 38; g.lineWidth = 1; for (let k = 0; k * s < Math.max(W, H); k++) { g.fillStyle = k % 2 ? '#f8f4e6' : INK; g.fillRect(k * s, 0, s, 4); g.fillRect(k * s, H - 4, s, 4); g.fillRect(0, k * s, 4, s); g.fillRect(W - 4, k * s, 4, s); }
    g.strokeStyle = INK; g.strokeRect(4.5, 4.5, W - 9, H - 9);
  }

  rose(g) {
    const [x, y, r] = this.kind === 'wide' ? [955, 748, 62] : [560, 1160, 58]; g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = 'rgba(168,18,108,.42)'; g.lineWidth = .9;
    for (const q of [r, r * .68]) { g.beginPath(); g.arc(0, 0, q, 0, 7); g.stroke(); }
    for (let k = 0; k < 72; k++) { const a = k * Math.PI / 36, q = r * (k % 6 ? k % 2 ? .95 : .92 : .86); g.beginPath(); g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
    for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); const q = r * (k % 2 ? .8 : .5); g.beginPath(); g.moveTo(0, -q); g.lineTo(r * .07, -r * .07); g.lineTo(0, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, -q); g.lineTo(-r * .07, -r * .07); g.lineTo(0, 0); g.closePath(); g.stroke(); }
    g.restore();
  }

  /** Keeps a finished layer as a picture, so that a still island costs nothing to draw again. */
  bake(name, key, paint) {
    const { ink } = this, had = this.baked[name]; if (had?.key === key) return had.c;
    const c = had?.c || Object.assign(document.createElement('canvas'), { width: ink.width, height: ink.height }), g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); paint(g); this.baked[name] = { key, c }; return c;
  }

  ground(g, t) {
    const { view: { zoom, x, y }, ratio: r } = this; g.drawImage(this.land, 0, 0); g.setTransform(r * zoom, 0, 0, r * zoom, r * x, r * y);
    if (this.tone) { const u = settleIn(clamp((t - this.tone.born) / 1.3, 0, 1)); g.globalAlpha = clamp(u, 0, 1); this.isl.forEach((i, k) => { const v = this.tone.values[k]; if (Math.abs(v) < 5e-5) return; g.fillStyle = tint(v); g.fill(i.path); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(i.path); }); g.globalAlpha = 1; }
    for (const k of this.lit) { g.fillStyle = 'rgba(168,18,108,.2)'; g.fill(this.isl[k].path); g.strokeStyle = WALL; g.lineWidth = 2.2 / zoom; g.stroke(this.isl[k].path); }
    for (const [k, w] of this.walls) this.drawWall(g, this.isl[k], settleIn(clamp((t - w.born) / 1.1, 0, 1)), zoom);
  }

  draw() {
    const { ctx: g, view: { zoom, x, y }, ratio: r, clock: t } = this; this.water.draw(this.view, t, Math.min(r, 1.5)); this.settled = !this.water.busy(t);
    const old = (list, age) => list.every(o => t - o.born > age), walls = [...this.walls.values()], names = q => { q.setTransform(r, 0, 0, r, 0, 0); this.drawNames(q, t, zoom, x, y); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.ink.width, this.ink.height);
    if (old(walls, 1.1) && (!this.tone || t - this.tone.born > 1.3)) g.drawImage(this.bake('ground', `${[...this.walls.keys()]}|${[...this.lit]}|${this.tone?.born}`, q => this.ground(q, t)), 0, 0); else this.ground(g, t);
    g.setTransform(r * zoom, 0, 0, r * zoom, r * x, r * y); this.drawThings(g, t, zoom); if (this.drag) this.drawDrag(g, zoom); if (this.follow) this.drawTrace(g, t, zoom);
    if (old(walls, 1.1) && old([...this.tags.values()], .9)) { const c = this.bake('names', `${[...this.tags].map(([k, o]) => k + o.text + o.colour)}|${[...this.walls].map(([k, w]) => k + (w.label || ''))}|${[...this.lit]}|${this.things.length > 0}|${!!this.tone}`, names); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); } else names(g);
  }

  drawWall(g, isl, u, zoom) {
    const k = Math.max(1, .8 / zoom); g.strokeStyle = WALL; g.lineWidth = 1.5 * k; g.beginPath();
    for (const [x, y, dx, dy, side] of isl.ticks) { const q = 3.1 * u, up = 5 * u * k * side; g.moveTo(x - dx * q, y - dy * q); g.lineTo(x + dx * q, y + dy * q); g.moveTo(x, y); g.lineTo(x + dy * up, y - dx * up); } g.stroke();
  }

  place(th, t) {
    const legs = th.legs; let k = 0; while (k < legs.length - 1 && t >= legs[k + 1].t0) k++; const l = legs[k], u = clamp((t - l.t0) / (l.t1 - l.t0), 0, 1);
    if (l.from === l.to) { const a = this.at[l.from], v = settleIn(u); return [a[0] + (th.at[0] - a[0]) * v, a[1] + (th.at[1] - a[1]) * v, k, u]; }
    const lane = this.lane(l.from, l.to), p = along(lane, ease(u)), q = along(lane, clamp(ease(u) + .02, 0, 1)), dx = q[0] - p[0], dy = q[1] - p[1], f = Math.hypot(dx, dy) || 1, off = th.side * Math.sin(Math.PI * clamp(u, 0, 1)) * 1.4;
    return [p[0] - dy / f * off, p[1] + dx / f * off, k, u];
  }

  drawThings(g, t, zoom) {
    const big = clamp(1 / zoom, 1, 1.9);
    for (const th of this.things) {
      const first = th.legs[0];
      if (th.kind === 'dot') {
        if (t < first.t0) continue; const seen = th.seen || 0; let k = th.legs.length - 1;
        if (t >= th.end) { if (!th.home) { th.home = true; th.land(); } g.fillStyle = WALL; g.beginPath(); g.arc(th.at[0], th.at[1], th.size, 0, 7); g.fill(); }
        else { const [x, y, leg] = this.place(th, t); k = leg; const money = t >= th.turns; g.fillStyle = money ? WALL : SHIP; if (money) { g.beginPath(); g.arc(x, y, Math.min(th.size, 2.9) * big, 0, 7); g.fill(); } else { const s = 2.1 * big; g.fillRect(x - s, y - s, s * 2, s * 2); } }
        if (k > seen) { th.seen = k; const l = th.legs[k - 1]; if (l.from !== l.to) this.splash(l.to, k === 1 ? .9 : 1.4); }
      } else {
        const s = th.size, q = t >= first.t1;
        if (t >= first.t0) { g.strokeStyle = HOLE; g.lineWidth = .8; g.strokeRect(th.start[0] - s, th.start[1] - s, s * 2, s * 2); } else { const u = clamp((t - (first.t0 - 3)) * 3, 0, 1); g.globalAlpha = u; g.fillStyle = INK; g.fillRect(th.start[0] - s, th.start[1] - s, s * 2, s * 2); g.globalAlpha = 1; continue; }
        if (q) { const e = th.last; g.fillStyle = GAIN; g.fillRect(th.at[0] - e, th.at[1] - e, e * 2, e * 2); if (!th.home) { th.home = true; this.splash(first.to, 1.1); } }
        else { const [x, y, , u] = this.place(th, t), a = th.start, v = clamp(u * 5, 0, 1), z = Math.max(s, 2) * big, X = a[0] + (x - a[0]) * v, Y = a[1] + (y - a[1]) * v; g.fillStyle = INK; g.fillRect(X - z, Y - z, z * 2, z * 2); }
      }
    }
  }

  splash(i, size) { const last = this.isl[i].wet || -9; if (this.clock - last < .9 || this.clock - (this.wet || -9) < .16) return; this.wet = this.clock; this.isl[i].wet = this.clock; this.water.drop(...this.at[i], size, this.clock); }

  drawDrag(g, zoom) {
    const { from, x, y } = this.drag, a = this.at[from], b = [(x - this.view.x) / zoom, (y - this.view.y) / zoom], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * .16];
    g.strokeStyle = WALL; g.lineWidth = 3 / zoom; g.setLineDash([10 / zoom, 7 / zoom]); g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...b); g.stroke(); g.setLineDash([]); g.fillStyle = WALL; for (const q of [a, b]) { g.beginPath(); g.arc(...q, 6 / zoom, 0, 7); g.fill(); }
  }

  drawTrace(g, t, zoom) {
    const f = this.follow, th = { legs: f.legs, at: this.at[f.legs.at(-1).to], side: 0 }, l = f.legs.findLast(l => t >= l.t0) || f.legs[0], p = l.from === l.to ? this.hop(l, t) : this.place(th, t);
    while (f.stops.length && t >= f.stops[0].at) { const s = f.stops.shift(); f.onStop(s.step); if (s.step) this.water.drop(p[0], p[1], .8, t); }
    f.trail.push([p[0], p[1]]); g.strokeStyle = 'rgba(168,18,108,.55)'; g.lineWidth = 2.4 / zoom; g.beginPath(); f.trail.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
    const s = 11 / zoom; g.fillStyle = WALL; g.beginPath(); g.arc(p[0], p[1], s, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${s * 1.35}px Archivo`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', p[0], p[1] + s * .06);
  }
  hop(l, t) { const u = clamp((t - l.t0) / (l.t1 - l.t0), 0, 1), i = this.isl[l.from], a = i.at, r = i.r * .34; return [a[0] + Math.sin(u * Math.PI * 2) * r, a[1] - Math.sin(u * Math.PI) * r]; }

  drawNames(g, t, zoom, x, y) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const taken = [], free = b => taken.every(o => b[0] > o[2] || b[2] < o[0] || b[1] > o[3] || b[3] < o[1]) && taken.push(b), tagged = [...this.tags.keys()];
    [...tagged, ...this.isl.keys()].forEach((k, n) => {
      if (n >= tagged.length && this.tags.has(k)) return; const i = this.isl[k];
      const tag = this.tags.get(k), wall = this.walls.get(k), lit = this.lit.has(k), room = i.r * zoom, X = x + i.at[0] * zoom, Y = y + i.at[1] * zoom, name = i.code === 'ROW' && room < 70 ? 'THE REST' : NAMES[i.code].toUpperCase(); let size = clamp(room * .33, 8.5, 17);
      g.font = `600 ${size}px Archivo`; g.fontStretch = 'condensed'; g.letterSpacing = `${size * .06}px`; const wide = g.measureText(name).width, fits = wide < room * 2.3, shown = fits || tag || lit || wall; if (!shown) return;
      if (!fits && !free([X - 34, y + i.box[3] * zoom, X + 34, y + i.box[3] * zoom + 30])) return; if (fits && tag) free([X - 40, Y - 16, X + 40, Y + 22]);
      const crowd = this.things.length > 0 || this.tone, below = !fits, top = below ? y + i.box[3] * zoom + 9 : Y; g.fillStyle = INK; g.strokeStyle = below ? 'rgba(245,244,236,.92)' : 'rgba(241,223,174,.88)'; g.lineWidth = 3.5; const lift = tag && !below ? -size * .8 : 0;
      if (below || crowd) g.strokeText(name, X, top + lift); g.fillText(name, X, top + lift); g.letterSpacing = '0px';
      if (tag) { const u = settleIn(clamp((t - tag.born) / .9, 0, 1)), s = clamp(room * .5, 13, 30) * Math.max(.01, u); g.font = `800 ${s}px Archivo`; g.lineWidth = 5; g.strokeStyle = 'rgba(248,244,230,.95)'; g.fillStyle = tag.colour; const Z = top + (below ? size * .7 + 7 : s * .5); g.strokeText(tag.text, X, Z); g.fillText(tag.text, X, Z); }
      if (wall?.label) { const u = settleIn(clamp((t - wall.born) / 1.1, 0, 1)), s = clamp(room * .3, 11, 19) * Math.max(.01, u), Q = Math.max(18, y + i.roof * zoom - 7 * zoom - s * .3), px = X, w = g.measureText('').width; g.font = `800 ${s}px Archivo`; const ww = g.measureText(wall.label).width / 2 + 6; g.fillStyle = WALL; g.fillRect(px - ww + w, Q - s * .72, ww * 2, s * 1.44); g.fillStyle = '#fff'; g.fillText(wall.label, px, Q + s * .06); }
    });
  }
}
