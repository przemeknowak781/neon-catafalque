"""Bar-synchronous features of a recording on a known tempo grid.

  python features.py in.wav BPM PHASE_SECONDS out.npz [BARS]

Prints the same global mix figures scripts/measureMix.mjs prints (one-pole
band split at 120 / 500 / 2000 / 6000 Hz on the mono sum), and saves per-bar
chroma, bass pitch class, level and per-sixteenth low-band onsets.
"""
import sys, numpy as np, librosa, soundfile as sf, scipy.signal as sg
path, bpm, ph, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
y, sr = sf.read(path, always_2d=True)
if y.shape[1] == 1: y = np.repeat(y, 2, axis=1)
bar = 240 / bpm
nb = int(sys.argv[5]) if len(sys.argv) > 5 else int((len(y)/sr - ph) / bar)
y = y[: int((ph + nb*bar) * sr) + 1]
L, R = y[:, 0], y[:, 1]; mid = (L+R)/2; side = (L-R)/2
db = lambda x: 20*np.log10(max(x, 1e-12))
peak = np.abs(mid).max(); rms = np.sqrt((mid**2).mean())
def onepole(x, fc):
    a = (1/sr) / (1/(2*np.pi*fc) + 1/sr)
    return sg.lfilter([a], [1, -(1-a)], x)
edges = [120, 500, 2000, 6000]
curves = [onepole(mid, f) for f in edges]
bands = [curves[0]] + [curves[i]-curves[i-1] for i in range(1, 4)] + [mid-curves[3]]
br = np.array([np.sqrt((b**2).mean()) for b in bands]); br /= br.sum()
win = int(sr*0.3); fr = [np.sqrt((mid[i:i+win]**2).mean()) for i in range(0, len(mid)-win, win)]
ld = np.array([db(f) for f in fr if f > 1e-4])
corr = (L*R).sum()/np.sqrt((L*L).sum()*(R*R).sum()); sratio = (side**2).sum()/((mid**2).sum()+(side**2).sum())
print(f'bars {nb}  peak {db(peak):.2f} dBFS  rms {db(rms):.2f} dBFS  crest {db(peak)-db(rms):.2f} dB  loudness spread {ld.std():.2f} dB')
print(f'stereo correlation {corr:.3f}  side energy {100*sratio:.1f}%')
try:
    # Integrated loudness to ITU-R BS.1770 (K-weighting, gating), and the
    # true peak as that standard estimates it, from the signal oversampled 4x.
    import pyloudnorm
    lufs = pyloudnorm.Meter(sr).integrated_loudness(y)
    tp = db(np.abs(sg.resample_poly(y, 4, 1, axis=0)).max())
    print(f'integrated loudness {lufs:.1f} LUFS  true peak {tp:.2f} dBTP  peak-to-loudness {tp-lufs:.1f} LU')
except ImportError:
    pass
print('band balance  ' + '  '.join(f'{lo}-{hi}Hz {100*v:.0f}%' for lo, hi, v in zip([0]+edges, edges+[20000], br)))
x = librosa.resample(mid.astype(np.float32), orig_sr=sr, target_sr=22050); s2 = 22050; hop = 256
C = np.abs(librosa.cqt(x, sr=s2, hop_length=hop, fmin=librosa.note_to_hz('C1'), n_bins=84, bins_per_octave=12, filter_scale=1.0))
xs = librosa.resample(side.astype(np.float32), orig_sr=sr, target_sr=22050)
Cs = np.abs(librosa.cqt(xs, sr=s2, hop_length=hop, fmin=librosa.note_to_hz('C1'), n_bins=84, bins_per_octave=12, filter_scale=1.0))
f = s2/hop
chroma = np.zeros((nb, 12)); chroma_side = np.zeros((nb, 12)); bass = np.zeros((nb, 12)); level = np.zeros(nb)
for b in range(nb):
    a, e = int((ph+b*bar)*f), int((ph+(b+1)*bar)*f)
    seg = C[:, a:e].mean(axis=1); segs = Cs[:, a:e].mean(axis=1)
    for k in range(24, 72): chroma[b, k % 12] += seg[k]
    for k in range(36, 72): chroma_side[b, k % 12] += segs[k]
    for k in range(0, 24): bass[b, k % 12] += seg[k] + 0.5*seg[k+12]
    i0, i1 = int((ph+b*bar)*sr), int((ph+(b+1)*bar)*sr)
    level[b] = db(np.sqrt((mid[i0:i1]**2).mean()))
sos = sg.butter(4, [40, 100], btype='band', fs=sr, output='sos'); e = np.abs(sg.sosfiltfilt(sos, mid))
e = sg.sosfiltfilt(sg.butter(2, 120, fs=sr, output='sos'), e); d = np.maximum(0, np.diff(e, prepend=e[0]))
step = bar/16
kick = np.array([d[max(0, int((ph+k*step)*sr)-int(0.02*sr)): int((ph+k*step)*sr)+int(0.03*sr)].max() for k in range(nb*16)])
np.savez(out, chroma=chroma, chroma_side=chroma_side, bass=bass, level=level, kick=kick, bands=br, rms=db(rms), side=sratio)
