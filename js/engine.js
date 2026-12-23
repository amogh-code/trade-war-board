// The economics of the board. No page, no drawing: numbers in, numbers out.
//
// A tariff is written t[n, j, i]: the extra tax economy n puts on product j from economy i.
//
//   ripple()  who pays. Every tariff dollar is followed from buyer to buyer until it sits on
//             somebody's final bill. Nobody changes what they buy yet. Dollars are conserved.
//   orders()  where the work goes. Buyers move away from the taxed supplier. The moved orders are
//             followed back to the suppliers' suppliers. Work is conserved: one loses, one gains.
//   settle()  who ends up richer. The full world model of Caliendo and Parro (2015), with separate
//             import shares for factories and for homes: prices, wages and trade all adjust.

const { log, exp, abs, max, min } = Math;

/** Reads the packed table written by pipeline/build_table.py. */
export function readWorld(buffer) {
  const head = new DataView(buffer).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, head)));
  const N = meta.econ.length, J = meta.ind.length, step = (meta.hi - meta.lo) / 65534;
  let at = 4 + head;
  const block = size => {
    const q = new Uint16Array(buffer.slice(at, at + size * 2)), v = new Float64Array(size);
    at += size * 2;
    for (let x = 0; x < size; x++) if (q[x]) v[x] = exp(meta.lo + (q[x] - 1) * step);
    return v;
  };
  return makeWorld({ N, J, econ: meta.econ, ind: meta.ind, year: meta.year, M: block(N * J * N), F: block(N * J * N), Z: block(N * J * J) });
}

/** Works out shares from raw flows and makes the table balance to the last cent. */
export function makeWorld({ N, J, econ, ind, year, M, F, Z }) {
  // The links that exist, grouped by buyer and product.
  const start = new Int32Array(N * J + 1), from = [], pm = [], pf = [];
  const alpha = new Float64Array(N * J), spend = new Float64Array(N), gamma = new Float64Array(N * J * J);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) {
    const b = n * J + j; let sm = 0, sf = 0;
    for (let i = 0; i < N; i++) { sm += M[b * N + i]; sf += F[b * N + i]; }
    // Something bought from nobody is treated as made at home.
    for (let i = 0; i < N; i++) {
      const a = sm ? M[b * N + i] / sm : +(i === n), c = sf ? F[b * N + i] / sf : +(i === n);
      if (a || c) { from.push(i); pm.push(a); pf.push(c); }
    }
    alpha[b] = sf; spend[n] += sf; start[b + 1] = from.length;
  }
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) alpha[n * J + j] /= spend[n] || 1;
  const w = { N, J, NJ: N * J, econ, ind, year, start, from: Int16Array.from(from), pm: Float64Array.from(pm), pf: Float64Array.from(pf), alpha, spend, gamma };

  // Input recipes come from the table as first read; output is then solved so that sales equal output.
  const out0 = new Float64Array(N * J);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) for (let i = 0; i < N; i++) out0[i * J + j] += M[(n * J + j) * N + i] + F[(n * J + j) * N + i];
  for (let n = 0; n < N; n++) for (let k = 0; k < J; k++) {
    let s = 0; for (let j = 0; j < J; j++) s += Z[(n * J + j) * J + k];
    const f = 1 / max(out0[n * J + k], s / 0.98, 1e-9);
    for (let j = 0; j < J; j++) gamma[(n * J + j) * J + k] = Z[(n * J + j) * J + k] * f;
  }
  w.beta = new Float64Array(N * J).fill(1);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) for (let k = 0; k < J; k++) w.beta[n * J + k] -= gamma[(n * J + j) * J + k];
  const finals = new Float64Array(N * J);
  eachLink(w, (l, n, j, i) => { finals[i * J + j] += w.pf[l] * alpha[n * J + j] * spend[n]; });
  w.out = upstream(w, finals).total;
  w.va = new Float64Array(N);
  for (let n = 0; n < N; n++) for (let k = 0; k < J; k++) w.va[n] += w.beta[n * J + k] * w.out[n * J + k];
  w.need = inputs(w, w.out);                    // what industry in n buys of j
  return w;
}

