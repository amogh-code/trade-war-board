// Does it agree with what economists published, and with what really happened?
import test from 'node:test'; import assert from 'node:assert/strict';
import { addTariff, noTariffs, ripple, settle } from '../js/engine.js'; import { thetaFor } from '../js/switching.js';
import { GOODS, readyMade, tariffsFrom } from '../js/wars.js'; import { history } from '../js/history.js'; import { load, tariffs, sum } from './load.js';
const w = load(2022), at = c => w.econ.indexOf(c), every = w.econ.map((_, i) => i), goods = GOODS[0].ind.map(k => w.ind.indexOf(k));
const between = (x, a, b, m) => { console.log(`  ${m}: ${x.toFixed(3)}`); assert.ok(x >= a && x <= b, `${m} ${x} not in ${a}..${b}`); };

test('America taxes everyone at 40%: Costinot & Rodriguez-Clare (2014) find Canada -1.2%, Mexico -1.1%, partners on average -0.2%', () => {
  const s = settle(w, addTariff(w, noTariffs(w), [at('USA')], every, goods, .4), thetaFor(w, 'fine'));
  between((s.real[at('CAN')] - 1) * 100, -1.7, -.9, 'Canada'); between((s.real[at('MEX')] - 1) * 100, -1.7, -.9, 'Mexico');
  between(sum([...s.real].map(x => x - 1).filter((_, i) => i !== at('USA'))) / 80 * 100, -.5, -.1, 'partners');
});
test('everyone taxes everyone at 40%: they find -3.5% on average', () => {
  const s = settle(w, addTariff(w, noTariffs(w), every, every, goods, .4), thetaFor(w, 'fine')); between((sum(s.real) / 81 - 1) * 100, -4.2, -2.5, 'world');
});
test("today's American tariffs: the Budget Lab at Yale (Nov 2026) finds prices up 0.77% before switching", () => {
  const r = ripple(w, tariffsFrom(w, readyMade('now', tariffs, w.econ), addTariff, noTariffs)); between(r.payers[at('USA')] / w.spend[at('USA')] * 100, .6, .95, 'US prices');
});
test('the 2018 war, forecast from 2017 and checked against 2019', () => {
  const h = history(load(2017), load(2019), tariffs, 'slow'); between(h.correlation, .5, 1, 'correlation'); between(h.forecast, -4.5, -2, 'forecast change in China share'); between(h.actual, -2.5, -1.8, 'actual change');
});
