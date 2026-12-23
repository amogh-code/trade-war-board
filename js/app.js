// The hands of the board: drawing a tariff, guessing, the three acts, the challenges and the demo.
import { Chart } from './chart.js';
import { icon } from './icons.js';
import { titleSheet } from './start.js';
import { GOODS, NAMES, TRADES } from './wars.js';

const $ = id => document.getElementById(id), WALL = '#a8126c', GAIN = '#17734f', INK = '#2b2721';
const sum = a => a.reduce((x, y) => x + y, 0), wait = ms => new Promise(f => setTimeout(f, ms)), html = (el, s) => { el.innerHTML = s; };
const money = m => { const v = Math.abs(m); return v >= 999500 ? `$${(v / 1e6).toFixed(1)}tn` : v >= 9950 ? `$${Math.round(v / 1e3)}bn` : v >= 950 ? `$${(v / 1e3).toFixed(1)}bn` : v >= 10 ? `$${Math.round(v / 10) * 10}m` : '$0'; };
const pct = (x, d = 2) => `${x < 0 ? '−' : '+'}${Math.abs(x * 100).toFixed(d)}%`;
document.querySelectorAll('i[data-icon]').forEach(i => html(i, icon(i.dataset.icon)));

const chart = new Chart($('sea'), $('ink'), await fetch('data/chart.json').then(r => r.json()));
const codes = chart.codes, at = c => chart.index.get(c), name = i => NAMES[codes[i]];
const engine = new Worker('js/worker.js', { type: 'module' });
let turn = 0, act = null, pair = null, pick = { goods: 'all', rate: 5 }, guess = null, guessed = false, demo = 0, war = null, dare = null, asked = null, ready = false;

function fit() {
  const f = $('field').getBoundingClientRect(), s = $('stage').getBoundingClientRect(), pad = innerWidth < 761 ? 8 : 14;
  chart.fit({ x: f.left - s.left + pad, y: f.top - s.top + 2, w: f.width - pad * 2, h: f.height - 4 });
}
const narrow = matchMedia('(max-width:1080px)'), berth = () => (narrow.matches ? $('result') : document.querySelector('.ready')).insertBefore($('wars'), narrow.matches ? $('dares') : null); narrow.addEventListener('change', berth); berth();
const refit = () => { oneLine(); fit(); }; new ResizeObserver(refit).observe($('stage')); new ResizeObserver(fit).observe($('field')); fit(); document.fonts?.ready.then(refit);
// The sentence stays on one line on a wide screen, so it never covers the islands.
const say = text => { if ($('say').textContent !== text) { $('say').textContent = text; oneLine(); } };
// The name makes room only where a phone has none to spare; it is always on the title sheet.
const sideways = matchMedia('(max-height:500px) and (orientation:landscape)'), tuck = () => window.Amogh?.tuck?.(!!$('start').hidden && sideways.matches || innerWidth < 761 && !$('pick').hidden); sideways.addEventListener('change', () => tuck());
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
function oneLine() { const h = $('say'); h.style.fontSize = ''; if (innerWidth > 760 && h.scrollWidth > h.clientWidth) h.style.fontSize = `${parseFloat(getComputedStyle(h).fontSize) * h.clientWidth / h.scrollWidth * .985}px`; }

// ---------- asking the engine ----------

engine.onmessage = ({ data }) => {
  if (data.kind === 'ready') { ready = true; return; }
  if (data.kind === 'broken') { say('The trade table did not load. Try again?'); $('stage').classList.remove('playing'); return; }
  if (!war || data.id !== war.id) return;
  if (data.kind === 'later') { (war.later ||= {})[data.study] = data.real; if (act === 'later') showLater(); } else { war[data.kind] = data; if (data.kind === 'pays') war.moves = data.moves; }
  war.wake?.[data.kind]?.();
};
const have = (w, kind) => (kind === 'later' ? w.later?.usual : w[kind]) ? Promise.resolve() : new Promise(f => (w.wake ||= {})[kind] = f);
const fresh = w => w === war;

