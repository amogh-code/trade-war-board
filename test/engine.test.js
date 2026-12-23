// Does the arithmetic hold? Nothing may be lost, and known formulas must come out exactly.
import test from 'node:test'; import assert from 'node:assert/strict';
import { addTariff, noTariffs, ripple, orders, settle, walks, makeWorld } from '../js/engine.js';
import { thetaFor } from '../js/switching.js'; import { GOODS } from '../js/wars.js'; import { load, sum } from './load.js';
const w = load(2022), at = c => w.econ.indexOf(c), goods = id => GOODS.find(g => g.id === id).ind.map(k => w.ind.indexOf(k));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} vs ${b}`);
const war = () => { const t = noTariffs(w); addTariff(w, t, [at('USA')], [at('CHN')], goods('all'), .25); return addTariff(w, t, [at('CHN')], [at('USA')], goods('all'), .25); };

test('the table balances: every economy and industry sells what it makes', () => {
  near(sum(w.va), sum(w.spend), sum(w.spend) * 1e-9, 'income = spending');
  assert.ok(w.beta.every(b => b > -1e-9 && b <= 1 + 1e-9));
});
test('every tariff dollar ends on a bill', () => { const r = ripple(w, war()); near(sum(r.payers), sum(r.collected), sum(r.collected) * 1e-9); near(sum(r.bill), sum(r.collected), sum(r.collected) * 1e-9); });
test('the waves add up to the price system solved in one go', () => {
  const t = war(), { cost } = ripple(w, t), { N, J } = w; let worst = 0;   // cost must satisfy cost = inputs x (tariff + (1 + tariff) x cost)
  const m = new Float64Array(N * J);
  for (let n = 0; n < N; n++) for (let j = 0; j < J; j++) for (let l = w.start[n * J + j]; l < w.start[n * J + j + 1]; l++) m[n * J + j] += w.pm[l] * (t[l] + (1 + t[l]) * cost[w.from[l] * J + j]);
  for (let n = 0; n < N; n++) for (let k = 0; k < J; k++) { let s = 0; for (let j = 0; j < J; j++) s += w.gamma[(n * J + j) * J + k] * m[n * J + j]; worst = Math.max(worst, Math.abs(s - cost[n * J + k])); }
  near(worst, 0, 1e-11);
});
test('moved work is never lost: gains equal losses', () => { const o = orders(w, war(), thetaFor(w, 'usual')); near(sum(o.work), 0, 1); });
test('no tariff, no change', () => { const s = settle(w, noTariffs(w), thetaFor(w, 'usual')); assert.ok(s.real.every(x => Math.abs(x - 1) < 1e-9)); });
test('the resting point is a real one: income spent, work paid', () => {
  const s = settle(w, war(), thetaFor(w, 'usual')); assert.ok(s.off < 1e-6);
  for (let n = 0; n < w.N; n++) { let pay = 0; for (let k = 0; k < w.J; k++) pay += w.beta[n * w.J + k] * s.out[n * w.J + k]; near(pay / (w.va[n] * s.wages[n]), 1, 1e-4, w.econ[n]); }
});
test('dots show the true shares', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const t = war(), r = ripple(w, t), d = walks(w, t, 20000, rnd), us = d.filter(p => p.at(-1)[0] === at('USA')).length / d.length;
  near(us, r.payers[at('USA')] / sum(r.payers), .02);
});
test('cutting a country off costs what theory says it must', () => {
  // Two economies, one product, no inputs. Autarky costs home share ^ (1/theta): Arkolakis, Costinot & Rodriguez-Clare (2012).
  const tiny = makeWorld({ N: 2, J: 1, econ: ['A', 'B'], ind: ['X'], M: new Float64Array(4), F: Float64Array.from([80, 20, 20, 80]), Z: new Float64Array(2) });
  const s = settle(tiny, addTariff(tiny, noTariffs(tiny), [0, 1], [0, 1], [0], 1e5), Float64Array.of(4), { tolerance: 1e-10 });
  near(s.real[0], .8 ** (1 / 4), 1e-4);
});
