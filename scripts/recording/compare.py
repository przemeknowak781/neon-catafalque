"""Compare two feature files from features.py: reference first, render second."""
import sys, numpy as np
a, b = np.load(sys.argv[1]), np.load(sys.argv[2])
n = min(len(a['level']), len(b['level']))
cos = lambda x, y: float((x*y).sum() / (np.linalg.norm(x)*np.linalg.norm(y) + 1e-12))
ch = np.array([cos(a['chroma'][i], b['chroma'][i]) for i in range(n)])
cs = np.array([cos(a['chroma_side'][i], b['chroma_side'][i]) for i in range(n)])
bs = (a['bass'][:n].argmax(axis=1) == b['bass'][:n].argmax(axis=1))
quiet = (a['level'][:n] < a['level'][:n].max() - 25)
ka = a['kick'][:n*16].reshape(n, 16); kb = b['kick'][:n*16].reshape(n, 16)
ko = np.array([cos(ka[i], kb[i]) for i in range(n)])
la, lb = a['level'][:n], b['level'][:n]
print(f'bars compared                       {n}')
print(f'chroma, mid, cosine per bar          median {np.median(ch):.3f}   10th percentile {np.percentile(ch, 10):.3f}   bars under 0.8: {int((ch < 0.8).sum())}')
print(f'chroma, side, cosine per bar         median {np.median(cs):.3f}   10th percentile {np.percentile(cs, 10):.3f}')
print(f'bass pitch class agrees              {100*bs.mean():.1f}% of bars   ({100*bs[~quiet].mean():.1f}% of bars that are not near-silent)')
print(f'low-band onset pattern, cosine/bar   median {np.median(ko):.3f}')
# Silent bars are a noise floor against digital silence: they would decide the figure.
loud = (la > la.max() - 25) & (lb > lb.max() - 25)
print(f'level curve (dB per bar, {int(loud.sum())} bars that are not silent)   correlation {np.corrcoef(la[loud], lb[loud])[0,1]:.3f}   mean offset {np.mean(lb[loud]-la[loud]):+.1f} dB')
print('band balance  reference ' + ' '.join(f'{100*v:3.0f}%' for v in a['bands']) + '   render ' + ' '.join(f'{100*v:3.0f}%' for v in b['bands']))
print(f'side energy   reference {100*float(a["side"]):.1f}%   render {100*float(b["side"]):.1f}%')
if '-v' in sys.argv:
    names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
    for i in range(n):
        flag = '' if ch[i] >= 0.8 and bs[i] else '  <<'
        print(f'{i+1:3d} chroma {ch[i]:.2f} side {cs[i]:.2f} bass {names[a["bass"][i].argmax()]:2s}/{names[b["bass"][i].argmax()]:2s} level {la[i]:6.1f}/{lb[i]:6.1f}{flag}')
