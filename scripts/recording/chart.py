"""The chart of a recording on a known beat grid: bass, chords, drums, form.

  python chart.py in.wav BPM PHASE_SECONDS [side]

Per bar: the strongest low pitch on every sixteenth, the chord a triad
template picks for the bar and for each half, and the bar's level. Then how
strongly chroma and the bass change going into each sixteenth of the bar
(the bar line is where both peak), and the percussive onsets per sixteenth
in four bands. With `side`, the pitches come from left minus right, which
cancels whatever is in the centre (bass, kick, lead vocal) and leaves the
wide parts; the per-bar line is then the strongest pitch per sixteenth
between F5 and C6, and between B4 and E5.
"""
import sys, numpy as np, librosa, soundfile as sf
path, bpm, ph = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); side = 'side' in sys.argv[4:]
y0, sr0 = sf.read(path, always_2d=True)
if y0.shape[1] == 1: y0 = np.repeat(y0, 2, axis=1)
sig = (y0[:, 0] - y0[:, 1]) / 2 if side else y0.mean(axis=1)
sr = 22050; y = librosa.resample(sig.astype(np.float32), orig_sr=sr0, target_sr=sr)
yh, yp = librosa.effects.hpss(y, margin=(2.0, 2.0)); hop = 256; fr = sr / hop
C = np.abs(librosa.cqt(yh, sr=sr, hop_length=hop, fmin=librosa.note_to_hz('C1'), n_bins=84, bins_per_octave=12, filter_scale=1.0))
step = 60 / bpm / 4; ns = int((len(y) / sr - ph) / step); nb = ns // 16
S = np.stack([C[:, int(round((ph + k * step) * fr)): max(int(round((ph + k * step) * fr)) + 1, int(round((ph + (k + 1) * step) * fr)))].mean(axis=1) for k in range(ns)], axis=1)
names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; sym = ['C', 'c', 'D', 'd', 'E', 'F', 'f', 'G', 'g', 'A', 'a', 'B']
if side:
    print('side channel: strongest pitch per sixteenth, F5..C6 | B4..E5 (lowercase = sharp)')
    for b in range(nb):
        row = lambda lo, hi: ''.join(sym[(lo + S[lo:hi, k].argmax()) % 12] for k in range(b * 16, b * 16 + 16))
        print(f'{b + 1:3d}  {row(53, 61)} | {row(45, 53)}')
    sys.exit()
sal = np.stack([S[p] + 0.6 * S[p + 12] + 0.4 * S[p + 19] + 0.3 * S[p + 24] for p in range(24)])
lev = sal.max(axis=0); thr = np.median(lev) * 0.35; bass = sal.argmax(axis=0)
tm = np.array([[1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0]], float)
def chord(ch):
    best = (-9, '')
    for r in range(12):
        for q, nm in ((0, ''), (1, 'm')):
            t = np.roll(tm[q], r); s = (ch * t).sum() / np.linalg.norm(t) - 0.35 * (ch * (1 - t)).sum() / np.linalg.norm(1 - t)
            if s > best[0]: best = (s, names[r] + nm)
    return best[1]
def chroma(a, b):
    c = np.zeros(12)
    for k in range(12, 72): c[k % 12] += S[k, a:b].sum()
    return c / (np.linalg.norm(c) + 1e-9)
print('bar  time   bass per sixteenth (lowercase = sharp, . = quiet)  chord | per half   level')
for b in range(nb):
    line = ''.join(sym[bass[k] % 12] if lev[k] > thr else '.' for k in range(b * 16, b * 16 + 16))
    a = int((ph + b * 16 * step) * sr); z = int((ph + (b + 1) * 16 * step) * sr)
    print(f'{b + 1:3d} {ph + b * 16 * step:6.1f}  {line}  {chord(chroma(b * 16, b * 16 + 16)):4s}| {chord(chroma(b * 16, b * 16 + 8)):4s} {chord(chroma(b * 16 + 8, b * 16 + 16)):4s} {20 * np.log10(np.sqrt((y[a:z] ** 2).mean()) + 1e-9):6.1f}')
ch = np.stack([chroma(k, k + 1) for k in range(ns)], axis=1); nov = 1 - (ch[:, 1:] * ch[:, :-1]).sum(axis=0)
bn = np.stack([S[:29][np.arange(29) % 12 == p].sum(axis=0) for p in range(12)]).argmax(axis=0); nb_ = (bn[1:] != bn[:-1]).astype(float)
print('change going into each sixteenth of the bar (the bar line is where both peak):')
print('  chroma', ' '.join(f'{nov[np.arange(o, ns - 1, 16)].mean():.3f}' for o in [15] + list(range(15))))
print('  bass  ', ' '.join(f'{nb_[np.arange(o, ns - 1, 16)].mean():.3f}' for o in [15] + list(range(15))))
P = np.abs(librosa.stft(yp, n_fft=1024, hop_length=hop)); f = librosa.fft_frequencies(sr=sr, n_fft=1024)
print('percussive onsets per sixteenth, median over bars, each row scaled to its largest:')
for nm, lo, hi in (('30-120', 30, 120), ('150-400', 150, 400), ('1-4k', 1000, 4000), ('6-11k', 6000, 11000)):
    band = P[(f >= lo) & (f < hi)].sum(axis=0); d = np.maximum(0, np.diff(band, prepend=band[0]))
    v = np.array([d[max(0, int(round((ph + k * step) * fr)) - 2): int(round((ph + k * step) * fr)) + 3].max() for k in range(nb * 16)]).reshape(nb, 16)
    m = np.median(v, axis=0); print(f'  {nm:8s}', ' '.join(f'{x / (m.max() + 1e-12):4.2f}' for x in m))
