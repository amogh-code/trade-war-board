// The title sheet: what this is, in three small moving pictures cut from the chart itself.
const NS = 'http://www.w3.org/2000/svg';
const flat = l => l.reduce((s, v, i) => s + (i % 2 ? `,${v}` : `${i ? 'L' : 'M'}${v}`), '') + 'Z';

export function titleSheet(chart, el, moved, begin) {
  const isl = c => chart.map.islands[c];
  /** An island scaled to a width and centred on a point; `to` turns chart points into picture points. */
  const place = (c, cx, cy, wide) => { const [x0, y0, x1, y1] = isl(c).box, k = wide / (x1 - x0), x = cx - (x0 + x1) / 2 * k, y = cy - (y0 + y1) / 2 * k; return { d: isl(c).land.map(flat).join(''), at: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(4)})`, k, to: p => [p[0] * k + x, p[1] * k + y] }; };
  const land = (p, kind = '') => `<path class="land ${kind}" d="${p.d}" transform="${p.at}"/>`;
  const shelf = p => `<path class="shelf" d="${p.d}" transform="${p.at}" stroke-width="${20 / p.k}"/><path class="shelf two" d="${p.d}" transform="${p.at}" stroke-width="${9 / p.k}"/>`;
  const draw = (id, all, more) => { document.getElementById(id).innerHTML = `<svg xmlns="${NS}" viewBox="0 0 300 190" aria-hidden="true">${all.map(shelf).join('')}${all.map(p => land(p)).join('')}${more}</svg>`; };

  const us = place('USA', 82, 104, 132), cn = place('CHN', 224, 88, 116), line = 'M84 100Q150 22 222 88';
  draw('draw', [us, cn], `${land(us, 'wall')}${land(cn, 'aim')}<path class="line" pathLength="1" d="${line}"/><circle class="tip" r="9" style="offset-path:path('${line}')"/>`);

  const big = place('USA', 150, 108, 226), n = 150, seats = chart.berths(chart.index.get('USA'), n).slice(0, n);
  draw('pays', [big], seats.map((s, k) => { const [x, y] = big.to(s); return `<circle class="coin" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" style="--w:${(k / n * 1.7).toFixed(2)}s"/>`; }).join('') + '<text class="sum" x="150" y="122">96¢</text>');

  const from = place('CHN', 156, 72, 128), homes = [['MEX', 42, 128, 74], ['IND', 146, 158, 50], ['VNM', 256, 138, 32]].map(h => place(...h)), ends = [[42, 124], [142, 152], [254, 132]];
  const crates = [...Array(21).keys()].map(k => { const h = k % 3, x = 126 + (k * 37 % 60), y = 50 + (k * 23 % 36), [X, Y] = ends[h]; return `<rect class="crate" x="-4" y="-4" width="8" height="8" style="--x:${x}px;--y:${y}px;--X:${X + (k * 11 % 27 - 13) * [1, .7, .3][h]}px;--Y:${Y + (k * 17 % 23 - 11) * [.55, .9, 1.2][h]}px;--w:${(k * .11).toFixed(2)}s"/>`; }).join('');
  draw('work', [from, ...homes], homes.map(h => land(h, 'gain')).join('') + crates);

  const rest = [...document.querySelectorAll('.stage>header,.stage>footer,#ink,.down')];
  const open = () => { el.hidden = false; el.classList.remove('off'); rest.forEach(r => r.inert = true); el.focus({ preventScroll: true }); moved(); };
  const close = () => { if (el.classList.contains('off')) return; el.classList.add('off'); rest.forEach(r => r.inert = false); setTimeout(() => { if (el.classList.contains('off')) { el.hidden = true; moved(); } }, 700); };
  el.querySelector('#begin').onclick = close; el.querySelector('#show-me').onclick = () => { close(); setTimeout(begin, 500); };
  addEventListener('keydown', e => { if (!el.hidden && (e.key === 'Escape' || e.key === 'Enter' && e.target === el)) close(); });
  el.classList.add('live'); open(); return open;
}
