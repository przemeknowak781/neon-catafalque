"""Compare separated stems of a recording with the same parts rendered alone.

  python -I stems.py STEMS_DIR RENDER_DIR BPM PHASE_RECORDING PHASE_RENDER [BLOCK_BARS]

STEMS_DIR holds vocals.wav, other.wav, bass.wav and drums.wav as Demucs
(htdemucs) writes them. RENDER_DIR holds files of the same names, each the
tracks that stand for that stem rendered alone (npm run mix -- OUT --builtin
NAME --bars 0 --only TRACKS, after the bundle is rebuilt). Prints, per block
of bars, the level of each stem against its render, and for the whole song
the balance over five bands and the share of side energy: which part plays
where, how loud, how bright and how wide.
"""
import sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

stems, renders, bpm, ph_a, ph_b = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
block = int(sys.argv[6]) if len(sys.argv) > 6 else 4
bar = 4 * 60 / bpm
BANDS = [(40, 150), (150, 500), (500, 2000), (2000, 6000), (6000, 16000)]

def load(path, phase):
    x, sr = sf.read(path, always_2d=True)
    return x[int(phase * sr):], sr

def db(x):
    return 10 * np.log10((x ** 2).mean() + 1e-12) if len(x) else -120.0

def bands(x, sr):
    mono = x.mean(axis=1)
    return ' '.join(f'{db(sosfilt(butter(4, [lo, hi], btype="band", fs=sr, output="sos"), mono)):6.1f}' for lo, hi in BANDS)

def side(x):
    m, s = (x[:, 0] + x[:, -1]) / 2, (x[:, 0] - x[:, -1]) / 2
    return 100 * (s ** 2).sum() / ((m ** 2).sum() + (s ** 2).sum() + 1e-12)

for name in ['vocals', 'other', 'bass', 'drums']:
    a, sr = load(f'{stems}/{name}.wav', ph_a)
    b, sr_b = load(f'{renders}/{name}.wav', ph_b)
    bars = int(min(len(a) / sr, len(b) / sr_b) / bar)
    print(f'== {name}: whole {db(a):.1f} / {db(b):.1f} dB   side {side(a):.1f}% / {side(b):.1f}%')
    print(f'   bands {" ".join(f"{lo}-{hi}" for lo, hi in BANDS)} Hz:  stem [{bands(a, sr)}]  render [{bands(b, sr_b)}]')
    row = []
    for first in range(0, bars, block):
        la = db(a[int(first * bar * sr):int((first + block) * bar * sr)])
        lb = db(b[int(first * bar * sr_b):int((first + block) * bar * sr_b)])
        flag = '' if abs(la - lb) < 3 or max(la, lb) < -45 else '*'
        row.append(f'{first + 1}:{la:.0f}/{lb:.0f}{flag}')
    print('   per block, stem/render (* = 3 dB or more apart): ' + ' '.join(row))
