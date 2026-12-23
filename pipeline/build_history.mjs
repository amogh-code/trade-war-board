// Runs the 2018 test once and saves what the page draws:  node pipeline/build_history.mjs
import fs from 'node:fs'; import { history } from '../js/history.js'; import { load, tariffs } from '../test/load.js';
const h = history(load(2017), load(2019), tariffs, 'slow'), r = x => Math.round(x * 10) / 10;
fs.writeFileSync(new URL('../data/history.json', import.meta.url), JSON.stringify({ actual: r(h.actual), forecast: r(h.forecast), correlation: Math.round(h.correlation * 100) / 100, rows: h.rows.map(x => ({ ind: x.ind, was: r(x.was), is: r(x.is), said: r(x.said), size: Math.round(x.size) })) }));
