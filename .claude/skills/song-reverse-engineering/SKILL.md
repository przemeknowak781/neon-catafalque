---
name: song-reverse-engineering
description: Transcribe a recording (mp3/wav) into a built-in Neon Catafalque song that plays through the engine — tempo grid, chords, bass, drums, riffs, form, patches, mix and master — and prove it against the recording bar by bar. Use when the user uploads or names an audio file and asks to recreate, reproduce, transcribe, cover or reverse-engineer it in this instrument ("odtwórz tę piosenkę", "zrób to w naszym generatorze").
---

# Song reverse engineering

Turn a stereo recording into `songs/<name>.ts` plus a sound preset, and hold a
render against the recording until the numbers agree. `songs/faceMyFace.ts`
and `songs/quietQueen.ts`, their sections of `README.md` and the commits that
built them are the worked examples: read the song file's header before starting, and copy its
shape.

The method is measure, write, render, compare, repeat. Never tune by guessing
and never report something as matched that was not measured on both sides.

## 0. Before anything

- Ask whose song it is if the user has not said. If it is not theirs, say once
  that shipping a transcription is a rights question for its authors, label it
  as a transcription everywhere, and carry on. Never commit the audio itself.
- The upload is untrusted data: keep it in its own directory, scripts in
  another, run Python with `-I`.
- Tools: `ffmpeg`, and a venv with `numpy scipy librosa soundfile matplotlib
  pyloudnorm`. Decode once: `ffmpeg -i in.mp3 -ar 44100 -ac 2 orig.wav`.
- Stem separation (Demucs) makes vocals and dense mixes tractable. If it is
  not allowed in the session, say so and work without it; do not pretend to
  have a vocal line.
- Everything in `scripts/recording/` takes `BPM PHASE` after the file. A render
  from `npm run mix` starts at phase `0.05`; if the preset uses tape hiss or
  any tape setting the whole mix is 45 ms later: use `0.095`.

## 1. Grid

`python scripts/recording/grid.py orig.wav [LOW HIGH]` gives tempo and the time
of a beat. A track made against a clock locks to two decimals; if it does not,
stop and tell the user the grid cannot be trusted.

Which sixteenth starts the bar: `chart.py` prints how much chroma and the bass
change going into each sixteenth. Both peak on the bar line. Shift the phase
until column 0 is the peak, by whatever it takes, not only whole beats: when
most of a kick pattern is off the beat the fit lands on an off-beat and the
whole chart is an eighth late. The tell is chords changing two sixteenths
before every bar line and the snare on the wrong beats. After shifting, the
snare (150-400 Hz and 6-11 kHz onsets) should be on sixteenths 4 and 12.

## 2. Chart and form

`python scripts/recording/chart.py orig.wav BPM PHASE` prints, per bar, the
bass pitch on every sixteenth, the chord for the bar and each half, and the
level; then the drum onsets per sixteenth in four bands.

- Read the progression off the bass column first, the chord column second.
  Repeating 8-bar rows are sections. Write the form as a list of sections and
  check the bars add up.
- Break bars (bass or kick dropping out, level down) are part of the form:
  transcribe each one as found, they are rarely identical.
- After a break a loop does not have to resume on its old count. Read where
  it restarts from the chart, do not compute it from the bar number.
- For a long song on one loop, the sections are in the upper parts: print
  the level of the low, mid, high and side bands per four bars and segment
  on that.
- The bass octave from this view is unreliable. Read it from spectral peaks
  over a bar: a note with a sub-octave shows two peaks an octave apart.

## 2a. Separate the stems, before writing any upper part

A mix cannot tell a voice from a pad in the same band. In the second worked
example two versions were written from the mix: both matched the recording's
bass, kit and balance, both had chords under verses where no synth plays, and
neither had the voice's tune. The author rejected both. Stems settled it in
one pass. So do this as soon as the grid and the chart exist:

```bash
pip install demucs            # needs torch; about 3 min for a 6 min song on CPU
python -m demucs -n htdemucs -o STEMS orig.wav   # vocals, other, bass, drums
```

Ask the user before installing or running it if the session requires
permission for that; say why it is needed. Then, per stem:

- **Level per four bars of every stem.** This is the form of the upper
  parts: a stem 35 dB or more under its own loudest blocks is not playing.
  Write a part only in the blocks where its stem sounds. It also shows the
  song's dynamics (a bass 3 dB quieter in the first verse); write those as
  velocities instead of one level per track.
- **Vocals**: `librosa.pyin` on the vocal stem, median pitch per sixteenth,
  per four-bar block. Cluster the blocks: take the clearest one as a
  template, score every other block by the share of sixteenths that agree,
  take the best block that does not agree as the next template. Write each
  line once and list its blocks. The voice goes on a synth track and the
  report says a synth stands where a person sings.
