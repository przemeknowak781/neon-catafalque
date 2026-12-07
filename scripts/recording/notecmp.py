"""Compare two note transcriptions made by notes.py: a stem and its rendered part.

  python -I notecmp.py STEM.npz RENDER.npz [-v BAR,BAR,...] [-b BLOCK_BARS]

Per block: of the (pitch, sixteenth) cells the stem sounds, the share the
render also sounds (recall); of the render's cells, the share the stem has
(precision). Both transcriptions come from the same model, so what it
mishears it mishears on both sides. -v lists the notes of both for a bar.
"""
import sys
import numpy as np
a, b = np.load(sys.argv[1]), np.load(sys.argv[2])
block = int(sys.argv[sys.argv.index('-b') + 1]) if '-b' in sys.argv else 4
names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
six = None
n = min(a['roll'].shape[1], b['roll'].shape[1]) // 16
A, B = a['roll'][:, :n * 16] > 0, b['roll'][:, :n * 16] > 0
def prf(x, y):
    tp = (x & y).sum(); return (tp / max(1, y.sum()), tp / max(1, x.sum()), x.sum(), y.sum())
p, r, na, nb = prf(A, B)
print(f'whole: stem cells {na}, render cells {nb}, recall {r:.2f}, precision {p:.2f}')
# octave-blind
fold = lambda M: np.stack([M[pc::12].any(axis=0) for pc in range(12)])
p, r, _, _ = prf(fold(A), fold(B)); print(f'octave-blind: recall {r:.2f}, precision {p:.2f}')
row = []
for first in range(0, n, block):
    x, y = A[:, first * 16:(first + block) * 16], B[:, first * 16:(first + block) * 16]
    if x.sum() < 8 and y.sum() < 8: continue
    p, r, _, _ = prf(x, y); row.append(f'{first + 1}:{r:.2f}/{p:.2f}')
print('per block, recall/precision: ' + ' '.join(row))
def listing(z, bar, sixteenth):
    out = []
    for s, e, pch, amp in z['notes']:
        k = int(round(s / sixteenth))
        if bar * 16 <= k < (bar + 1) * 16:
            out.append(f'{k - bar * 16}:{names[int(pch) % 12]}{int(pch) // 12 - 1}({max(1, int(round((e - s) / sixteenth)))}){"" if amp > 0.35 else "?"}')
    return ' '.join(out)
if '-v' in sys.argv:
    bpm = float(sys.argv[sys.argv.index('-bpm') + 1]) if '-bpm' in sys.argv else 136.0
    sixteenth = 60 / bpm / 4
    for bar in [int(v) - 1 for v in sys.argv[sys.argv.index('-v') + 1].split(',')]:
        print(f'bar {bar + 1}\n   stem   {listing(a, bar, sixteenth)}\n   render {listing(b, bar, sixteenth)}')
