"""A sung line as one voice: pitch from pYIN, re-struck syllables from Basic Pitch.

  python -I voiceline.py VOCALS.wav BPM PHASE F0_CACHE.npy MODEL_NOTES.npz BLOCK_BARS FIRST,FIRST,...
        [--ts NAME] [--range LOW HIGH] [--fold] [--key PC,PC,...] [--legato]

A transcription model alone leaves a voice ragged: it hears harmonics as
notes an octave or a twelfth up, drops quiet syllables and gives two voices
where a line is doubled. Here the pitch of every sixteenth is pYIN's median
(one voice by construction), voted over the blocks listed; a pitch that
leaps more than a fifth away from both its neighbours for a sixteenth or two
is folded back by octaves or dropped; rests of up to two sixteenths inside a
phrase are sung through; and a held pitch is struck again only where the
model, in at least half the blocks, hears a new note start. --fold brings
a line doubled at the octave into the range; --key snaps to the key's tones
(a slide between two of them is then not written as a chromatic note).
--legato never strikes a held pitch again: for a synth line, or when the
model's syllables make the rhythm worse, which they did.
"""
import sys, os
import numpy as np, librosa
path, bpm, phase, cache, model = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4], sys.argv[5]
bars = int(sys.argv[6]); firsts = [int(x) for x in sys.argv[7].split(',')]
def opt(flag, n=1):
    if flag not in sys.argv: return None
    i = sys.argv.index(flag); return sys.argv[i + 1:i + 1 + n]
lo, hi = [int(x) for x in (opt('--range', 2) or ['48', '79'])]
six = 60 / bpm / 4; names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
if os.path.exists(cache): cells = np.load(cache)
else:
    sr = 22050; hop = 256
    y, _ = librosa.load(path, sr=sr, mono=True, offset=phase)
    f0, voiced, _ = librosa.pyin(y, fmin=librosa.midi_to_hz(lo - 2), fmax=librosa.midi_to_hz(hi + 2), sr=sr, frame_length=2048, hop_length=hop)
    midi = librosa.hz_to_midi(f0); fr = sr / hop; n = int(len(y) / sr / six)
    cells = np.full(n, np.nan)
    for k in range(n):
        seg = midi[int(k * six * fr):int((k + 1) * six * fr)]
        if np.isfinite(seg).mean() >= 0.5: cells[k] = np.nanmedian(seg)
    np.save(cache, cells)
L = bars * 16
tuning = np.nanmedian(cells - np.round(cells))
def block(f):
    s = cells[(f - 1) * 16:(f - 1) * 16 + L]; return np.pad(s, (0, L - len(s)), constant_values=np.nan)
key = [int(x) for x in opt('--key')[0].split(',')] if opt('--key') else None
def snap(v):
    # the nearest semitone, or with --key the nearest tone of the key
    out = np.full(v.shape, np.nan)
    for i in np.ndindex(v.shape):
        if not np.isfinite(v[i]): continue
        if key is None: out[i] = np.round(v[i]); continue
        c = [m for m in range(int(v[i]) - 2, int(v[i]) + 4) if m % 12 in key]
        out[i] = min(c, key=lambda m: abs(m - v[i]))
    return out
B = snap(np.stack([block(f) for f in firsts]) - tuning)
if '--fold' in sys.argv:
    # a line doubled at the octave: keep the pitch class, in the range asked for
    while (B > hi).any(): B[B > hi] -= 12
    while (B < lo).any(): B[B < lo] += 12
line = np.full(L, np.nan)
for k in range(L):
    v = B[:, k][np.isfinite(B[:, k])]
    if len(v) >= max(1, len(firsts) / 2):
        vals, counts = np.unique(v, return_counts=True); line[k] = vals[counts.argmax()]
line[(line < lo) | (line > hi)] = np.nan
# fold or drop short leaps
def runs(x):
    out = []; k = 0
    while k < len(x):
        j = k
        while j + 1 < len(x) and (x[j + 1] == x[k] or (np.isnan(x[j + 1]) and np.isnan(x[k]))): j += 1
        out.append([k, j - k + 1, x[k]]); k = j + 1
    return out
for _ in range(3):
    rs = [r for r in runs(line) if np.isfinite(r[2])]
    for i, (k, n, p) in enumerate(rs):
        if n > 2: continue
        near = [rs[j][2] for j in (i - 1, i + 1) if 0 <= j < len(rs) and abs(rs[j][0] - k) <= 6]
        if not near or all(abs(p - q) > 7 for q in near):
            ref = np.mean(near) if near else np.nanmedian(line)
            q = p
            while q - ref > 6: q -= 12
            while ref - q > 6: q += 12
            line[k:k + n] = q if abs(q - ref) <= 7 and q != p else np.nan
# single sixteenths between two runs of one pitch are a slide or a slip: sing through
for k in range(1, L - 1):
    if line[k - 1] == line[k + 1] and np.isfinite(line[k - 1]) and (np.isnan(line[k]) or abs(line[k] - line[k - 1]) <= 1): line[k] = line[k - 1]
# sing through short rests
k = 0
while k < L:
    if np.isnan(line[k]) and k > 0 and np.isfinite(line[k - 1]):
        j = k
        while j < L and np.isnan(line[j]): j += 1
        if j < L and j - k <= 2: line[k:j] = line[k - 1]
        k = j
    else: k += 1
z = np.load(model)['onset']
def cut(M, f):
    s = M[:, (f - 1) * 16:(f - 1) * 16 + L]; return np.pad(s, ((0, 0), (0, L - s.shape[1])))
O = np.mean([cut(z, f) > 0 for f in firsts], axis=0)
notes = []; k = 0
while k < L:
    if np.isnan(line[k]): k += 1; continue
    p = int(line[k]); j = k
    while j + 1 < L and line[j + 1] == p and ('--legato' in sys.argv or not (O[p, j + 1] >= 0.5 and j + 1 - k >= 2)): j += 1
    notes.append((k, p, j - k + 1)); k = j + 1
# a one-sixteenth note joins the note after it when a step away (a scoop), else the one before
merged = []
for k, p, n in notes:
    if merged and merged[-1][2] == 1 and merged[-1][0] + 1 == k and abs(merged[-1][1] - p) <= 2:
        merged[-1] = (merged[-1][0], p, n + 1)
    else: merged.append((k, p, n))
notes = merged
nm = lambda p: f'{names[p % 12]}{p // 12 - 1}'
if opt('--ts'):
    print(f"export const {opt('--ts')[0]}: readonly (readonly [number, string, number, number])[] = [")
    for i in range(0, len(notes), 8): print('  ' + ' '.join(f"[{k}, '{nm(p)}', {n}, 0.9]," for k, p, n in notes[i:i + 8]))
    print('];')
else:
    for b in range(bars): print(f'bar {b + 1}: ' + ' '.join(f'{k - b * 16}:{nm(p)}({n})' for k, p, n in notes if b * 16 <= k < (b + 1) * 16))
    leaps = sum(abs(notes[i + 1][1] - notes[i][1]) > 7 for i in range(len(notes) - 1))
    print(f'{len(notes)} notes, {leaps} leaps over a fifth, {int(np.isfinite(line).sum())} of {L} sixteenths sung')