function eachLink(w, f) {
  for (let n = 0; n < w.N; n++) for (let j = 0; j < w.J; j++) for (let l = w.start[n * w.J + j], e = w.start[n * w.J + j + 1]; l < e; l++) f(l, n, j, w.from[l]);
}

/** Purchases of each product by each economy's industries, given what they make. */
function inputs(w, out) {
  const { N, J, gamma } = w, x = new Float64Array(N * J);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) { let s = 0; const g = (n * J + j) * J; for (let k = 0; k < J; k++) s += gamma[g + k] * out[n * J + k]; x[n * J + j] = s; }
  return x;
}

/** Follows orders back to the suppliers, tier by tier: total = q + Aq + AAq + ... */
export function upstream(w, q, tiers = 400) {
  const { J } = w, total = q.slice(); let now = q, first = null;
  for (let r = 0; r < tiers; r++) {
    const x = inputs(w, now), next = new Float64Array(w.NJ); let size = 0, all = 0;
    eachLink(w, (l, n, j, i) => { next[i * J + j] += w.pm[l] * x[n * J + j]; });
    for (let a = 0; a < w.NJ; a++) { total[a] += next[a]; size += abs(next[a]); all += abs(total[a]); }
    if (!r) first = next;
    now = next; if (size <= all * 1e-13) break;
  }
  return { total, first };
}

/** An empty set of tariffs, one number per link. */
export const noTariffs = w => new Float64Array(w.from.length);

/** Adds a tariff to t: buyers and sellers are lists of economy numbers, goods a list of industry numbers. */
export function addTariff(w, t, buyers, sellers, goods, rate) {
  const sell = new Uint8Array(w.N); for (const s of sellers) sell[s] = 1;
  for (const n of buyers) for (const j of goods) for (let l = w.start[n * w.J + j]; l < w.start[n * w.J + j + 1]; l++) {
    const i = w.from[l]; if (i !== n && sell[i]) t[l] += rate;
  }
  return t;
}

/** Follows the tariff bill downstream. Everything is in millions of dollars. */
export function ripple(w, t, waves = 60) {
  const { N, J, NJ, alpha, spend, gamma } = w;
  const paid = [], moving = [], collected = new Float64Array(N), bill = new Float64Array(NJ), cost = new Float64Array(NJ);
  let c = null;
  for (let r = 0; r <= waves; r++) {
    const land = new Float64Array(N), rise = new Float64Array(NJ);
    eachLink(w, (l, n, j, i) => {
      const up = c ? (1 + t[l]) * c[i * J + j] : t[l]; if (!up) return;
      const b = n * J + j, f = w.pf[l] * alpha[b] * spend[n];
      if (f) { land[n] += f * up; bill[b] += f * up; }
      rise[b] += w.pm[l] * up;
      if (t[l]) collected[n] += (f + w.pm[l] * w.need[b]) * t[l] * (c ? c[i * J + j] : 1);
    });
    paid.push(land);
    const next = new Float64Array(NJ); let left = 0, sum = 0;
    for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) { const x = rise[n * J + j]; if (x) for (let k = 0, g = (n * J + j) * J; k < J; k++) next[n * J + k] += gamma[g + k] * x; }
    for (let a = 0; a < NJ; a++) { cost[a] += next[a]; left += next[a] * w.out[a]; }
    moving.push(left); c = next;
    for (const x of collected) sum += x;
    if (left <= sum * 1e-12) break;
  }
  const payers = new Float64Array(N); for (const p of paid) for (let n = 0; n < N; n++) payers[n] += p[n];
  return { paid, moving, collected, payers, bill, cost };
}

