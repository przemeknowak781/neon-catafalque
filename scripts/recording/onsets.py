"""When each pitch is struck, to a few milliseconds.

  python onsets.py in.wav BPM PHASE_SECONDS FIRST_BAR BARS NOTE [NOTE ...] [mid|side]

For every note named (E5, A4, G#5 ...): its level in 32 ms columns, four to
a sixteenth, and the times of its onsets in sixteenths from the first bar
line. A chart read at a sixteenth's resolution cannot tell a held note from
one re-struck every beat with a long tail; this can. Use it on a passage
where the part plays alone.
"""
import sys, numpy as np, librosa, soundfile as sf, scipy.signal as sg
path, bpm, ph, bar0, nb = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
notes = [a for a in sys.argv[6:] if a not in ('mid', 'side')]; chan = 'side' if 'side' in sys.argv[6:] else 'mid'
y, sr0 = sf.read(path, always_2d=True); sig = (y[:, 0] + y[:, -1]) / 2 if chan == 'mid' else (y[:, 0] - y[:, -1]) / 2
bar = 240 / bpm; step = bar / 16; t0 = ph + (bar0 - 1) * bar
sr = 22050; x = librosa.resample(sig[int((t0 - 0.5) * sr0): int((t0 + nb * bar + 0.5) * sr0)].astype(np.float32), orig_sr=sr0, target_sr=sr); hop = 32; fr = sr / hop
C = np.abs(librosa.cqt(x, sr=sr, hop_length=hop, fmin=librosa.note_to_hz('C2'), n_bins=36 * 6, bins_per_octave=36, filter_scale=0.5))
print(f'{chan}, bars {bar0}-{bar0 + nb - 1}: four columns per sixteenth; | = beat')
for note in notes:
    b = (librosa.note_to_midi(note) - 36) * 3 + 1; r = C[b - 1: b + 2].max(axis=0); top = np.percentile(r, 99.5) + 1e-9; out = ''
    for k in range(nb * 64):
        v = r[int((0.5 + k * step / 4) * fr): int((0.5 + (k + 1) * step / 4) * fr)].mean() / top
        out += ('|' if k % 16 == 0 else '') + (' ' if v < 0.12 else '.' if v < 0.25 else ':' if v < 0.45 else 'o' if v < 0.7 else '#')
    e = sg.sosfiltfilt(sg.butter(2, 25, fs=fr, output='sos'), r); d = np.maximum(0, np.diff(e, prepend=e[0]))
    pk, _ = sg.find_peaks(d, height=d.max() * 0.25, distance=int(0.09 * fr))
    print(f'{note:4s}{out}'); print('     onsets, in sixteenths:', ' '.join(f'{(p / fr - 0.5) / step:.1f}' for p in pk))
