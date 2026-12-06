# Face My Face — files to load

Two files, written by `npm run export:song -- "Face My Face" exports/face-my-face`.

| file | what it holds |
|---|---|
| `face-my-face.mid` | the notes: a type 1 MIDI file, 118 BPM, ninety bars, one track per part, drums on channel 10 |
| `face-my-face.preset.json` | the four patches, the effects and master, the kit, the mixer levels and the filter moves |

To load them in Catafalque, in this order (loading a MIDI file clears a song's moves):

1. **⤒ MIDI** → `face-my-face.mid`
2. **⤒ Import** → `face-my-face.preset.json`

In a version that has the song built in, **Song → Face My Face** does the same thing.

Read back through the app's own importers, the MIDI file gives the same
1946 notes and hits on the same steps; velocities differ by at most 0.004,
which is MIDI's 127 steps. Track names are not carried, and the section
labels over the grid come from the Structure setting, which the preset sets.