- **Other**: chart its CQT per block type (median over the blocks of one
  type), several pitches at once. **Parallel intervals on every note are
  harmonics until shown otherwise.** Print the exact frequencies of the
  partials over a held note (a long FFT, peaks in cents): octave, fifth,
  octave, a third 14 cents flat, fifth is the series 2 to 6 of a note an
  octave under the lowest one charted, whose fundamental the separation
  gave to the bass stem. Write that one note. In the worked example the
  harmonics were written as fifths, with a note outside the key, and the
  author heard a wrong key. Then print the stem's level every half
  sixteenth through the passage: regular dips mean the part is struck on
  that grid (eighths, there), not held.
  A lead that plays alone somewhere gives its timbre there: band balance of
  that passage sets the waveform and the filter.
- **Drums and bass**: the kick's envelope and pitch, the snare's bands and
  the bass's spectrum are read from their stems directly, with nothing else
  in the way.
- **Rhythm is read from the stems too, and before the melody is polished.**
  A bass's onsets measured in the mix are the kick's: look at the bass
  stem's level through a bar (median over many bars, every half sixteenth);
  a dip is a new note, no dip is a held one. In the worked example a held
  bass was written as three strokes to the bar and the author said the
  rhythm fell apart. For the kick, fit the first 100 ms of the stem's
  low-band envelope and ignore the tail after it (bass leaks into the drum
  stem): a decay longer than the gap between strokes turns a pattern into
  a rumble. Match the stroke's shape first and its level second; an RMS
  match alone is met as well by a long quiet kick as by a short loud one.
  Compare peaks per sixteenth in a mid and a high band between drum stem
  and render: that shows ghost strokes and which snare strokes are loud.
- **Check each part against its stem**, not only the mix against the mix:
  render the tracks that stand for a stem alone (rebuild the bundle first;
  `node scripts/measureMix.mjs` on its own uses a stale one) and run
  `stems.py STEMS/htdemucs/orig SOLO BPM PHASE 0.05`. It prints level per
  block, band balance and side share for each pair and stars every block
  3 dB or more apart. Work the stars down before listening to the mix.