/** Which buyers go where once a price has changed. theta says how easily they switch. */
function shifted(w, t, cost, theta) {
  const { N, J } = w, dm = new Float64Array(w.from.length), df = new Float64Array(w.from.length);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) {
    const a = w.start[n * J + j], e = w.start[n * J + j + 1]; let sm = 0, sf = 0;
    for (let l = a; l < e; l++) { const x = ((1 + t[l]) * (1 + cost[w.from[l] * J + j])) ** -theta[j]; sm += dm[l] = w.pm[l] * x; sf += df[l] = w.pf[l] * x; }
    for (let l = a; l < e; l++) { dm[l] = sm ? dm[l] / sm - w.pm[l] : 0; df[l] = sf ? df[l] / sf - w.pf[l] : 0; }
  }
  return { dm, df };
}

/** Moves orders between suppliers and follows them upstream. */
export function orders(w, t, theta, cost = ripple(w, t).cost) {
  const { N, J, alpha, spend, need, beta } = w, { dm, df } = shifted(w, t, cost, theta), q = new Float64Array(w.NJ);
  eachLink(w, (l, n, j, i) => { const b = n * J + j; q[i * J + j] += dm[l] * need[b] + df[l] * alpha[b] * spend[n]; });
  const { total } = upstream(w, q), direct = new Float64Array(N), work = new Float64Array(N), byIndustry = new Float64Array(w.NJ);
  for (let i = 0; i < N; i++) for (let j = 0; j < J; j++) { const a = i * J + j; direct[i] += q[a]; work[i] += byIndustry[a] = beta[a] * total[a]; }
  return { direct, work, byIndustry };
}

/** The new resting point of the world economy. Changes are ratios: 0.98 means 2% less. */
export function settle(w, t, theta, { tolerance = 1e-7, sweeps = 2500 } = {}) {
  const { N, J, NJ, start, from, pm, pf, alpha, beta, gamma, va, spend } = w, L = from.length;
  const wall = new Float64Array(L).fill(1); let taxed = false;
  eachLink(w, (l, n, j) => { if (t[l]) { wall[l] = (1 + t[l]) ** -theta[j]; taxed = true; } });
  const lw = new Float64Array(N), lpm = new Float64Array(NJ), lpf = new Float64Array(NJ), phm = new Float64Array(NJ).fill(1), phf = new Float64Array(NJ).fill(1);
  const pull = new Float64Array(NJ).fill(1), revenue = new Float64Array(N), lc = new Float64Array(NJ), gdp = va.reduce((a, b) => a + b);
  let out = w.out.slice(), step = 0, off = 1;
  if (taxed) for (; step < sweeps; step++) {
    let moved = 0;
    // Costs follow wages and input prices, then prices follow costs.
    for (let n = 0; n < N; n++) for (let k = 0; k < J; k++) lc[n * J + k] = beta[n * J + k] * lw[n];
    for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) { const p = lpm[n * J + j]; if (p) for (let k = 0, g = (n * J + j) * J; k < J; k++) lc[n * J + k] += gamma[g + k] * p; }
    for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) pull[n * J + j] = exp(-theta[j] * lc[n * J + j]);
    for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) {
      const b = n * J + j; let sm = 0, sf = 0;
      for (let l = start[b], e = start[b + 1]; l < e; l++) { const x = wall[l] * pull[from[l] * J + j]; sm += pm[l] * x; sf += pf[l] * x; }
      phm[b] = sm; phf[b] = sf; const p = -log(sm) / theta[j]; moved = max(moved, abs(p - lpm[b])); lpm[b] = p; lpf[b] = -log(sf) / theta[j];
    }
    // Sales follow spending.
    const x = inputs(w, out), next = new Float64Array(NJ), tax = new Float64Array(N), sold = new Float64Array(N), bought = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const income = va[n] * exp(lw[n]) + revenue[n] + spend[n] - va[n];
      for (let j = 0; j < J; j++) {
        const b = n * J + j, a = x[b] / phm[b], c = alpha[b] * income / phf[b];
        for (let l = start[b], e = start[b + 1]; l < e; l++) {
          const i = from[l], net = wall[l] * pull[i * J + j] * (pm[l] * a + pf[l] * c) / (1 + t[l]);
          next[i * J + j] += net; if (t[l]) tax[n] += t[l] * net;
          if (i !== n) { sold[i] += net; bought[n] += net; }
        }
      }
    }
    for (let a = 0; a < NJ; a++) moved = max(moved, abs(next[a] - out[a]) / (w.out[a] + 1));
    for (let n = 0; n < N; n++) { moved = max(moved, abs(tax[n] - revenue[n]) / va[n]); revenue[n] = tax[n]; }
    out = next;
    // Wages move until each economy's trade gap is back where it was.
    let world = 0; off = 0;
    for (let n = 0; n < N; n++) {
      const gap = sold[n] - bought[n] + (spend[n] - va[n]); off = max(off, abs(gap) / va[n]);
      lw[n] += max(-.05, min(.05, .12 * gap / (sold[n] + bought[n]))); world += va[n] * exp(lw[n]);
    }
    const shift = log(world / gdp); for (let n = 0; n < N; n++) lw[n] -= shift;
    if (step > 5 && moved < tolerance && off < tolerance) break;
  }
  const real = new Float64Array(N), prices = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    let p = 0; for (let j = 0; j < J; j++) p += alpha[n * J + j] * lpf[n * J + j];
    prices[n] = exp(p); real[n] = (va[n] * exp(lw[n]) + revenue[n] + spend[n] - va[n]) / spend[n] / prices[n];
  }
  return { real, prices, wages: lw.map(exp), revenue, out, steps: step, off };
}