function start(moves, ready) {
  chart.clear(); chart.lit.clear(); act = null; closePick();
  war = { id: ++turn, moves: moves || [], name: ready }; for (const b of $('wars').children) b.setAttribute('aria-pressed', b.dataset.war === ready);
  $('stage').classList.add('playing'); $('acts').hidden = $('then').hidden = $('show').hidden = true;
  engine.postMessage({ kind: 'war', id: war.id, moves, war: ready, dots: innerWidth < 761 ? 380 : 520 });
  return war;
}
const list = x => x === '*' ? codes : [].concat(x), one = m => typeof m.by === 'string' && m.by !== '*' ? m.by : null;
const taxers = w => [...new Set(w.moves.flatMap(m => list(m.by)))].map(at), targets = w => [...new Set(w.moves.flatMap(m => list(m.on)))].map(at);
const answered = w => w.moves.some(m => one(m) && w.moves.some(o => o !== m && list(o.on).includes(m.by) && list(o.by).some(c => list(m.on).includes(c))));
function walls(w) { for (const i of taxers(w)) { const mine = w.moves.filter(m => list(m.by).includes(codes[i])), r = mine.every(m => m.rate) && mine.length === 1 ? `${Math.round(mine[0].rate * 100)}%` : ''; chart.raise(i, taxers(w).length > 4 ? '' : r); } }
const both = ids => ids.map(name).join(' and ');

async function run(moves, ready, { ask = !guessed } = {}) {
  const w = start(moves, ready); walls(w); guess = null;
  if (ask && taxers(w).length === 1) {
    say('Who pays most of it? Tap an island.'); const g = await new Promise(f => asked = f); asked = null; if (!fresh(w)) return; guess = g; guessed = true;
    if (g !== null) { chart.lit = new Set([g]); }
  } else if (!demo) say(title(w));
  await have(w, 'pays'); if (!fresh(w)) return;
  await playPays(w); return w;
}
function title(w) {
  if (w.name) return { trump1: 'America and China, 2018.', india: 'America taxes India 50%.', now: 'What America charges today.', all: 'Everyone taxes everyone, 25%.' }[w.name];
  const m = w.moves[0], g = GOODS.find(g => g.id === m.goods); if (answered(w)) return `${NAMES[m.on] || 'They'} ${m.on === '*' ? 'all ' : ''}hit${m.on === '*' ? '' : 's'} back.`;
  return `${NAMES[m.by]} taxes ${m.on === '*' ? 'everyone' : NAMES[m.on]}.`;
}

// ---------- act one: who pays ----------

function buttons(now) { act = now; $('acts').hidden = false; $('show').hidden = false; for (const b of $('acts').children) b.setAttribute('aria-pressed', b.dataset.act === now); $('then').hidden = false; $('hit').hidden = !!war.name && war.name !== 'india' || answered(war) || war.moves[0].by === '*'; $('follow').hidden = false; }

// A name shows only once its part of the bar is wide enough to hold it.
const roomy = (b, share) => b.classList.toggle('slim', share * b.parentNode.clientWidth < b.textContent.length * 8.4 + 14);

async function playPays(w) {
  buttons('pays'); const { payers, walks } = w.pays, all = sum(payers), n = walks.length, seen = new Map(); let landed = 0;
  walls(w); html($('show'), '<div class="bar"></div><div class="dear"></div>');
  const order = [...payers].map((v, i) => [i, v / all]).sort((a, b) => b[1] - a[1]), top = order.filter(o => o[1] > .045).slice(0, 5), bar = $('show').firstChild;
  html(bar, top.map(([i]) => `<b class="slim" style="width:0" data-i="${i}">${name(i)}</b>`).join('') + '<b class="other slim" style="width:0" data-i="-1"></b>');
  const size = () => { for (const b of bar.children) { const i = +b.dataset.i, v = i < 0 ? landed - sum(top.map(([k]) => seen.get(k) || 0)) : seen.get(i) || 0; b.style.width = v / n * 100 + '%'; roomy(b, v / n); } };
  let due = 0; await new Promise(done => chart.pay(walks, i => { seen.set(i, (seen.get(i) || 0) + 1); landed++; if (!due) due = setTimeout(() => { due = 0; if (act === 'pays') size(); }, 90); }, done, () => fresh(w) && act === 'pays'));
  if (!fresh(w) || act !== 'pays') return;
  showPays(w, order);
}
function showPays(w, order) {
  const all = sum(w.pays.collected), by = taxers(w), [first, share] = order[0], bar = $('show').firstChild;
  for (const b of bar.children) { const i = +b.dataset.i; b.style.width = (i < 0 ? 1 - sum([...bar.children].filter(c => +c.dataset.i >= 0).map(c => order.find(o => o[0] === +c.dataset.i)[1])) : order.find(o => o[0] === i)[1]) * 100 + '%'; }
  if (order.length && sum([...bar.children].slice(0, -1).map(c => parseFloat(c.style.width))) < 80) bar.lastChild.textContent = 'Others'; for (const b of bar.children) roomy(b, parseFloat(b.style.width) / 100);
  chart.tags.clear(); order.filter(o => o[1] >= .004).slice(0, by.length > 4 ? 12 : 9).forEach(([i, s]) => chart.tag(i, s >= .0095 ? `${Math.round(s * 100)}¢` : '<1¢', WALL));
  const right = guess === null ? '' : guess === first ? 'Yes. ' : `Not ${name(guess)}. `; chart.lit.clear();
  say(share > .3 ? `${right}${name(first)} pays ${Math.round(share * 100)}¢ of every dollar.` : `${money(all)}, spread over everyone.`); guess = null;
  const where = by.length === 1 ? by[0] : first, up = w.pays.dearer.filter(d => d[0] === where && d[2] > .002).sort((a, b) => b[2] - a[2]).slice(0, 5);
  html($('show').children[1], up.map(([, g, x]) => `<span title="${GOODS.find(o => o.id === g).name} in ${name(where)}">${icon(g)}${pct(x, 1)}</span>`).join(''));
  check('pays'); w.rest?.();
}

