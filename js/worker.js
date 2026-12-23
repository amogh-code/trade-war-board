// Runs the economics off the main thread, so the water never stutters.
import { readWorld, addTariff, noTariffs, ripple, orders, settle, walks } from './engine.js';
import { thetaFor, STUDIES } from './switching.js';
import { GOODS, readyMade, tariffsFrom } from './wars.js';

let w, tariffs, theta = {}, latest = 0;
const ready = (async () => {
  const [table, rates] = await Promise.all([
    fetch(new URL('../data/world-2022.bin.gz', import.meta.url)).then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }),
    fetch(new URL('../data/tariffs.json', import.meta.url)).then(r => r.json()),
  ]);
  w = readWorld(table); tariffs = rates; for (const s of STUDIES) theta[s.id] = thetaFor(w, s.id);
  postMessage({ kind: 'ready', econ: w.econ, ind: w.ind, spend: w.spend });
})().catch(e => postMessage({ kind: 'broken', why: String(e) }));

onmessage = async ({ data }) => {
  if (data.kind !== 'war') return;
  const { id, dots } = data; latest = id; await ready;
  const moves = data.moves || readyMade(data.war, tariffs, w.econ), t = tariffsFrom(w, moves, addTariff, noTariffs), r = ripple(w, t);
  const { N, J } = w, dearer = [];
  for (let n = 0; n < N; n++) for (const g of GOODS.slice(1)) {
    let up = 0, base = 0; for (const k of g.ind) { const b = n * J + w.ind.indexOf(k); up += r.bill[b]; base += w.alpha[b] * w.spend[n]; }
    if (base > 1) dearer.push([n, g.id, up / base]);
  }
  postMessage({ kind: 'pays', id, moves, payers: r.payers, collected: r.collected, dearer, walks: walks(w, t, dots) });
  const o = orders(w, t, theta.slow, r.cost); postMessage({ kind: 'work', id, direct: o.direct, work: o.work });
  // The three studies, the middle one first. A newer war cancels the rest.
  for (const s of ['usual', 'slow', 'fine']) {
    await new Promise(f => setTimeout(f)); if (latest !== id) return;
    const { real } = settle(w, t, theta[s], { tolerance: 2e-6 }); postMessage({ kind: 'later', id, study: s, real });
  }
};