/** Follows single dollars. Each walk is a list of [economy, industry], and ends at the home that pays. */
export function walks(w, t, count, random = Math.random) {
  const { N, J, alpha, spend, need, gamma, out } = w, starts = [], sales = new Map(); let sum = 0;
  eachLink(w, (l, n, j, i) => {
    if (!t[l]) return; const b = n * J + j, m = w.pm[l] * need[b] * t[l], f = w.pf[l] * alpha[b] * spend[n] * t[l];
    if (m) starts.push([sum += m, n, j, i, 0]); if (f) starts.push([sum += f, n, j, i, 1]);
  });
  if (!sum) return [];
  const pick = (list, r) => { let a = 0, b = list.length - 1; while (a < b) { const c = (a + b) >> 1; if (list[c][0] < r) a = c + 1; else b = c; } return list[a]; };
  const user = (n, j) => { const g = (n * J + j) * J; let r = random() * need[n * J + j], k = 0; for (; k < J - 1; k++) if ((r -= gamma[g + k] * out[n * J + k]) < 0) break; return k; };
  const buyers = (i, j) => {
    const key = i * J + j; let s = sales.get(key); if (s) return s; s = []; let a = 0;
    for (let n = 0; n < N; n++) for (let l = w.start[n * J + j]; l < w.start[n * J + j + 1]; l++) if (w.from[l] === i) {
      const b = n * J + j, m = w.pm[l] * need[b], f = w.pf[l] * alpha[b] * spend[n]; if (m) s.push([a += m, n, 0]); if (f) s.push([a += f, n, 1]);
    }
    s.sum = a; sales.set(key, s); return s;
  };
  const all = [];
  for (let d = 0; d < count; d++) {
    // Evenly spread starting points, so that a few hundred dots show the true proportions.
    let [, n, j, i, home] = pick(starts, (d + random()) / count * sum); const path = [[i, j], [n, j]];
    for (let hop = 0; !home && hop < 40; hop++) { const k = user(n, j), s = buyers(n, k); if (!s.length) break; path.push([n, k]); const [, m, h] = pick(s, random() * s.sum); path.push([m, k]); n = m; j = k; home = h; }
    all.push(path);
  }
  return all;
}