// ---------- act two: whose work ----------

function share(list, total, seats) { let left = seats; const out = list.map(([i, v]) => { const n = Math.floor(v / total * seats); left -= n; return [i, n, v / total * seats - n]; }); out.sort((a, b) => b[2] - a[2]); for (let k = 0; k < left && k < out.length; k++) out[k][1]++; return out.flatMap(([i, n]) => Array(n).fill(i)); }

async function playWork(w) {
  await have(w, 'work'); if (!fresh(w)) return; buttons('work'); walls(w);
  const v = [...w.work.work], down = v.map((x, i) => [i, -x]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), up = v.map((x, i) => [i, x]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), all = sum(up.map(x => x[1])), n = innerWidth < 761 ? 190 : 280;
  const a = share(down, all, n), b = share(up, all, n).sort(() => Math.random() - .5), hit = new Set(targets(w)), pairs = a.map((from, k) => ({ from, to: b[k], late: !hit.has(from) })).filter(p => p.to !== undefined);
  html($('show'), sides(down, up, all)); for (const b of $('show').querySelectorAll('b')) if (b.scrollWidth > b.clientWidth) b.textContent = ''; say('Buyers walk away. The work moves.');
  await new Promise(done => chart.move(pairs, done, () => fresh(w) && act === 'work')); if (!fresh(w) || act !== 'work') return;
  const big = [...down.slice(0, 4).map(([i, x]) => [i, -x]), ...up.slice(0, 7)]; for (const [i, x] of big) if (Math.abs(x) > all * .004) chart.tag(i, (x < 0 ? '−' : '+') + money(x), x < 0 ? WALL : GAIN);
  say(`${name(down[0][0])} loses ${money(down[0][1])} of work.`); check('work'); w.rest?.();
}
const sides = (down, up, all) => `<div class="bar">${down.slice(0, 3).map(([i, x]) => `<b style="width:${x / all * 50}%">${x / all > .14 ? name(i) : ''}</b>`).join('')}<b class="other" style="flex:1;padding:0"></b>${up.slice(0, 5).map(([i, x]) => `<b class="plus" style="width:${x / all * 50}%">${x / all > .16 ? name(i) : ''}</b>`).join('')}</div>`;

// ---------- act three: who's richer ----------

