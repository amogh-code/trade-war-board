// Sea lanes: the cheapest way through open water between two islands. Hugging a coast costs extra,
// so ships keep to the middle of a channel and lanes gather where real ones would. Crossing somebody
// else's island is possible but dear, for the few that are walled in.
export class Routes {
  /** depth: distance to the nearest coast, one number per cell; land: which island owns a cell, or -1 */
  constructor(depth, land, w, h, cell) { Object.assign(this, { land, w, h, cell }); this.price = depth.map(d => 1 + 5 / (1 + (d * cell / 7) ** 2)); this.from = new Map(); this.kept = new Map(); }

  spread(a, start) {
    const { w, h, land, price } = this, n = w * h, best = new Float32Array(n).fill(Infinity), back = new Int32Array(n).fill(-1);
    // Dial's buckets: distances are small, so a queue per distance is far quicker than a heap.
    const step = .5, q = []; const put = (c, d) => { (q[d / step | 0] ||= []).push(c); };
    best[start] = 0; put(start, 0);
    for (let b = 0; b < q.length; b++) for (let k = 0; q[b] && k < q[b].length; k++) {
      const c = q[b][k]; if ((best[c] / step | 0) !== b) continue;
      const x = c % w, y = c / w | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const e = Y * w + X, d = best[c] + (land[e] < 0 ? price[e] : land[e] === a ? .6 : 14) * (dx && dy ? 1.4142 : 1); if (d < best[e] - 1e-4) { best[e] = d; back[e] = c; put(e, d); }
      }
    }
    return back;
  }

  /** A smooth line from island a to island b: { points: [x, y, ...], far: length } */
  between(a, b, at) {
    const key = a * 1000 + b; if (this.kept.has(key)) return this.kept.get(key);
    const { w, h, cell } = this, spot = i => Math.min(h - 1, at[i][1] / cell | 0) * w + Math.min(w - 1, at[i][0] / cell | 0);
    if (!this.from.has(a)) this.from.set(a, this.spread(a, spot(a)));
    const back = this.from.get(a); let c = spot(b), p = [];
    for (let k = 0; c >= 0 && k < 9999; k++) { p.push([(c % w + .5) * cell, ((c / w | 0) + .5) * cell]); c = back[c]; }
    p.reverse(); if (p.length < 2) p = [at[a], at[b]]; p[0] = at[a]; p[p.length - 1] = at[b];
    // Steps on a grid become a curve: average neighbours a few times.
    for (let r = 0; r < 26; r++) p = p.map((v, i) => i && i < p.length - 1 ? [(p[i - 1][0] + v[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + v[1] * 2 + p[i + 1][1]) / 4] : v);
    const sums = [0]; for (let i = 1; i < p.length; i++) sums.push(sums[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const lane = { p, sums, far: sums.at(-1) }; this.kept.set(key, lane); return lane;
  }
}

/** The point a share u (0 to 1) of the way along a lane. */
export function along({ p, sums, far }, u) {
  const d = Math.max(0, Math.min(1, u)) * far; let a = 0, b = sums.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (sums[c] <= d) a = c; else b = c; }
  const f = (d - sums[a]) / (sums[b] - sums[a] || 1); return [p[a][0] + (p[b][0] - p[a][0]) * f, p[a][1] + (p[b][1] - p[a][1]) * f];
}
