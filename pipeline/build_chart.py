"""Draws the chart: every economy as an island in its real outline, sized by its goods trade.

    python3 pipeline/build_chart.py path/to/ne_10m_admin_0_countries_ind.shp data/world-2022.bin.gz data/chart.json

Outlines: Natural Earth 1:10m, public domain, in the edition that follows the Government of India's boundaries.
Islands start where the country is on a world map, then push each other apart until all float free.
Two charts are made: a wide one for desktops and a tall one for phones.
"""
import gzip, json, math, struct, sys
import numpy as np, shapefile
from shapely.geometry import shape, Polygon, MultiPolygon, Point, box
from shapely.affinity import translate, scale
from shapely.ops import unary_union

shp, table, dst = sys.argv[1:4]
raw = gzip.open(table).read(); n = struct.unpack('<I', raw[:4])[0]; meta = json.loads(raw[4:4 + n])
N, J = len(meta['econ']), len(meta['ind'])
q = np.frombuffer(raw[4 + n:], '<u2', N * J * N * 2).reshape(2, N, J, N)
v = np.where(q > 0, np.exp(meta['lo'] + (q - 1.) * (meta['hi'] - meta['lo']) / 65534), 0).sum(0)
goods = [i for i, k in enumerate(meta['ind']) if k[0] in 'ABC']
flow = v[:, goods].sum(1); np.fill_diagonal(flow, 0)
trade = flow.sum(0) + flow.sum(1)

shapes = {}
for r in shapefile.Reader(shp, encoding='utf-8').iterShapeRecords():
    code = r.record['ADM0_A3']
    if code in meta['econ']: shapes[code] = shape(r.shape.__geo_interface__)
print('missing', [c for c in meta['econ'] if c not in shapes])

def outline(code):
    g = shapes[code]; parts = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
    if code == 'RUS': parts = [translate(p, 360) if p.centroid.x < 0 else p for p in parts]
    parts.sort(key=lambda p: -p.area); main = max(parts, key=lambda p: p.area * math.cos(math.radians(p.centroid.y)))
    if code == 'USA': main = max((p for p in parts if p.centroid.y < 50), key=lambda p: p.area)
    keep = [main]
    for p in parts:
        if p is main or code == 'USA' and p.centroid.y > 50 or code in ('NOR', 'RUS') and p.centroid.y > 72: continue
        if p.area > main.area * .012 and p.distance(main) < 11: keep.append(p)
    c = MultiPolygon([Polygon(p.exterior) for p in keep]); lat = c.centroid.y
    return scale(translate(c, -c.centroid.x, -lat), math.cos(math.radians(lat)), -1, origin=(0, 0)), (main.centroid.x, main.centroid.y)

def rest():      # everyone the table does not name: an unsurveyed coast
    p = [(math.cos(a) * r, math.sin(a) * r * .72) for i in range(90) for a in [i / 90 * math.tau] for r in [1 + .13 * math.sin(3 * a + 1) + .08 * math.sin(7 * a) + .05 * math.sin(13 * a + 2)]]
    return MultiPolygon([Polygon(p)]), (-32, -30)

isl = {c: (rest() if c == 'ROW' else outline(c)) for c in meta['econ']}
MOVE = {'USA': (-98, 36), 'CAN': (-98, 62), 'RUS': (75, 62), 'NOR': (4, 66), 'NZL': (165, -38), 'AUS': (135, -26), 'CHN': (108, 38), 'IRL': (-22, 54), 'PRT': (-24, 38), 'ISL': (-32, 68), 'GBR': (-8, 58), 'HKG': (128, 20), 'LAO': (112, 20)}

def walls(g):    # the line a customs barrier is drawn on, a little way out to sea
    b = g.buffer(5.5, 6).simplify(.4); return list(b.geoms) if b.geom_type == 'MultiPolygon' else [b]