async function playLater(w) {
  await have(w, 'later'); if (!fresh(w)) return; buttons('later'); walls(w); chart.tide([...w.later.usual].map(x => x - 1)); showLater();
  await wait(1500); if (fresh(w) && act === 'later') { check('later'); w.rest?.(); }
}
function showLater() {
  const w = war, L = w.later, r = [...L.usual].map(x => x - 1), by = taxers(w), on = targets(w), order = r.map((x, i) => [i, x]).sort((a, b) => a[1] - b[1]);
  chart.tags.clear(); const seen = new Set([...(by.length < 4 ? by : []), ...(on.length < 4 ? on : []), ...order.slice(0, 5).map(o => o[0]), ...order.slice(-4).map(o => o[0])]); for (const i of seen) if (codes[i] !== 'STP') chart.tag(i, pct(r[i]), r[i] < 0 ? WALL : GAIN);
  const pairOf = by.length === 1 && on.length === 1 ? [by[0], on[0]] : by.length === 2 && answered(w) ? by : by.length === 1 ? [by[0], order[0][0]] : [order[0][0], order.at(-1)[0]], [a, b] = pairOf;
  // If the three studies disagree about the direction, nobody should claim one.
  const word = i => { const s = Object.values(L).map(v => v[i] - 1); return Math.max(...s) < -1e-5 ? 'poorer' : Math.min(...s) > 1e-5 ? 'richer' : 'about even'; }, when = answered(w) ? 'After both hit' : 'If nobody hits back'; say(by.length > 4 ? `${r.filter(x => x < 0).length} of 81 islands end up poorer.` : word(a) === word(b) ? `${when}: both ${word(a)}.` : `${when}: ${name(a)} ${word(a)}, ${name(b)} ${word(b)}.`);
  const sets = Object.values(L), top = Math.max(...pairOf.flatMap(i => sets.map(s => Math.abs(s[i] - 1))), 1e-5) * 1.08, X = x => 50 + x / top * 50;
  html($('show'), `<div class="rich">${pairOf.map(i => { const x = r[i], all = sets.map(s => s[i] - 1), lo = X(Math.min(...all)), hi = X(Math.max(...all)); return `<span>${name(i)}</span><span class="t" title="Three published studies"><u class="${x > 0 ? 'plus' : ''}" style="left:${Math.min(50, X(x))}%;width:${Math.abs(X(x) - 50)}%"></u><s style="left:${lo}%;width:${hi - lo}%"></s></span><em>${pct(x)}</em>`; }).join('')}</div>`);
}

const PLAY = { pays: w => playPays(w), work: playWork, later: playLater };
$('acts').onclick = e => { const b = e.target.closest('button'); if (b && war) { stopDemo(); PLAY[b.dataset.act](war); } };
$('hit').onclick = () => { stopDemo(); hitBack(); };
function hitBack() { const m = war.moves[0]; return run([...war.moves, { by: m.on, on: m.by, goods: m.goods || 'all', rate: m.rate || .25 }], null, { ask: false }); }
$('wipe').onclick = () => { stopDemo(); wipe(); };
function wipe() { war = null; act = null; turn++; pair = null; asked?.(null); chart.clear(); chart.lit.clear(); $('stage').classList.remove('playing'); $('acts').hidden = $('show').hidden = $('then').hidden = true; for (const b of $('wars').children) b.setAttribute('aria-pressed', false); say(dare === null ? 'Start a trade war.' : DARES[dare].ask); }

$('follow').onclick = () => {
  stopDemo(); const w = war; if (!w?.pays) return; act = 'follow'; for (const b of $('acts').children) b.setAttribute('aria-pressed', false);
  // Prefer a dollar with a story: one that crosses more than one border, by way of a few trades.
  const story = p => new Set(p.map(s => s[0])).size * 2 - Math.abs(p.length - 5) * .8 + Math.random() * 2.5, walk = w.pays.walks.map(p => [story(p), p]).sort((a, b) => b[0] - a[0])[Math.random() * 6 | 0][1];
  const ind = 'A01,A02,A03,B05,B06,B07,B08,B09,C10T12,C13T15,C16,C17_18,C19,C20,C21,C22,C23,C24A,C24B,C25,C26,C27,C28,C29,C301,C302T309,C31T33,D,E,F,G,H49,H50,H51,H52,H53,I,J58T60,J61,J62_63,K,L,M,N,O,P,Q,R,S,T'.split(',');
  html($('show'), '<div class="chain"></div>'); say('Follow one dollar of the bill.'); walls(w);
  const label = k => { const [n, j] = walk[k], place = name(n); return k === walk.length - 1 ? `someone in ${place}` : k === 0 ? `${place}'s ${TRADES[ind[j]]}` : k === 1 ? `the wall around ${place}` : `${place}'s ${TRADES[ind[j]]}`; };
  let last = ''; chart.trace(walk, k => { if (act !== 'follow') return; const s = label(k); if (s === last) return; last = s; const e = document.createElement('span'); e.textContent = s; $('show').firstChild.append(e); }, () => { if (act === 'follow') say(`${name(walk.at(-1)[0])} paid that one.`); });
};

