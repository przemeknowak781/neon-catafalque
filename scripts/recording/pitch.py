"""Pitch content of a stem against the same part rendered alone, bar by bar."""
import sys, numpy as np, librosa
stem, render, bpm, ph_a, ph_b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
lo = sys.argv[6] if len(sys.argv) > 6 else 'C2'
bar = 240 / bpm; six = bar / 16; sr = 22050; hop = 256
names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
base = librosa.note_to_midi(lo); NB = 60
def roll(path, ph, tuning):
    y, _ = librosa.load(path, sr=sr, mono=True, offset=ph)
    C = np.abs(librosa.cqt(y, sr=sr, hop_length=hop, fmin=librosa.note_to_hz(lo), n_bins=NB*3, bins_per_octave=36, tuning=tuning))
    C = C.reshape(NB, 3, -1).sum(axis=1); fr = sr / hop
    n = int(C.shape[1] / fr / six)
    return np.stack([C[:, int(k*six*fr):max(int(k*six*fr)+1, int((k+1)*six*fr))].mean(axis=1) for k in range(n)], axis=1)
A = roll(stem, ph_a, 0.06); B = roll(render, ph_b, 0.0)
n = min(A.shape[1], B.shape[1]) // 16
def nm(i): return f'{names[(base+i)%12]}{(base+i)//12-1}'
def tops(M, k=4):
    v = M.sum(axis=1); idx = [i for i in np.argsort(-v)[:k] if v[i] > 0.25 * v.max()]
    return ' '.join(nm(i) for i in sorted(idx))
rows = []
for b in range(n):
    a = A[:, b*16:(b+1)*16]; r = B[:, b*16:(b+1)*16]
    la, lr = 20*np.log10(a.mean()+1e-9), 20*np.log10(r.mean()+1e-9)
    if la < 20*np.log10(A.mean()) - 18 and lr < 20*np.log10(B.mean()) - 18: rows.append((b, None, a, r)); continue
    # pitch-wise cosine per sixteenth, averaged; and chroma cosine (octave-blind)
    cos = np.mean([np.dot(a[:, k], r[:, k]) / (np.linalg.norm(a[:, k]) * np.linalg.norm(r[:, k]) + 1e-12) for k in range(16)])
    rows.append((b, cos, a, r))
vals = [c for _, c, _, _ in rows if c is not None]
print(f'bars with sound {len(vals)}   pitch cosine per sixteenth: median {np.median(vals):.2f}   bars under 0.5: {sum(v < 0.5 for v in vals)}')
print('per four bars: ' + ' '.join(f'{b+1}:{np.mean([c for bb, c, _, _ in rows[b:b+4] if c is not None]):.2f}' for b in range(0, n, 4) if any(c is not None for _, c, _, _ in rows[b:b+4])))
if '-v' in sys.argv:
    want = [int(x) for x in sys.argv[sys.argv.index('-v')+1].split(',')]
    for b in want:
        _, c, a, r = rows[b-1]
        print(f'bar {b}  cosine {c if c is None else round(float(c),2)}')
        for q in range(4):
            print(f'   beat {q+1}: stem [{tops(a[:, q*4:q*4+4])}]   render [{tops(r[:, q*4:q*4+4])}]')
