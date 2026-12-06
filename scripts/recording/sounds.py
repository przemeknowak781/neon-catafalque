"""What each sound of a mix measures like. Run on the recording and on a render; set them side by side.

  python sounds.py in.wav BPM PHASE_SECONDS KICK_BAR KICK_STEP GROOVE_BARS

KICK_BAR and KICK_STEP name a kick that sounds with as little under it as
possible. GROOVE_BARS is a comma list of full bars on one bass note with
drums (1-based). A render that goes through the tape stage is 45 ms late:
add 0.045 to its phase.

- kick: level below 250 Hz every 10 ms from its peak. Match the shape, not
  a decay time: a compressed kick stands at full level and then falls.
- bass, between the drum hits only (across them the kick's low end is
  counted as the bass's): its octave band against the whole mix, the sub
  and body bands against the octave, and how much lower it is just after a
  kick than later in the beat, which is the sidechain.
- hat: peaks above 13 kHz on the off-beat eighths, the odd sixteenths and
  the beats. If the off-beats do not stand clear of the odd sixteenths,
  there is no hat.
- snare: level by band in the 60 ms after beats two and four.
"""
import sys, numpy as np, soundfile as sf, scipy.signal as sg
path, bpm, ph, kb, ks = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
bars = [int(v) for v in sys.argv[6].split(',')]
y, sr = sf.read(path, always_2d=True); m = y.mean(axis=1); bar = 240 / bpm; step = bar / 16
T = lambda b, s: ph + (b - 1) * bar + s * step; db = lambda v: 20 * np.log10(v + 1e-9)
def bp(lo, hi): return sg.sosfiltfilt(sg.butter(4, [lo, min(hi, sr / 2 - 500)], btype='band', fs=sr, output='sos'), m)
low = np.abs(sg.hilbert(sg.sosfiltfilt(sg.butter(4, 250, fs=sr, output='sos'), m)))
a = int(T(kb, ks) * sr); pk = a - int(0.02 * sr) + low[a - int(0.02 * sr): a + int(0.04 * sr)].argmax()
r = np.array([db(low[pk + int(i * 0.01 * sr) - 100: pk + int(i * 0.01 * sr) + 100].mean()) for i in range(0, 11)]); r -= r[0]
print('kick below 250 Hz, dB every 10 ms from its peak: ' + ' '.join(f'{v:4.0f}' for v in r))
def rms(x, wins): return db(np.sqrt(np.mean([np.mean(x[int(T(b, s0) * sr): int(T(b, s1) * sr)] ** 2) for b in bars for s0, s1 in wins])))
after = [(0.3, 1.3), (8.3, 9.3)]; later = [(2.3, 3.7), (6.5, 7.8), (10.3, 11.7)]
f0 = None; X = np.abs(np.fft.rfft(m[int(T(bars[0], 6.5) * sr): int(T(bars[0], 11.5) * sr)], 1 << 17)); f = np.fft.rfftfreq(1 << 17, 1 / sr)
sel = (f > 60) & (f < 140); f0 = f[sel][X[sel].argmax()]
octave, sub, body = bp(f0 * 0.9, f0 * 1.1), bp(f0 * 0.45, f0 * 0.55), bp(f0 * 1.4, f0 * 2.8)
full = rms(m, [(0, 16)])
print(f'bass (octave partial at {f0:.0f} Hz), between hits: octave {rms(octave, later) - full:+.1f} dB re whole mix; sub {rms(sub, later) - rms(octave, later):+.1f} and body {rms(body, later) - rms(octave, later):+.1f} dB re octave; {rms(octave, later) - rms(octave, after):.1f} dB lower just after a kick')
e = sg.sosfiltfilt(sg.butter(2, 300, fs=sr, output='sos'), np.abs(sg.hilbert(bp(13000, 18000))))
pkv = lambda b, k: db(e[int(T(b, k) * sr) - int(0.01 * sr): int(T(b, k) * sr) + int(0.03 * sr)].max())
g = lambda ks_: np.median([pkv(b, k) for b in bars for k in ks_])
print(f'hat, above 13 kHz: off-beat eighths {g((2, 6, 10, 14)):.1f} dB, odd sixteenths {g((1, 3, 7, 9, 11, 15)):.1f}, on the beat {g((0, 4, 8, 12)):.1f}')
print('snare, 60 ms after beats two and four: ' + '  '.join(f'{lo}-{hi} {np.median([db(np.abs(bp(lo, hi)[int(T(b, k) * sr): int((T(b, k) + 0.06) * sr)]).mean()) for b in bars for k in (4, 12)]):.1f}' for lo, hi in ((120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000))))