// ---------- drawing a tariff ----------

const ink = $('ink'), spot = e => { const b = ink.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
let down = null;
ink.addEventListener('touchstart', e => { const t = e.touches[0]; if (e.touches.length === 1 && chart.find(...spot(t)) >= 0 && !asked) e.preventDefault(); }, { passive: false });
ink.addEventListener('pointerdown', e => {
  if (e.button) return; const p = spot(e), i = chart.find(...p); if (demo) { stopDemo(); wipe(); } if (asked) { if (i >= 0) asked(i); return; }
  if (chart.done && i < 0) { chart.skip(); return; } if (i < 0) { closePick(); pair = null; chart.lit.clear(); chart.wake(); return; }
  down = { i, p, moved: false }; try { ink.setPointerCapture(e.pointerId); } catch {}
});
ink.addEventListener('pointermove', e => {
  const p = spot(e), i = chart.find(...p); if (!down) { ink.style.cursor = i >= 0 ? 'grab' : ''; return; }
  if (!down.moved && Math.hypot(p[0] - down.p[0], p[1] - down.p[1]) < 9) return;
  if (!down.moved) { down.moved = true; closePick(); if (war) wipe(); }
  chart.drag = { from: down.i, x: p[0], y: p[1] }; chart.lit = new Set(i >= 0 ? [down.i, i] : [down.i]); chart.wake(); say(`${name(down.i)} taxes ${i >= 0 && i !== down.i ? name(i) : '…'}`);
});
const lift = e => {
  if (!down) return; const d = down, i = chart.find(...spot(e)); down = null; chart.drag = null; chart.wake();
  if (d.moved) { if (i >= 0 && i !== d.i && e.type === 'pointerup') { pair = [d.i, i]; openPick(); } else { chart.lit.clear(); pair = null; say(dare === null ? 'Start a trade war.' : DARES[dare].ask); } return; }
  // Tapping works too: first who taxes, then who is taxed.
  if (pair?.length === 1 && pair[0] !== i) { pair = [pair[0], i]; openPick(); } else { if (war) wipe(); closePick(); pair = [i]; chart.lit = new Set([i]); say(`${name(i)} taxes…`); }
};
ink.addEventListener('pointerup', lift); ink.addEventListener('pointercancel', lift);
ink.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pair = [at('USA'), at('CHN')]; openPick(); $('by').focus(); } });

