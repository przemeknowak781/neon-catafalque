"""Fit a constant-tempo beat grid to a recording.

  python grid.py in.wav [LOW_BPM HIGH_BPM]

Prints the tempo and the time of the first grid line: the pair that puts the
most low-band (35-110 Hz) onset energy on the beats over the whole file. A
track made against a clock locks to two decimals; one played by hand will
not, and nothing downstream of this should then be trusted.

The first grid line is a beat, not necessarily a bar line. Which beat starts
the bar is read from features: chroma and the bass change most on the
downbeat.
"""
import sys, numpy as np, soundfile as sf, scipy.signal as sg
y, sr = sf.read(sys.argv[1], always_2d=True); x = y.mean(axis=1)
lo, hi = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (80.0, 180.0)
hop = 128; fr = sr / hop
e = np.abs(sg.sosfiltfilt(sg.butter(4, [35, 110], btype='band', fs=sr, output='sos'), x))
e = sg.sosfiltfilt(sg.butter(2, 60, fs=sr, output='sos'), e)[::hop]
d = np.maximum(0, np.diff(e, prepend=e[0])); T = len(d); dur = len(x) / sr
def score(bpm, ph, w=0):
    idx = np.round((ph + np.arange(0, (dur - ph) * bpm / 60) * 60 / bpm) * fr).astype(int)
    idx = idx[(idx >= 0) & (idx < T)]
    return sum(d[np.clip(idx + k, 0, T - 1)].sum() for k in range(-w, w + 1))
best = max(((score(b, p), b, p) for b in np.arange(lo, hi, 0.05) for p in np.arange(0, 60 / b, 60 / b / 24)))
_, bpm, ph = best
best = max(((score(b, p, 1), b, p) for b in np.arange(bpm - 0.06, bpm + 0.06, 0.002) for p in np.arange(ph - 0.03, ph + 0.03, 0.001)))
print(f'bpm {best[1]:.3f}  first beat at {best[2]:.4f} s  ({dur:.2f} s, {dur * best[1] / 240:.2f} bars of four)')
