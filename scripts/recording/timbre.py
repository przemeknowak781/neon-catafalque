"""What a part's sound is made of, in a stem and in its render, side by side.

  python -I timbre.py STEM.wav RENDER.wav BPM PHASE_STEM PHASE_RENDER SPAN [SPAN ...]

A SPAN is BAR.STEP-BAR.STEP (1-based bars, sixteenths from 0), a stretch
where the part holds one note or plays alone: 1.00-2.00 is the whole first
bar. For each span and each file it prints

- level, and the share of it that is side (width);
- the spectrum in octave bands from 62 Hz to 16 kHz, in dB against the
  loudest band: which way the filter and the waveform have to move;
- the partials of the lowest strong pitch, in dB against the strongest:
  a saw falls 6 dB per octave with every partial present, a square or a
  triangle has only the odd ones, a closed filter takes the upper ones away;
- the level in the first sixteenths of the span against its middle: the
  front of the envelope;
- how far the level and the brightness (spectral centroid) wander between
  2 and 12 Hz within the span: tremolo, vibrato, a chorus or a moving filter;
- how noisy the top is (flatness above 6 kHz: 1 is noise, 0 is partials).

Set the two columns side by side and change one thing in the patch at a time.
"""
import sys
import numpy as np
import soundfile as sf

stem, render, bpm, ph_a, ph_b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
spans = sys.argv[6:]
bar = 240 / bpm
EDGES = [44, 88, 177, 354, 707, 1414, 2828, 5657, 11314, 16000]
db = lambda v: 10 * np.log10(v + 1e-14)

def at(text):
    b, s = text.split('.')
    return (int(b) - 1) * bar + int(s) * bar / 16

def describe(path, phase, span):
    y, sr = sf.read(path, always_2d=True)
    a, e = (int((phase + at(t)) * sr) for t in span.split('-'))
    seg = y[a:e]
    mid, side = seg.mean(axis=1), (seg[:, 0] - seg[:, -1]) / 2
    n = 1 << int(np.ceil(np.log2(len(mid))))
    spec = np.abs(np.fft.rfft(mid * np.hanning(len(mid)), n)) ** 2
    f = np.fft.rfftfreq(n, 1 / sr)
    octaves = np.array([spec[(f >= lo) & (f < hi)].sum() for lo, hi in zip(EDGES[:-1], EDGES[1:])])
    # the lowest peak within 18 dB of the strongest, between 50 and 1500 Hz
    sel = (f > 50) & (f < 1500)
    smooth = np.convolve(spec, np.ones(5) / 5, mode='same')
    peak = smooth[sel].max()
    idx = np.where(sel & (smooth > peak * 10 ** -1.8))[0]
    f0 = f[idx[0] + np.argmax(smooth[idx[0]: idx[0] + int(12 * n / sr) + 1])]
    partials = []
    for k in range(1, 13):
        w = (f > k * f0 * 0.97) & (f < k * f0 * 1.03)
        partials.append(spec[w].max() if w.any() and k * f0 < sr / 2 else 0)
    partials = db(np.array(partials)); partials -= partials.max()
    hop = int(sr / 200)
    frames = len(mid) // hop
    level = np.array([np.mean(mid[i * hop:(i + 1) * hop] ** 2) for i in range(frames)])
    six = int(bar / 16 * 200)
    front = [db(level[i * six // 2:(i + 1) * six // 2].mean()) for i in range(4)]
    body = db(level[frames // 3: 2 * frames // 3].mean())
    cent = []
    for i in range(0, len(mid) - 2048, hop):
        s = np.abs(np.fft.rfft(mid[i:i + 2048] * np.hanning(2048))) ** 2
        cent.append((np.fft.rfftfreq(2048, 1 / sr) * s).sum() / (s.sum() + 1e-14))
    def wander(x):
        x = np.asarray(x, float)
        if len(x) < 64: return 0.0
        x = x / (x.mean() + 1e-14) - 1
        s = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
        fx = np.fft.rfftfreq(len(x), 1 / 200)
        return float(np.sqrt(s[(fx >= 2) & (fx <= 12)].sum() / (s[1:].sum() + 1e-14)))
    top = spec[(f >= 6000) & (f < 16000)]
    flat = float(np.exp(np.mean(np.log(top + 1e-20))) / (top.mean() + 1e-20))
    return dict(level=db(np.mean(mid ** 2) + np.mean(side ** 2)), side=100 * np.mean(side ** 2) / (np.mean(mid ** 2) + np.mean(side ** 2) + 1e-14),
                octaves=db(octaves) - db(octaves).max(), f0=f0, partials=partials, front=np.array(front) - body,
                amp=wander(np.sqrt(level)), bright=wander(cent), cent=float(np.mean(cent)), flat=flat)

for span in spans:
    print(f'== {span}')
    for name, path, phase in (('stem  ', stem, ph_a), ('render', render, ph_b)):
        d = describe(path, phase, span)
        print(f"{name} level {d['level']:6.1f} dB  side {d['side']:3.0f}%  centroid {d['cent']:5.0f} Hz  wander level {d['amp']:.2f} brightness {d['bright']:.2f}  top flatness {d['flat']:.2f}")
        print('       octaves 62..11k: ' + ' '.join(f'{v:5.1f}' for v in d['octaves']))
        print(f"       partials of {d['f0']:6.1f} Hz: " + ' '.join(f'{v:4.0f}' for v in d['partials']))
        print('       front, eighth-sixteenths against the body: ' + ' '.join(f'{v:5.1f}' for v in d['front']))
