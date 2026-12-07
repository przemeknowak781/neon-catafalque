"""What a part plays in a repeated block, by vote over its repeats.

  python -I consensus.py NOTES.npz BLOCK_BARS FIRST,FIRST,... [SHARE]
        [--range LOW_MIDI HIGH_MIDI] [--minus OTHER.npz] [--ghost] [--legato] [--ts NAME]

--ts prints the notes as a TypeScript table, [step, pitch, length, velocity],
for a songs/ file: the part is then the model's transcription, voted, and
not a reading of a spectrogram by eye.

NOTES.npz is from notes.py. A (pitch, sixteenth) cell is kept when it sounds
in at least SHARE (default 0.5) of the blocks listed by their first bar
(1-based). Prints the kept cells as notes, [step, pitch, length], with the
share of blocks that have each, and marks where notes start.
"""
import sys
import numpy as np
z = np.load(sys.argv[1]); bars = int(sys.argv[2]); firsts = [int(x) for x in sys.argv[3].split(',')]
share = float(sys.argv[4]) if len(sys.argv) > 4 and not sys.argv[4].startswith('--') else 0.5
names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
L = bars * 16
def cut(M, f):
    s = M[:, (f - 1) * 16:(f - 1) * 16 + L]
    return np.pad(s, ((0, 0), (0, L - s.shape[1])))
R = np.mean([cut(z['roll'], f) > 0 for f in firsts], axis=0)
O = np.mean([cut(z['onset'], f) > 0 for f in firsts], axis=0)
keep = R >= share
def opt(flag, n=1):
    if flag not in sys.argv: return None
    i = sys.argv.index(flag); return sys.argv[i + 1:i + 1 + n]
rng = opt('--range', 2)
if rng: keep[:int(rng[0])] = False; keep[int(rng[1]) + 1:] = False
if opt('--minus'):
    # cells another part already plays at the same pitch (a bass leaking into the stem of the rest)
    other = np.load(opt('--minus')[0])['roll']
    keep &= ~(np.mean([cut(other, f) > 0 for f in firsts], axis=0) >= 0.5)
if '--ghost' in sys.argv:
    # an octave over a kept note, and weaker: the model hearing a second harmonic
    up = np.zeros_like(keep); up[12:] = keep[:-12] & (R[12:] <= R[:-12])
    keep &= ~up
if '--legato' in sys.argv:
    # a model splits held notes and leaves holes in them: bridge holes of up to
    # two sixteenths, never strike a held pitch again, drop what is still a single sixteenth
    for p in range(128):
        on = np.flatnonzero(keep[p])
        for i in range(len(on) - 1):
            if 1 < on[i + 1] - on[i] <= 3: keep[p, on[i]:on[i + 1]] = True; R[p, on[i]:on[i + 1]] = np.maximum(R[p, on[i]:on[i + 1]], share)
        k = 0
        while k < L:
            if not keep[p, k]: k += 1; continue
            j = k
            while j + 1 < L and keep[p, j + 1]: j += 1
            if j == k: keep[p, k] = False
            k = j + 1
    O[:] = 0
ts = opt('--ts')
rows = []
for b in range(bars):
    out = []
    for p in range(127, -1, -1):
        k = b * 16
        while k < (b + 1) * 16:
            if not keep[p, k]: k += 1; continue
            j = k
            while j + 1 < L and keep[p, j + 1] and not (O[p, j + 1] >= share): j += 1
            out.append((k - b * 16, p, j - k + 1, R[p, k:j + 1].mean()))
            rows.append((k, p, j - k + 1, R[p, k:j + 1].mean()))
            k = j + 1
    out.sort()
    if not ts: print(f'bar {b + 1}: ' + ' '.join(f'{s}:{names[p % 12]}{p // 12 - 1}({l}){"" if c > 0.75 else "~"}' for s, p, l, c in out))
if ts:
    rows.sort()
    print(f"export const {ts[0]}: readonly (readonly [number, string, number, number])[] = [")
    for i in range(0, len(rows), 6):
        print('  ' + ' '.join(f"[{k}, '{names[p % 12]}{p // 12 - 1}', {l}, {0.5 + 0.5 * c:.2f}]," for k, p, l, c in rows[i:i + 6]))
    print('];')
