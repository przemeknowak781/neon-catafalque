"""Transcribe an audio file to notes with Basic Pitch and lay them on the grid.

  python -I notes.py AUDIO BPM PHASE OUT.npz [MIN_HZ MAX_HZ]

Writes `notes` (start s, end s, MIDI pitch, amplitude; times from the grid's
first bar line) and `roll` (128 pitches x sixteenths: the amplitude of the
note sounding there, 0 if none) and `onset` (same shape, 1 where a note
starts). Needs basic-pitch with onnxruntime (pip install --no-deps
basic-pitch; pip install onnxruntime pretty_midi resampy mir_eval).
"""
import sys, logging
import numpy as np
logging.disable(logging.WARNING)
from basic_pitch import FilenameSuffix, build_icassp_2022_model_path
from basic_pitch.inference import predict, Model

path, bpm, phase, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
lo = float(sys.argv[5]) if len(sys.argv) > 5 else None
hi = float(sys.argv[6]) if len(sys.argv) > 6 else None
six = 60 / bpm / 4
model = Model(build_icassp_2022_model_path(FilenameSuffix.onnx))
_, _, events = predict(path, model, onset_threshold=0.5, frame_threshold=0.3, minimum_note_length=six * 1000 * 0.6,
                       minimum_frequency=lo, maximum_frequency=hi, melodia_trick=True)
notes = np.array([[s - phase, e - phase, p, a] for s, e, p, a, _ in events if e - phase > 0], dtype=float)
notes = notes[np.argsort(notes[:, 0])]
n = int(np.ceil(notes[:, 1].max() / six)) + 1
roll = np.zeros((128, n), dtype=np.float32); onset = np.zeros((128, n), dtype=np.float32)
for s, e, p, a in notes:
    k0 = max(0, int(round(s / six))); k1 = max(k0 + 1, int(round(e / six)))
    roll[int(p), k0:k1] = np.maximum(roll[int(p), k0:k1], a); onset[int(p), k0] = 1
np.savez(out, notes=notes, roll=roll, onset=onset)
print(f'{path}: {len(notes)} notes, {n // 16} bars')