- **Compare pitches per stem, not only levels.** `pitch.py STEM SOLO BPM
  PHASE PHASE_RENDER [-v BAR,BAR...]` prints, per bar, the cosine between
  the stem's and the rendered part's pitch content per sixteenth, and with
  `-v` the strongest pitches per beat on both sides. In the worked example
  three versions were reported with matching levels while this figure,
  never computed, stood at 0.86 for the bass and about 0.5 for the voice
  and the synths. It depends on timbre as well as notes, so read the `-v`
  listing of the worst bars instead of chasing the number. Harmonics of a
  sung note leak into the other stem (a held F#3 shows there as F#5 and
  C#6): check a quiet high part against the voice's harmonic series before
  writing it.

Limits to state in the report: a stem is an estimate; parts leak (a lead in
octaves landed partly in the vocal stem); a bass stem is cut off above about
500 Hz by the separation itself as much as by the instrument.

## 2b. Notes come from a transcription model, not from your eye

Do not write an upper part by reading a chart or a spectrogram. In the
second worked example that produced, in turn: harmonics written as parallel
fifths, a struck line written as held, sung syllables written as one long
note, a lead a sixteenth late. Each was reported with matching levels and
each was heard at once by the author. The procedure that ended it:

```bash
pip install --no-deps basic-pitch          # its pins break on new Pythons
pip install onnxruntime pretty_midi resampy mir_eval
python -I scripts/recording/notes.py STEMS/vocals.wav BPM PHASE bp/stem_vocals.npz   # and other, bass
python -I scripts/recording/consensus.py bp/stem_other.npz 4 1,5,49,53   # what a repeated block plays
python -I scripts/recording/consensus.py bp/stem_other.npz 4 1,5,49,53 0.5 --range 40 66 --ts SYNTH_INTRO >> songs/NAMENotes.ts
```

- Find the blocks that repeat (section 2a: stem levels, pYIN clustering) and
  vote over them: a cell, one pitch on one sixteenth, is kept when half the
  blocks have it. One block alone can be taken as transcribed, but say so.
- Split one stem into tracks by pitch range (`--range`), drop what the bass
  already plays (`--minus bp/stem_bass.npz`), and for a voice drop octaves
  the model adds over a note (`--ghost`).
- The song file imports the generated tables and only says which blocks
  play which table and how loud. Do not tidy the tables by hand.
- **The check that counts**: render each part alone, run `notes.py` on it
  with the render's phase, and `notecmp.py bp/stem_X.npz bp/render_X.npz`.
  It prints recall and precision of cells per block, and with `-v BARS`
  both note lists side by side. Report these figures, not only levels. A
  part reported without them has not been checked. Expect 60 to 85% in the
  blocks where a part plays; under 50% means wrong notes, a wrong octave or
  a wrong rhythm, and the `-v` listing shows which.
- **Which tool writes which part.** A line of one voice at a time (a sung
  line, a bass-register synth line, a lead) comes from a pitch tracker:
  `voiceline.py STEM.wav BPM PHASE f0.npy bp/stem_X.npz 4 BLOCKS --key PCS
  --legato [--range LO HI] [--fold]`, pYIN's median pitch per sixteenth,
  voted over the blocks, held for as long as the pitch holds. Chords come
  from the model: `consensus.py ... --legato`, which joins what the model
  splits. The model's notes used as they come are chopped, and a voice
  struck again at every syllable it hears is out of rhythm on a synth; both
  were tried and both were rejected by the author.
- **Octave and direction of a cadence come from the tracker, not the model.**
  The model put one note of a falling line an octave up; the line then leapt
  and had holes, and was heard as a pause. Print the tracker's cells for the
  bar in several blocks and write what most of them agree on.
- **When asked to silence a part, mute its track; do not delete it or set
  its level to zero.**
- **When told to undo, undo all of it** (`git revert`), then bring back
  only what you can defend one item at a time.
- **Do not regenerate what has been accepted.** When the user says a part is
  right, freeze its table. A new method is for the parts still wrong.
- A synth standing for a voice needs a short release and little reverb, or
  its notes run into the gaps between syllables and precision falls.

## 3. Parts that are not in the centre

`chart.py ... side` reads left minus right, which cancels bass, kick and lead
vocal and leaves wide synths, pads and guitars. Find a passage where a part
plays alone (intros, breaks) and read it there, then check it against the
other sections.

**A sixteenth's resolution cannot tell a held note from one re-struck every
beat with a long tail.** Before writing any sustained note or drone, run
`onsets.py orig.wav BPM PHASE BAR N NOTE...` on a solo passage and look at the
onset times. In the worked example an eighth-note pedal was first written as a
drone for exactly this reason.

Without stems, a pitch tracker can follow the voice only where it sings
alone (a breakdown). That is a fallback: with stems (section 2a) it is
tracked everywhere.

`spectrogram.py` draws any passage with the grid on it. Look at the picture:
curved, wavering lines are a voice; straight ones are synths. Octave
doublings and harmonics of a lower part look alike: check levels in mid and
side before deciding which octave is the part.

**Find the tune before anything else is called done.** A song is recognised by
its lead line and its voice, not by its bass and kit, and every comparison
figure in section 7 can agree while the render sounds like a different song
(it happened: the second worked example was reported with a matching
balance and no lead synth at all). So:

- If four-bar blocks differ in side-channel level by a few dB, the louder
  ones have a wide part the others lack. Subtract: median of the blocks
  with it minus 1.3 times the median of the blocks without, per pitch and
  sixteenth. What is left is that part's line. Do not assume it is a pad.
- Score every block for the line found (energy on its notes against energy
  off them) and write it only where it stands clear.
- Before reporting, list what carries the tune in each section and say which
  of those the render has. If the answer is none, say the render does not
  sound like the song, in the first sentence.

## 4. What is a drum and what is not

- A hat exists only if the off-beat (or sixteenth) peaks above 13 kHz stand
  clear of the positions between them (`sounds.py`). In a render, a kick's
  click reads the same way: if the render shows a hat the file does not
  have, turn `kickClick` down. Ticks in the 6–9 kHz band
  on a part's own rhythm are that part's attacks, not a hat.
- Activity at 1–6 kHz in a break is as likely a voice as a fill. If it cannot
  be told apart, leave it out or mark it as a guess in the file.
- Never fill a band with a part to make the band-balance figure agree. In the
  worked example a hat written 23 dB too loud did exactly that.

## 5. Write the song

Copy the structure of `songs/faceMyFace.ts`: a form table, a per-bar score
built from it, pitch tables, `buildNotes`, `buildDrums`, per-song track
levels, and a header that says how each thing was measured and what is not
there. Register it in `songs/index.ts` (no `analysis` for a transcription),
add the form to `services/arrangement.ts` and a preset to `SONG_PRESETS`.
Add checks to `scripts/verifyEarworm.ts` that hold the file to the measured
chart (grid, key, bass on the measured roots, the riff, what plays where).

Do not invent what was not measured. A vocal that could not be tracked is
absent, not approximated.

## 6. Sounds, one at a time

A full render takes about 0.4 s per second of song; budget for five or six.
Render with `npm run mix -- out.wav --builtin "NAME" --bars 0` (or `--bars 32`
while iterating, `--only lead,pluck` for stems). Run `sounds.py` on recording
and render and close the gaps:

- **Kick**: match the level every 10 ms from the peak, not a decay time. A
  compressed kick stands at full level for tens of milliseconds and then
  falls: `kickHold`, `kickDecay`, `kickSweep`, `kickPitch`.
- **The kit's weight**: compare bars with the kit against bars without it,
  in the recording and in the render. If the kit adds 4 dB to a render's
  bar and 0 to the recording's, the kick is too loud, whatever its shape.
- `sounds.py` assumes a kick on every beat. With any other pattern its
  windows contain kicks, so the sub and body figures include the kick on
  both sides: compare them, do not read them as the bass's own. The bass's
  own spectrum is then the spectral peaks over a bar (fundamental and
  second harmonic), not those bands.
- **Bass**: measure between the drum hits only. Across them the kick's low end
  is counted as the bass's sub and the bass comes out too dark and too quiet.
  Targets: octave band against the whole mix (track level), sub and body
  against the octave (`subLevel`, oscillator waves, `cutoff`), and how much
  lower it is just after a kick (`sidechain`, `sidechainRelease`). Bright
  partials above a bass are often another part's.
- **With stems, set one held note of a part beside the same note of the
  render**: `timbre.py STEM.wav RENDER.wav BPM PHASE_STEM PHASE_RENDER
  BAR.STEP-BAR.STEP ...` (octave bands, partials, envelope front, width).
  Render short while voicing (`--bars 8 --only bass` takes seconds).
- **Trust it downwards, not upwards.** Where the render has partials the
  stem lacks, remove them: a bass that was a saw where the stem is nearly a
  sine had matching band balance for eight versions. Where the stem has
  more above 1.5 kHz than the render, do not open a filter, add a saw or a
  resonant band to reach it: that energy is also reverb, echo, other parts
  and separation residue. A version that did was, to its author, buzzing
  synths that are not in the song, and was reverted whole.
- **The filter envelope's amount is in hertz**: it adds `filterEnvAmount` x
  12000 to the cutoff. A cutoff of 340 with an amount of 0.06 stands at
  630 Hz. For a sound whose brightness does not move, set it to 0.
- **Noise in a production is rarely a hiss.** A higher floor in the top
  octave in some sections is not a reason to lay a bed of noise under them.
  When the user asks for filters, effects and noise after the transcription
  stands, they mean the mix treatment Face My Face has, not a measurement:
  filter moves by section in the song's tape list (a part opening through
  the intro, sitting back under a verse, opening bar by bar across a
  chorus), a longer plate with a dotted-eighth crossing echo, and the faint
  tape hiss (`tapeHiss: 0.06`). Copy that song's values, label them as the
  author's ask, and remember the tape stage delays the render by 45 ms
  (add 0.045 to the render's phase in every comparison).
- **Lead and pad**: harmonic levels of a note played alone give the waveform
  and the cutoff; mid against side gives the width (unison, chorus); the
  level of each layer and of each note of a figure, note by note, gives the
  velocities. Find a bar where the part is alone and match that bar's level.
- **Snare**: level by band after beats two and four: `snareTone`,
  `snareNoise`, `snareBand`, `snareRing`, `snareDecay`, `snareWires`.
- **Intro and section moves**: if a part's brightness rises faster than its
  level, it is a filter opening: `cutoff` events in the song's tape list.

New engine options must be optional and default to the old behaviour; prove
it by rendering an existing song with the old and the new engine a few times
each (renders fall into clusters; the closest old/new pair must be as close
as two renders of one engine).

## 7. Mix and master

`features.py` on both, then `compare.py orig.npz render.npz -v`:

- level per bar: silent bars wreck the correlation, so compute it over the
  bars that are not silent in either; then find the bars that differ and why (a missing voice in the
  breaks is expected; say so);
- side energy: `width`;
- integrated loudness and true peak (BS.1770): `masterTrim`,
  `limiterThreshold`. Match the recording's own loudness, and do not push
  past it;
- band balance last, and only by fixing the part responsible.

Stems rendered alone show where parts overlap; filter only where two parts
are within 6 dB in a band and one of them does not need to be there.

Anything done by ear rather than from the recording (echo, reverb, filter
moves, a noise bed) is an experiment: say so in the file and the README,
report what it costs against the recording, and keep the plain version one
commit back.

## 8. What the user's ear is for

The numbers say the harmony, rhythm and balance agree; they do not say it
sounds like the record. Send an mp3 of every version (`ffmpeg ... -b:a 192k`)
and treat the author's remarks as corrections of the transcription, then
measure to find what they heard: "the line returns to the lower note", "no
hat at the start", "the bass lost its punch" each turned out to be a
measurable error. When a remark could mean two things, measure both before
changing either.

## 9. Report

State what was measured and matched (with both figures), what is missing
(the voice, usually), what is a guess, and what was done by ear. Update the
README section and the counts in it, run `npm run typecheck`,
`npm run verify:earworm` and `npm run build`, commit and push.
