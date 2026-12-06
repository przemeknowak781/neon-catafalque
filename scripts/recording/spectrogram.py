"""A constant-Q spectrogram of some bars with the beat grid drawn on it.

  python spectrogram.py in.wav BPM PHASE_SECONDS mid|side FIRST_BAR BARS out.png [LOWEST_NOTE OCTAVES]

Look at it. A voice shows as curved, wavering lines; a synth as straight ones.
"""
import sys, numpy as np, librosa, soundfile as sf
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
bpm, ph = float(sys.argv[2]), float(sys.argv[3])
y, sr0 = sf.read(sys.argv[1]); chan = sys.argv[4]; bar0 = int(sys.argv[5]); nb = int(sys.argv[6]); out = sys.argv[7]
fmin_note = sys.argv[8] if len(sys.argv) > 8 else 'C2'; noct = int(sys.argv[9]) if len(sys.argv) > 9 else 5
sig = (y[:,0]+y[:,1])/2 if chan == 'mid' else (y[:,0]-y[:,1])/2
bar = 240/bpm; t0 = ph + (bar0-1)*bar; t1 = t0 + nb*bar
seg = sig[int((t0-0.2)*sr0): int((t1+0.2)*sr0)].astype(np.float32)
sr = 22050; x = librosa.resample(seg, orig_sr=sr0, target_sr=sr)
hop = 64; bpo = 36
C = np.abs(librosa.cqt(x, sr=sr, hop_length=hop, fmin=librosa.note_to_hz(fmin_note), n_bins=noct*bpo, bins_per_octave=bpo, filter_scale=0.6))
D = librosa.amplitude_to_db(C, ref=np.max)
fig, ax = plt.subplots(figsize=(20, 9), dpi=90)
ext = [-0.2, nb*bar+0.2, 0, noct*12]
ax.imshow(D, origin='lower', aspect='auto', extent=ext, cmap='magma', vmin=-55, vmax=0)
for k in range(nb*16+1):
    ax.axvline(k*bar/16, color='w', lw=(1.0 if k%16==0 else 0.5 if k%4==0 else 0.15), alpha=(0.9 if k%16==0 else 0.5 if k%4==0 else 0.3))
names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
base = librosa.note_to_midi(fmin_note)
ax.set_yticks(np.arange(0, noct*12)+0.5); ax.set_yticklabels([f'{names[(base+i)%12]}{(base+i)//12-1}' for i in range(noct*12)], fontsize=6)
ax.set_xticks([k*bar for k in range(nb+1)]); ax.set_xticklabels([str(bar0+k) for k in range(nb+1)])
ax.set_title(f'{chan} bars {bar0}-{bar0+nb-1}')
for i in range(noct*12): ax.axhline(i, color='w', lw=0.1, alpha=0.25)
plt.tight_layout(); plt.savefig(out); print('ok', out)
