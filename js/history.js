// The test on a real war: start from 2017, apply the tariffs America put on China, and compare the
// forecast with what the 2019 table shows. China's share of American imports, by industry.
import { addTariff, noTariffs, ripple } from './engine.js';
import { thetaFor } from './switching.js';
import { GOODS } from './wars.js';

export function history(before, after, tariffs, study) {
  const w = before, { J } = w, us = w.econ.indexOf('USA'), cn = w.econ.indexOf('CHN'), theta = thetaFor(w, study), t = noTariffs(w);
  for (const [k, r] of Object.entries(tariffs.avg2019)) addTariff(w, t, [us], [cn], [w.ind.indexOf(k)], r);
  const spared = ['CAN', 'MEX', 'KOR', 'AUS', 'BRA', 'ARG'].map(c => w.econ.indexOf(c));
  addTariff(w, t, [us], w.econ.map((_, i) => i).filter(i => !spared.includes(i)), [w.ind.indexOf('C24A')], .25);
  const { cost } = ripple(w, t);
  const share = (x, j, f) => { let part = 0, all = 0; const b = us * J + j; for (let l = x.start[b]; l < x.start[b + 1]; l++) if (x.from[l] !== us) { const v = (x.pm[l] * x.need[b] + x.pf[l] * x.alpha[b] * x.spend[us]) * f(l, j); all += v; if (x.from[l] === cn) part += v; } return [part / all * 100, part, all]; };
  const rows = [];
  for (const k of GOODS[0].ind) {
    const j = w.ind.indexOf(k), [was, worth, all] = share(w, j, () => 1); if (worth < 500) continue;
    rows.push({ ind: k, was, is: share(after, j, () => 1)[0], said: share(w, j, l => ((1 + t[l]) * (1 + cost[w.from[l] * J + j])) ** -theta[j] / (1 + t[l]))[0], size: all });
  }
  const W = rows.reduce((s, r) => s + r.size, 0), mean = f => rows.reduce((s, r) => s + r.size * f(r), 0) / W, a = r => r.is - r.was, b = r => r.said - r.was, ma = mean(a), mb = mean(b);
  return { rows, actual: ma, forecast: mb, correlation: mean(r => (a(r) - ma) * (b(r) - mb)) / Math.sqrt(mean(r => (a(r) - ma) ** 2) * mean(r => (b(r) - mb) ** 2)) };
}