const inOrder = codes.map((c, i) => [NAMES[c], i]).sort((a, b) => a[0].localeCompare(b[0]));
html($('by'), inOrder.map(([n, i]) => `<option value="${i}">${n}</option>`).join('')); html($('on'), '<option value="*">everyone</option>' + $('by').innerHTML);
html($('goods'), GOODS.map(g => `<button type="button" role="radio" data-g="${g.id}" aria-label="${g.name}" title="${g.name}">${icon(g.id)}</button>`).join('') + '<p></p>');
function openPick() {
  const [a, b] = pair; $('by').value = a; $('on').value = b; $('pick').hidden = false; tuck(); buzz(8); paint(); say(`${name(a)} taxes ${b === '*' ? 'everyone' : name(b)}`); chart.lit = new Set(b === '*' ? [a] : [a, b]); chart.wake();
  const [x, y] = chart.toScreen(b === '*' ? a : b), w = $('stage').clientWidth, h = $('stage').clientHeight, pw = 348, ph = $('pick').offsetHeight, r = chart.isl[b === '*' ? a : b].r * chart.view.zoom;
  $('pick').style.left = Math.max(14, x + r + pw + 24 < w ? x + r + 14 : x - r - pw - 14) + 'px'; $('pick').style.top = Math.max(14, Math.min(h - ph - 20, y - ph / 2)) + 'px';
}
function closePick() { $('pick').hidden = true; $('pick').style.transform = ''; tuck(); }
// On a phone the picker is a sheet: it can be pulled down to put it away.
let pull = null;
$('pick').addEventListener('pointerdown', e => { if (innerWidth < 761 && !e.target.closest('button,select,input')) { pull = { y: e.clientY, d: 0 }; $('pick').setPointerCapture(e.pointerId); $('pick').style.transition = 'none'; } });
$('pick').addEventListener('pointermove', e => { if (pull) { pull.d = e.clientY - pull.y; $('pick').style.transform = `translateY(${pull.d > 0 ? pull.d : pull.d * .15}px)`; } });
for (const kind of ['pointerup', 'pointercancel']) $('pick').addEventListener(kind, () => { if (!pull) return; const far = pull.d > 90; pull = null; $('pick').style.transition = ''; if (far) { $('pick').style.transform = 'translateY(100%)'; setTimeout(() => $('shut').click(), 220); } else $('pick').style.transform = ''; });
function paint() { for (const b of $('goods').querySelectorAll('button')) b.setAttribute('aria-checked', b.dataset.g === pick.goods); $('goods').querySelector('p').textContent = GOODS.find(g => g.id === pick.goods).name; $('rate').value = pick.rate; $('pct').textContent = pick.rate * 5 + '%'; }
$('goods').onclick = e => { const b = e.target.closest('button'); if (b) { pick.goods = b.dataset.g; paint(); } };
$('rate').oninput = e => { pick.rate = +e.target.value; paint(); };
$('by').onchange = $('on').onchange = () => { const a = +$('by').value, b = $('on').value; pair = [a, b === '*' ? '*' : +b]; if (a === pair[1]) pair[1] = codes[a] === 'CHN' ? at('USA') : at('CHN'); openPick(); };
$('shut').onclick = () => { closePick(); pair = null; chart.lit.clear(); chart.wake(); say(dare === null ? 'Start a trade war.' : DARES[dare].ask); };
$('pick').onsubmit = e => { e.preventDefault(); buzz([12, 30, 24]); const [a, b] = pair; pair = null; run([{ by: codes[a], on: b === '*' ? '*' : codes[b], goods: pick.goods, rate: pick.rate / 20 }]); };
$('wars').onclick = e => { const b = e.target.closest('button'); if (b) { stopDemo(); run(null, b.dataset.war, { ask: false }); } };

// ---------- five challenges ----------

const DARES = [
  { ask: 'Tax anyone. Guess who pays.', won: (w, k) => k === 'pays' && w.moves.length === 1, learn: 'The wall is built at home, and mostly paid at home.' },
  { ask: "Cost Australia work. Don't touch Australia.", won: (w, k) => k === 'work' && !uses(w, 'AUS') && w.work.work[at('AUS')] < -100, learn: "China's factories run on Australian ore." },
  { ask: 'Make Vietnam richer. Vietnam does nothing.', won: (w, k) => k === 'later' && !uses(w, 'VNM') && w.later.usual[at('VNM')] > 1.003, learn: 'Lost orders look for the next cheapest island.' },
  { ask: 'Build a wall and let others pay most of it.', won: (w, k) => k === 'pays' && w.moves.length === 1 && taxers(w).length === 1 && w.pays.payers[taxers(w)[0]] / sum(w.pays.collected) < .5, learn: 'Islands that assemble for others pass the bill along.' },
  { ask: 'Win a war after they hit back.', won: (w, k) => k === 'later' && answered(w) && one(w.moves[0]) && w.later.usual[at(w.moves[0].by)] > 1.00001, learn: 'Won. By about a cent in every $100.' },
];
const uses = (w, c) => w.moves.some(m => list(m.by).includes(c) || list(m.on).includes(c));
let won = []; try { won = JSON.parse(localStorage.getItem('trade-war-board') || '[]'); } catch {}
function drawDares() { html($('dares'), DARES.map((d, k) => `<li class="${won.includes(k) ? 'won' : ''} ${dare === k ? 'on' : ''}"><button data-k="${k}" data-touch aria-label="Challenge ${k + 1}: ${d.ask}">${k + 1}</button></li>`).join('') + '<li><button id="help" data-touch aria-label="What is this?">?</button></li>'); }
$('dares').onclick = e => { const b = e.target.closest('button'); if (!b) return; stopDemo(); if (b.id === 'help') { openSheet(); return; } dare = dare === +b.dataset.k ? null : +b.dataset.k; if (dare === 0) guessed = false; drawDares(); say(dare === null ? 'Start a trade war.' : DARES[dare].ask); };
async function check(k) {
  if (demo || dare === null || war.name || !DARES[dare].won(war, k)) return; const d = DARES[dare], w = war; if (!won.includes(dare)) won.push(dare); try { localStorage.setItem('trade-war-board', JSON.stringify(won)); } catch {}
  dare = null; drawDares(); await wait(2600); if (fresh(w)) say(d.learn);
}
drawDares();