def lay(W, H, fill, gap, least, seed_y):
    total = sum(trade); room = W * H * fill; geo, want, pos = [], [], []
    for i, c in enumerate(meta['econ']):
        g, (lon, lat) = isl[c]; lon, lat = MOVE.get(c, (lon, lat))
        s = math.sqrt(max(least, room * trade[i] / total) / g.area); g = scale(g, s, s, origin=(0, 0)); r = math.sqrt(g.area)
        parts = [p.simplify(max(.35, r * .009)) for p in g.geoms if p.area > .8]
        g = MultiPolygon([p for p in parts if p.geom_type == 'Polygon'] or [max(g.geoms, key=lambda p: p.area)])
        geo.append(g); y = math.log(math.tan(math.pi / 4 + math.radians(max(-45, min(68, lat))) / 2))
        want.append((W * (.06 + .88 * (lon + 125) / 290), H * (seed_y[0] + seed_y[1] * (1.6 - y) / 2.5)))
    want = np.array(want); pos = want.copy(); hull = [g.buffer(gap / 2, 4).simplify(1) for g in geo]; bnd = np.array([g.bounds for g in geo]); w = np.array([g.area for g in geo])
    for it in range(900):
        pull = .02 * max(0, 1 - it / 600); step = (want - pos) * pull
        here = [translate(h, *p) for h, p in zip(hull, pos)]; b = np.array([h.bounds for h in here]); hits = 0
        for a in range(N):
            for z in np.where((b[a + 1:, 0] < b[a, 2]) & (b[a + 1:, 2] > b[a, 0]) & (b[a + 1:, 1] < b[a, 3]) & (b[a + 1:, 3] > b[a, 1]))[0] + a + 1:
                x = here[a].intersection(here[z])
                if x.is_empty: continue
                hits += 1; d = pos[z] - pos[a]; d = d / (np.hypot(*d) + 1e-6)
                if x.area > 0:
                    xb = x.bounds; ext = np.array([xb[2] - xb[0], xb[3] - xb[1]]) + .3; side = 0 if ext[0] < ext[1] else 1
                    e = np.zeros(2); e[side] = np.sign(d[side]) or 1; d = .5 * d + .5 * e; m = min(ext) * .55
                    k = w[z] / (w[a] + w[z]); step[a] -= d * m * k; step[z] += d * m * (1 - k)
        pos += step
        for i in range(N):
            pos[i, 0] = min(max(pos[i, 0], 6 - bnd[i, 0]), W - 6 - bnd[i, 2]); pos[i, 1] = min(max(pos[i, 1], 6 - bnd[i, 1]), H - 6 - bnd[i, 3])
        if it > 600 and not hits: break
    print(W, H, 'rounds', it, 'touching', hits)
    out = {}
    for i, c in enumerate(meta['econ']):
        g = translate(geo[i], *pos[i]); big = max(g.geoms, key=lambda p: p.area); at = big.representative_point() if not big.contains(big.centroid) else big.centroid
        out[c] = {'at': [round(at.x, 1), round(at.y, 1)], 'r': round(math.sqrt(g.area / math.pi), 1), 'box': [round(x, 1) for x in g.bounds],
                  'land': [[round(x, 1) for p in list(poly.exterior.coords)[:-1] for x in p] for poly in g.geoms],
                  'wall': [[round(x, 1) for p in list(poly.exterior.coords)[:-1] for x in p] for poly in walls(g)]}
    return {'w': W, 'h': H, 'islands': out}

charts = {'wide': lay(1600, 860, .30, 13, 95, (.02, .96)), 'tall': lay(900, 1250, .30, 13, 110, (.02, .96))}
json.dump({**charts, 'trade': {c: round(float(t) / 1e3, 1) for c, t in zip(meta['econ'], trade)}}, open(dst, 'w'), separators=(',', ':'))
import os; print(os.path.getsize(dst))
from PIL import Image, ImageDraw
for k, c in charts.items():
    im = Image.new('RGB', (c['w'], c['h']), '#dcebf2'); d = ImageDraw.Draw(im)
    for code, i in c['islands'].items():
        for p in i['land']:
            if len(p) > 5: d.polygon(p, fill='#efdda5', outline='#333')
        d.text(i['at'], code, fill='#000')
    im.save(f'/tmp/{k}.png')
