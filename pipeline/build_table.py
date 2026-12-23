"""Turns one year of the OECD ICIO table (small version) into the compact file the board loads.

    python3 pipeline/build_table.py path/to/2022_SML.csv data/world-2022.bin.gz

What is kept, for N economies and J industries, in millions of US dollars:
  M[n][j][i]  what economy n's industries buy of product j from economy i
  F[n][j][i]  what economy n's final buyers (homes, government, investment) buy of product j from i
  Z[n][j][k]  what economy n's industry k buys of product j, from everywhere
Industries' own value added is whatever is left of output after Z.

Stock changes are dropped (a table cannot have a factory selling a negative number of cars),
and output is then solved again so that the table still balances exactly.
"""
import gzip, json, struct, sys
import numpy as np

src, dst = sys.argv[1:3]
with open(src) as f:
    head = f.readline().strip().split(',')
    rows, vals = [], []
    for line in f:
        name, rest = line.split(',', 1)
        rows.append(name)
        vals.append(np.fromstring(rest, sep=','))
T = np.array(vals)
econ = []
for c in head[1:]:
    e = c.split('_', 1)[0]
    if e not in econ and e != 'OUT': econ.append(e)
ind = [c.split('_', 1)[1] for c in head[1:] if c.startswith(econ[0] + '_')]
final = ind[-6:]; ind = ind[:-6]
N, J = len(econ), len(ind); NJ = N * J
assert rows[:NJ] == [f'{e}_{j}' for e in econ for j in ind]
assert final == ['HFCE', 'NPISH', 'GGFC', 'GFCF', 'INVNT', 'DPABR'], final
Zfull = np.clip(T[:NJ, :NJ], 0, None)
Y = T[rows.index('OUT'), :NJ]
Fall = T[:NJ, NJ:NJ + N * 6].reshape(NJ, N, 6)
keep = [0, 1, 2, 3, 5]
Ffull = np.clip(Fall[:, :, keep].sum(2), 0, None)
A = np.divide(Zfull, Y, out=np.zeros_like(Zfull), where=Y > 0)
over = A.sum(0) > 0.98
A[:, over] *= 0.98 / A.sum(0)[over]
Y2 = np.linalg.solve(np.eye(NJ) - A, Ffull.sum(1))
print('output moved by', abs(Y2.sum() / Y.sum() - 1), 'min', Y2.min(), 'inputs capped in', over.sum())
Z2 = A * Y2
Z4 = Z2.reshape(N, J, N, J)
M = Z4.sum(3).transpose(2, 1, 0)                      # n j i
F = Ffull.reshape(N, J, N).transpose(2, 1, 0)
Z = Z4.sum(0).transpose(1, 0, 2)                      # n j k
assert np.allclose(M.sum(2), Z.sum(2))

FLOOR = 0.05
LO, HI = np.log(FLOOR), np.log(4e7)
def pack(a):
    q = np.zeros(a.shape, np.uint16)
    on = a >= FLOOR
    q[on] = 1 + np.round((np.log(a[on]) - LO) / (HI - LO) * 65534).astype(np.uint16)
    return q
blocks = b''.join(pack(a).astype('<u2').tobytes() for a in (M, F, Z))
meta = json.dumps({'year': int(src.split('/')[-1][:4]), 'econ': econ, 'ind': ind, 'lo': LO, 'hi': HI}).encode()
meta += b' ' * (-(len(meta) + 4) % 4)
with gzip.GzipFile(dst, 'wb', 9, mtime=0) as g:
    g.write(struct.pack('<I', len(meta)) + meta + blocks)
import os
goods = [i for i, j in enumerate(ind) if j[0] in 'ABC']
off = 1 - np.eye(N)
print(dst, os.path.getsize(dst), 'bytes', N, J, 'world output tn', Y2.sum() / 1e6, 'goods trade tn', ((M + F)[:, goods].sum(1) * off).sum() / 1e6)