// ---------- the demo ----------

function stopDemo() { if (demo) { demo = 0; chart.rate = 1; chart.drag = null; $('watch').lastChild.textContent = 'Watch one'; } }
$('watch').onclick = async () => {
  if (demo) { stopDemo(); wipe(); return; } wipe(); dare = null; drawDares(); const me = demo = ++turn, live = () => demo === me; $('watch').lastChild.textContent = 'Stop';
  const a = at('USA'), b = at('CHN'), [x0, y0] = chart.toScreen(a), [x1, y1] = chart.toScreen(b);
  say('America taxes China.'); for (let k = 0; k <= 44 && live(); k++) { const u = 1 - (1 - k / 44) ** 3; chart.drag = { from: a, x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u }; chart.lit = new Set(u > .9 ? [a, b] : [a]); chart.wake(); await wait(28); } if (!live()) return; chart.drag = null; await wait(350); if (!live()) return;
  const settled = w => new Promise(f => w.rest = f), base = [{ by: 'USA', on: 'CHN', goods: 'all', rate: .25 }]; let w;
  const next = async (go, pause) => { go(); await wait(0); w = war; const end = settled(w); await end; await wait(pause); return live(); };
  if (!await next(() => run(base, null, { ask: false }), 3200)) return; if (!await next(() => playWork(war), 3600)) return; if (!await next(() => playLater(war), 3200)) return;
  say('China hits back.'); if (!await next(() => hitBack(), 2800)) return; if (!await next(() => playLater(war), 3800)) return;
  stopDemo(); wipe(); say('Your turn. Drag between two islands.');
};

// ---------- the test on 2018 ----------

fetch('data/history.json').then(r => r.json()).then(h => {
  const rows = h.rows.filter(r => r.was > 6).sort((a, b) => b.size * b.was - a.size * a.was).slice(0, 11), X = v => v / 50 * 100, label = { C13T15: 'Clothes', C31T33: 'Toys, furniture', C27: 'Electrical', C26: 'Electronics', C28: 'Machines', C22: 'Plastics', C25: 'Metal goods', C20: 'Chemicals', C23: 'Glass, cement', C10T12: 'Food', C16: 'Wood', C17_18: 'Paper' };
  html($('past'), rows.map(r => `<div><span>${label[r.ind] || TRADES[r.ind]}</span><svg preserveAspectRatio="none" aria-label="${r.was}% in 2017, ${r.is}% in 2019, forecast ${r.said}%"><line x1="0" x2="100%" y1="12" y2="12" stroke="#cfc6ac"/><line x1="${X(r.is)}%" x2="${X(r.was)}%" y1="12" y2="12" stroke="${INK}" stroke-width="2.5"/><line x1="${X(r.was)}%" x2="${X(r.was)}%" y1="5" y2="19" stroke="${INK}" stroke-width="2.5"/><circle cx="${X(r.said)}%" cy="12" r="7.5" stroke="${WALL}" stroke-width="2.5"/><circle cx="${X(r.is)}%" cy="12" r="4" fill="${INK}" stroke="none"/></svg></div>`).join('') + '<div class="axis"><span></span><span><b>0%</b><b>25%</b><b>50%</b></span></div>');
});

const openSheet = titleSheet(chart, $('start'), tuck, () => { if (!demo) $('watch').click(); });
// A laptop has keys: 1, 2, 3 for the acts, H to hit back, F to follow a dollar, Escape to clear.
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || !$('start').hidden && !$('start').classList.contains('off') || /INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), b = { 1: $('acts').children[0], 2: $('acts').children[1], 3: $('acts').children[2], h: $('hit'), f: $('follow') }[k]; if (b && b.offsetParent) b.click(); if (k === 'escape') { if (!$('pick').hidden) $('shut').click(); else if (war) { stopDemo(); wipe(); } } });

Object.assign(window, { board: { chart, run, wipe, get war() { return war; }, get act() { return act; }, get ready() { return ready; } } });
