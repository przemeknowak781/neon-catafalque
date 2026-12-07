<div align="center">

# NEON CATAFALQUE

**A darkwave sequencer that generates hooks against a written specification — and proves it did.**

<sub>
Twelve scales · twelve keys · seven song forms · eight progressions · forty-two synth patches · two written songs and two transcriptions · a piano that harmonises what you play<br>
Web Audio synthesis · a tape stage · MIDI and WAV export · 122 conformance checks · runs entirely in the browser, no server and no account
</sub>

</div>

---

Most generative music tools produce something and leave you to decide whether
it worked. This one starts from [`earworm.md`](earworm.md) — a specification of
what makes a melody stick, written in numbers — generates candidates, scores
them against it, and keeps the best. Then a test suite re-derives every one of
those numbers from 1900-odd generated songs and fails the build if any of them
drifts.

So the claims below are checkable. `npm run verify:earworm` prints the table.

```
PASS    100.0%    95%  §2.1A / §8B    contour class is a common shape
PASS     99.7%    90%  §2.1B / §8B    exactly 1 atypical turning point per 4 bars
PASS     88.8%    85%  §3.3 / §4.1    stepwise ratio 0.7-0.9
PASS     99.8%    85%  §2.2 / §8C     mean information content 1.5-4 bits
PASS     92.4%    85%  §6             lead agrees with the chord on beats 1 and 3
...                                   122 checks, 1944 generated songs
```

---

## What it does

**Writes the hook first.** A melody is built from anchor notes on the strong
beats outward, not left to right. Each candidate is scored on contour shape,
interval distribution, information content under a variable-order Markov model,
rhythmic self-similarity and modal colour; the top few are mutated and the best
survives. The A′ variation keeps the rhythm exactly and changes at most two
notes, which is what makes a hook feel answered rather than replaced.

**Then builds a song around it.** Intro, verses, choruses, a bridge that drops
the kit, and a final chorus that lands higher than the first. The hook is
withheld through the intro, stated sparsely in the verses and in full in every
chorus.

**Then plays it.** Four subtractive synth voices and a drum kit, built from
Web Audio primitives — 24 dB/octave filters, unison oscillator stacks, a stereo
chorus at Juno-106 rates, a four-stage phaser, a flanger, a ping-pong delay
locked to the transport, a plate with early reflections, and a mastering chain
with mid/side width, bus compression, shelves and kick-driven sidechain
ducking.

## The calibration

The information-content band is the part that could most easily have been
invented, so it is pinned to melodies anyone can check:

| reference | mean IC | in band |
|---|---|---|
| *Ode to Joy* | 3.09 bits | yes |
| *Smoke on the Water* | 3.69 bits | yes |
| one note repeated | 0.42 bits | no |

A band that admits both of those and rejects a flat line is a band that means
something. The generator's own median is 3.31 bits.

## Sound

Forty-two synth patches. Three reconstruct documented instruments and say so:

- **Vox Humana** — the Polymoog 280A factory preset Gary Numan bought the
  instrument for, and the string part on *Cars* (1979). Chorused, near-still
  filter, and a phaser, which is the treatment that record is reported to have
  used.
- **Source Sequence** — the Moog Source, monophonic and hard, as used for the
  bassline of New Order's *Blue Monday* (1982).
- **Juno Cold / Juno Fog / Juno Bass** — the Roland Juno-106, one DCO per voice
  with the chorus doing the work rather than the filter.

The rest are built from the same vocabulary. Where a preset name refers to a
genre rather than a machine, it describes a convention and says so — nothing
here claims to be a band's actual patch without a source. Four — Afterimage,
Tail Lights, Faded Slide and Music Box Mobile — are original, written for the
song below, and say that too. Afterimage is a blurred pluck, a saw and a
triangle that strike and decay to almost nothing, with a long release sent
into the chorus, the delay and the plate, and eight voices: the song plays its
melody as three-voice block chords. Leads and basses stay monophonic unless a
patch sets its own voice count. An optional per-patch `drift` parameter sets
how far each oscillator wanders over a note (4.5 cents, as before, when
absent). The music
box began as a physical model — a tine is a bar clamped at one end, whose
second mode sits at about 6.27 times its first — and now puts its upper sine
two octaves up instead, because in the song it doubles a melody over held
chords. Its comment says which is physics and which is a choice.

Neon Keys, the piano module's default, is original as well: a struck,
decaying tone whose filter closes faster than its level falls, as the upper
partials of a struck string do (Fletcher & Rossing, *The Physics of Musical
Instruments*, ch. 12), and not a model of a piano.

These are reconstructions from documented character, not samples and not A/B'd
against the originals.

**Tape.** The whole mix can be printed to a worn cassette: wow, a slower drift
under it, flutter, hiss and a bandwidth lowpass. It is the one effect that
moves every voice at once, which per-note vibrato cannot do and which is most
of why a worn recording sounds old rather than detuned. Measured on a test
sine, 10 cents of wow set is 9.6 cents at the wow rate and 3 cents of flutter
is 2.7. Off by default, and off means bypassed: renders of the existing presets
null against the engine from before it at the renderer's own noise floor.
The same holds for the held notes the piano added: four renders of four
bars of Anemoia with each engine fall into the same clusters, and the
closest old and new pair differs at -76.7 dB, as close as two renders of
the old engine (-75.7 dB).

**Options added while matching a record.** Each is off unless a patch or a
song asks for it, and with all of them off a render of Anemoia falls in the
same clusters as before they existed (closest old and new pair −76.8 dB).

| where | option | what it is for |
|---|---|---|
| synth | `filterDrive` (knob: F Drive) | saturation between the filter's two stages, so the second stage smooths what the drive adds |
| synth | `velocityToFilter` (Vel>Flt) | a louder note is a brighter one, in octaves of cutoff per unit of velocity |
| synth | `freePhase` (Free osc) | each oscillator starts at one of sixteen phases instead of zero. Measured on the riff of the transcribed song it changed nothing that could be seen: notes already differ from one another through the per-note tuning drift. It is there to be heard, not because a number asked for it |
| song | `cutoff` on a tape event | a part's filter as a multiple of its patch's, from that step on: a filter opening over an intro |
| kick | `kickSweep`, `kickHold` | how fast the pitch falls, and how long the body stands at full level before decaying |
| snare | `snareNoise`, `snareBand`, `snareRing`, `snareDecay`, `snareWires` | the noise's level, band and length, the shell's upper tone, and a brighter layer above 5 kHz |
| hat | `hatNoise`, `hatTone` | noise under the six square oscillators, and where the band sits |
| reverb | `reverbLowCut` (Rv LoCut) | a highpass on what is sent to the plate, so the bass and kick do not ring in it |

Two smaller additions, both from the Juno-106 and both optional: an LFO delay
(the vibrato fades in, 0-3 s, Roland's own range) and a per-patch voice count.

## Scales and keys

| | |
|---|---|
| **Common** | Natural Minor, Major, Harmonic Minor, Dorian |
| **Lead scales** | Minor Pentatonic, Major Pentatonic |
| **Modal colour** | Mixolydian, Lydian, Phrygian, Melodic Minor |
| **Eastern** | Phrygian Dominant, Double Harmonic |

Each mode gets the chords it actually has — the canonical darkwave loops are
written for Aeolian and produce triads that do not exist elsewhere — and its
own melodic colour tones.

The pentatonics are a parent scale plus a preference rather than five-note
scales: the anchors on strong beats are held to the five tones (99% of them,
measured) and the fill passes through the rest. A strictly five-note melody
cannot satisfy the specification's stepwise band at all, and that is not how
the scale is used anyway.

Twelve keys, folded to the nearest interval — never more than a tritone from C,
so no key thins the mix. Each part's register moves independently by whole
octaves.

## Presets

| bank | count | examples |
|---|---|---|
| Instrument patches | 42 | Vox Humana, Source Sequence, Ice Pick, Cathedral, Glass Rosary, Afterimage, Long Exposure, Neon Keys |
| Song presets | 10 | Machine 1979, Juno Winter, Cold Cathedral, Acid Procession, Anemoia, The Summer We Never Had, Face My Face, The Quiet Queen |
| Song forms | 9 | Full Song (26 bars), Mini-Song (16), Hook Phrase (8), Long Form (52), Club Edit (40), Anemoia (72), The Summer We Never Had (57), Face My Face (90), The Quiet Queen (196) |
| Progressions | 8 | Descent, Lift, Plagal Fall, Rocking, Relative, Turnaround, Royal Road, Auto |
| Voice leading | 5 | Cantabile, Chorale, Angular, Drone, Soaring |

All 360 combinations of form, progression and voice-leading style are swept by
the test suite and each one still has to keep a common contour, a singable
range, one twist and its mode. Presets propose; the specification disposes.

## Songs that ship with it

**Anemoia** is written by hand rather than generated. Load it from **Song** in
the left panel; the generator is pointed at its key at the same time.

The brief was nostalgia for something the listener never lived through —
*anemoia*, John Koenig's 2012 coinage, a word rather than a measurable state.
The parts of it research can speak to, and what the song does with each:

| finding | in the song |
|---|---|
| Nostalgia is bittersweet: songs evoking mixed emotions were rated more nostalgic (Barrett et al., *Emotion* 10(3), 2010) | a driving 112 BPM under a verse in the relative minor |
| Conflicting tempo and mode cues evoke mixed happy-sad feelings (Hunter, Schellenberg & Schimmack, *Cognition and Emotion* 22(2), 2008) | a major chorus that turns minor on a chord foreign to its key |
| Young listeners' memory and emotion also peak for their parents' music, from before they were born (Krumhansl & Zupnick, *Psychological Science* 24(10), 2013) | an eighties vocabulary: chorused pads, gated snare, octave bass, a last-chorus key change |
| Expectations of a style are separate from memory of a piece — schematic and veridical (Bharucha; Huron, *Sweet Anticipation*, 2006) | a chorus that opens on a progression the ear knows, IVmaj9 – III7♭9 – vi9 – v9 I9 |
| Hexatonic-pole progressions carried the uncanny in nineteenth-century music (Cohn, *JAMS* 57(2), 2004), and major-third progressions are associated with it in pop, though not in every instance (Forrest, *Music Theory Online* 23(4), 2017) | the chorus comes home from B minor, the tonic's pole, every voice moving a semitone; the bridge walks B – G – E♭ |
| Hauntology hears the medium itself as the sign of a lost past (Fisher, *Dancecult* 5(2), 2013) | a tape clearest in the choruses, dissolving at both ends |

The lead plays the melody as block chords: under every melody note, the two
nearest tones of the chord written for that moment, extensions included, at
least a minor third apart, never below the pad's top voice and never a
semitone from any pad note. The chorus has one rhythmic cell — two dotted eighths and a note held from
the "and" of beat two — and every held note is a chord colour or a chord's
reason for being strange: the major seventh of A♭, the seventh of G7♭9, the
ninth of C minor; then, after a C♭ major 9♯11 whose sharp eleventh the melody
holds, the D of B minor, which rises a semitone to the tonic while every voice
of the pad does the same. Freud's uncanny is the familiar made unfamiliar; the
first half of the chorus is the familiar, the second the unfamiliar way home.
The verse sits on a C pedal under C minor 9, D♭ over C (the Phrygian second),
A♭ and B♭ over C, and ends on a G suspension whose dominant resolves
deceptively, onto the chorus's A♭. The sign-on plays the chorus's opening at
half speed on a music box, through the most worn tape in the song; the
sign-off plays the strange half once more and stops a note short of home.

This is the song's third version. The first was written to earworm.md's
melodic targets — 70-90% stepwise motion, exactly one uncommon turning point
per four bars — met every one of them, and was heard as busy and scalar, with
a lead that wailed. The second stood on plain triads and a fifth-third-fifth
motif and was heard as naive. The third is 54% and 27% stepwise in its two
halves, most of its turning points count as uncommon by the spec's own
measure, and its information content runs above the spec's band, so those
targets are not applied to it. `verify:earworm` checks it for what it is made
of instead — one rhythmic cell, the repeat, held notes that are chord tones
and mostly colours, the semitone return from the hexatonic pole, the verse
pedal, the bridge in major thirds, a lead that never sinks under the pad — and
for the spec's range, length, rhythm and contour bands per four bars, which it
still meets, and that the lead plays its chorus as three-voice chords:
eighteen checks. The finding earworm.md quotes for its
turning-point rule — "less common average gradients between melodic turning
points" — is from Jakubowski et al. (*Psychology of Aesthetics, Creativity,
and the Arts* 11(2), 2017), who found it, together with more common global
contours, in earworm tunes against matched tunes and a pop corpus. That is a
statistic of a whole tune; the spec turned it into a count per four bars.

**The Summer We Never Had** is the second, built the way the simplest
dance records are: one loop, one hook, a theme for the break, and a single
bar of intro rising out of silence on the dominant (voices entering one by
one, an arpeggio doubling its speed, a snare roll, the mix opening from a
900 Hz lowpass). It is in F♯ minor, the aeolian mode earworm.md was
written for. The loop is eight bars, i, VI, iv, VII, then i, VI, iv, V7:
the first time the flat seventh, E, falls back to the tonic; the second time
the same bar is C♯7, the harmonic minor's dominant with its flat ninth and
flat thirteenth. Under the first three bars of each half the bass steps down
every half bar, F♯, E, D, C♯, B, A, the descending tetrachord that has
stood for lament since the seventeenth century (Rosand 1979), and the pad's
outer voices trade notes against it, so the background moves while the
melody holds. The hook is built on suspensions: every bar ends on a note
struck as a consonance and held over the barline while the harmony changes
under it (B becoming the sixth of D, C♯ the ninth of B minor, A the fourth
of E or the flat thirteenth of C♯7), then falling a step to a chord tone.
Between them it keeps sighing from D onto C♯, the flat sixth onto the
fifth; its peak is that D. It is scored by the generator's own `scoreMotif`
against the spec's bands (arch, one uncommon turning point, 88% stepwise,
an eight-semitone range, twenty notes in one rhythmic cell, a cadence on
the fifth, and in A′ on the third, held from the dominant into the tonic).
The lead plays the hook (the theme keeps its struck three-note chords)
with two inner voices written as lines (`voiceLead` in
songs/score.ts): an alto about a sixth below and a tenor about a tenth
below, each holding its note while it stays in the chord, moving on after
half a bar, by preference against the melody, and moving under the
melody's held notes when the chord changes beneath them. The
theme under the verse and the break is the Andalusian descent, i, VII, VI,
V, twice, and its melody is deliberately plain: a note, its upper
neighbour and the note again, each bar a step lower, walking down in tenths
over the bass, so the colour is left to the harmony.
The pluck plays the hook's first bar twice inside the theme before the lead
has it, and in the riffs becomes a second lead, a diatonic third or sixth
under the tune (in the harmonic minor over the dominant), dropping out of
any sixteenth where a held note would rub against the next chord. The last
dominant of the song does not come home: the outro enters on D, a deceptive
cadence, and reaches F♯ minor only in the final bar. It is voiced as an early-eighties darkwave record: the lead a polyphonic
brass patch, a square and a saw an octave apart whose filter swells open on
every note (no vibrato, no glide, no unison: a three-copy unison version
measured 27 cents of pitch wobble); the pad a string machine, two saws
through chorus and phaser; the bass a sequencer line of straight eighths on
the root; the beat motorik, the same bar over and over, kick on every beat,
closed hats on every eighth, the snare with a light clap under it into the
plate. (A gated room of its own, an impulse of held noise cut short, was
tried and removed: convolved with the snare it growled instead of
sounding like a room.) Mastered to about -12 LUFS integrated with
a true peak under -1 dBTP, the bass mono below 150 Hz.
Arousal predicted music-evoked nostalgia in Barrett et al. (2010). Nineteen
checks of its own in `verify:earworm`, and the shared song checks, which
both songs pass.

**Face My Face** is Copperboots' song, and it was not written in this
instrument: it is transcribed from its stereo master and restated on the
engine's four voices and drum machine.

What was measured, and how:

| | |
|---|---|
| tempo | a beat grid fitted to the low-band onsets of the whole file locks at 118.00 BPM, ninety bars (`scripts/recording/grid.py`) |
| key and chords | the strongest low pitch per sixteenth and chroma per bar: A minor; verse Am Am F F E E Am Am, the E major; chorus Dm E Am F, Dm E F–G |
| the riff | eighth notes, a melody note on each beat and a return to E on each off-beat: A E C E B E G♯ E, in two layers an octave apart, the upper wide and the lower in the centre |
| bass | a second-octave note over its sub-octave at about the same level and little above them; held, re-struck on the seventh sixteenth of each verse bar |
| drums | kick on all four beats, falling from 130 Hz to 46 in 20 ms, standing at full level for about 30 ms and then dropping 14 dB in the next 30; snare on two and four, its body at 156 Hz; a faint tick on the off-beat eighths, 45 dB down above 13 kHz; no drums at all in the intro |
| form | from the level curve and the harmony: breaks on the eighth bar of most sections, each a little different |

The riff is where the first transcription was wrong. It had the E as a held
drone under a four-note melody: at a sixteenth's resolution, a note re-struck
every beat with a long tail reads as one note. The song's author pointed out
that the line returns to the lower note after every note; onsets measured at
3 ms in the intro agree, the E's falling on sixteenths 2, 6, 10 and 14 of the
bar in three octaves. It is written that way now, and the E sits where it
measures: about 5 dB under the melody notes in the upper layer, level with
them in the lower.

The four patches — Mirror Riff, Mirror Riff Low, Mirror Pad, Mirror Bass —
and the kit are built from what the recording shows of each sound, and a
render is held against it, sound by sound:

| | recording | render |
|---|---|---|
| riff, upper layer, melody notes (bar 28, mid) | −23 to −32 dB | −29 to −31 dB |
| riff, upper layer, the E | −31 to −37 dB | −31 to −40 dB |
| riff, lower layer | −33 to −42 dB (one note −50) | −33 to −36 dB |
| bass between the drum hits, sub band against octave band | −1.7 dB | −2.3 dB |
| bass between the drum hits, 150–300 Hz against octave band | −9.9 dB | −9.4 dB |
| kick below 250 Hz, level 10 / 30 / 50 / 70 ms after its peak | −1 / −4 / −14 / −19 dB | −1 / −4 / −13 / −22 dB |

and bar by bar (`scripts/recording/features.py` and `compare.py`):

| | |
|---|---|
| chroma per bar, cosine | median 0.97, no bar under 0.8 |
| side-channel chroma per bar, cosine | median 0.97 |
| bass pitch class | the same in all 79 bars where there is a bass on one root (four intro bars and four breaks have none or a single stab; three bars split F and G) |
| low-band onset pattern per bar, cosine | median 0.96 |
| level per bar | correlation 0.95; 0.97 outside the seven break bars, where the recording has a voice and the render has not |
| band balance, 0–120 / –500 / –2k / –6k / –20k Hz | recording 41 / 22 / 17 / 11 / 9%, render 46 / 23 / 16 / 9 / 7% |
| side energy | recording 5.7%, render 5.8% |

The second version of those sounds matched the kick's decay time and lost
its punch: a kick that loses 20 dB in 57 ms as a plain exponential is 4 dB
down within 10 ms, and the recording's is not. It stands at full level for
about 30 ms and falls afterwards, the shape of a compressed kick, and that
plateau is the punch. The engine's kick now takes an optional hold for it.
The bass had the same fault in the other direction: measured between the drum
hits rather than across them, its sub-octave was 4 dB too quiet, and its
notes had no attack; it now has both.

The hat was the third thing wrong. The transcription had an eighth-note hat
through the intro and a snare roll into the groove, and the same hat, loud,
on every off-beat after that. The recording has neither in the intro: what
ticks there in the 6–9 kHz band is the riff's own attacks, 56 to 75 dB down,
and the hat written over them measured 35 to 50 dB louder. Its author said
there is no hat there. In the groove the off-beat tick is real but faint,
and the render's now measures −45 dB above 13 kHz against the recording's
−45. With the hat no longer filling the top of the spectrum, the render's
share above 6 kHz is 7% against the recording's 9%: that share was never
the hat's. The snare got the controls it lacked (the level, band and
length of its noise, a brighter layer for the wires) and sits within 3 dB of
the recording's in six of seven bands. The intro's rise turned out to be
mostly a filter opening, so the riff's cutoff now moves through those four
bars: its attacks above 6 kHz come up from −73 dB to −43, where the
recording's come from silence to −36; before, they stood at −45 throughout.

**The master.** Measured to ITU-R BS.1770, the recording sits at −14.0 LUFS
integrated with a true peak of −1.5 dBTP: the level Spotify normalises to,
under the ceiling it asks for
([Spotify for Artists](https://artists.spotify.com/help/article/loudness-normalization)).
The render is now at −14.1 LUFS and −2.1 dBTP, 12.1 LU from peak to loudness
against the recording's 12.5. It is not pushed further: once playback is
normalised a louder master is only a more compressed one, and loudness-matched
listening tests are mixed on whether listeners prefer more compression or
less (a DTU study of remasters found no preference for the less compressed
versions; Campbell, Paterson and van der Linde, JAES 2017, found it depends
on how the compression is set).

Where the parts overlap, from each rendered alone: above 500 Hz the riff (in
the verse) and the pad (in the chorus) have every octave to themselves by
more than 6 dB, which is where a hook wants to be. Below 250 Hz the kick and
the bass are within 6 dB of each other in all three octaves, and from 250 to
500 Hz four parts are. That is the crowded part of this mix, and of the
recording's, and it is left as measured. The synths' own energy under
150 Hz is 31 to 33 dB below the bass's, so a highpass on them would have
bought nothing and none was added.

A faint bed of hiss, about 45 dB under the mix, now runs through the song
(the Tape section's Hiss knob; zero removes it). The recording has none.
The idea that a shared noise floor glues parts together is studio practice
and no controlled listening test of it turned up, so this one is taste,
its author's, and is labelled as that. Because the hiss goes through the
tape stage, the whole mix is 45 ms later than without it.

**An experiment in space**, by ear and at the author's asking, not read off
the recording: a longer plate with more of the snare and pad in it, a
dotted-eighth ping-pong echo on the riff so the repeats fall between its
eighths, a highpass on each synth under its lowest note, the mix ducking
harder and more briefly under the kick, the riff a little darker under the
verses, and the pad's filter opening across each chorus. Against the
recording it costs little that the comparison can see: side energy goes
from 5.8% to 7.6% (recording 5.7%), the level curve from 0.95 to 0.94, and
loudness stays at −14.2 LUFS; the breaks are fuller, the spread of loudness
over 300 ms frames falling from 7.3 dB to 5.5 against the recording's 4.5.
Whether it sounds better is for ears. The commit before it has the plain
version.

What is still missing: **the voice.** There is a low sung vocal in the middle
of the mix whose fundamentals sit on the bass's harmonics, and without
separating the stems no pitch track of it could be trusted. The fills in the
break bars are a guess (the recording has activity there that could be a
snare, a voice or both). And the patches are reconstructions from harmonic
levels, envelopes and width, not the session's own presets: the riff's third
harmonic region, the bass above 150 Hz and the snare are the least certain.
Eleven checks in `verify:earworm` hold the file to the measured chart; the
composition checks the two written songs pass are not applied to it, because
it was not composed to them.

**The Quiet Queen** is the second transcription, also Copperboots', and the
first made by following `.claude/skills/song-reverse-engineering` from its
first step. It took eight versions, each after the author had listened:
separated stems, then the rhythm, then the low synth line, then a
transcription model's notes, then what of those notes to keep.

It is 196 bars at 136.00 BPM on a single four-bar loop in G-sharp minor (G♯m,
B, F♯, then E for six sixteenths and D♯ for ten; thirteen times the fourth
bar walks down E, D♯, C♯, B). The bass holds one note to the bar, the kick
is on sixteenths 0, 2, 6, 8 and 10, the snare on beats two and four with a
third stroke nearly as loud before the bar line, and there is no hat. The kit is out in bars
121–140, the voice sings alone in 165–172, bars 173–176 are silent, and the
loop starts again at bar 179, two bars off its old count.

The first two versions were measured on the mix alone, and their author said
of both that they did not sound like the song. They were right, and the
figures did not show it: bass, kit and balance agreed with the recording,
and a song is not recognised by those. The recording was then separated into
voice, bass, drums and the rest with Demucs (htdemucs; Rouard, Massa and
Défossez, "Hybrid Transformers for Music Source Separation", ICASSP 2023),
and each stem read on its own. What that showed:

- **The voice carries the tune and was missing.** Tracked with pYIN (Mauch
  and Dixon, ICASSP 2014) on the vocal stem, it sings two four-bar lines,
  each block of the song agreeing with one of them on 69 to 97% of its
  sixteenths, and a third two-bar line in the ending. All three are on the
  pluck track, on a synth: the pitches and lengths are the singer's, the
  slides, the words and the timbre are not.
- **The pad under the verses was invented.** The stem of everything else is
  37 to 48 dB down under most sung verse blocks. The chords written there in
  the earlier versions had been heard into the level of the mid band, which
  the voice was filling. They are gone.
- **A synth line nobody had written**: in the intro and wherever the voice
  rests, one low line struck in eighths, G♯2 for a bar, D♯3 turning through
  E3 down to C♯3, then A♯2 G♯2 F♯3 A♯2. The third version had it an octave
  up, held, in parallel fifths with an F natural: it had written the line's
  harmonics as notes (over A♯2 the stem has F4, A♯4, D5, F5; the "third"
  sits 14 cents flat, as a fifth harmonic does). The author heard a wrong
  key and wrong plucks; both were this.
- **The lead**, D♯5 C♯5 B4 falling to A♯4 and F♯4 in octaves, is in six
  blocks, and alone an octave higher in bars 137–140; it is near a triangle
  (20 dB less above 2 kHz than below), not the bright saw it was given.
- **The full section has chords after all, but not the ones first written**:
  G♯m, B with its fifth on top, F♯, E, and B over the bass's D♯.
- **The rhythm was wrong in two ways**, and the author heard both at once
  ("the whole rhythm falls apart"). The bass had been struck on sixteenths
  0, 6 and 12, from onsets of its 104 Hz partial in the mix: those were the
  kick, and the bass stem dips once a bar, at the bar line. And the kick had
  been given a 200 ms decay to follow a tail in the drum stem that was bass
  leaking into it; with strokes 220 ms apart that is a rumble, not a
  pattern. The stem's kick peaks 20 ms after the stroke and is 18 dB down at
  100 ms, and so is this one now.
- **The song grows.** The bass stem is 3 dB quieter for the first twenty
  bars than at the end, the voice 5 dB quieter in the first verse than in
  the last section. Both are written as velocities.

Each stem against the tracks that stand for it, rendered alone
(`scripts/recording/stems.py`):

| stem | level, recording / render | energy in the side channel |
|---|---|---|
| voice | −24.4 / about −24.4 dB | 27% / about 20% |
| everything else (lead, low line, chords) | −27.3 / about −26.5 dB | 50% / 39% |
| bass | −20.0 / −19.2 dB | 0.1% / 0% |
| drums | −24.7 / −24.5 dB | 1.0% / 0.1% |

And the whole mix:

| | recording | render |
|---|---|---|
| bass pitch class per bar | | the same in 93.2% of bars that are not silent |
| low-band onset pattern per bar, cosine | | median 0.97 |
| chroma per bar, cosine | | median 0.97, four bars under 0.8 |
| level per bar, over the 190 bars that are not silent | | correlation 0.90, mean offset +0.3 dB |
| band balance, 0–120 / –500 / –2k / –6k / –20k Hz | 43 / 27 / 17 / 7 / 6% | 42 / 30 / 17 / 6 / 5% |
| side energy | 12.6% | 9.4% |
| integrated loudness, true peak | −14.9 LUFS, −3.7 dBTP | −15.0 LUFS, −2.0 dBTP |

**The sixth version is not read by eye at all.** After five versions the
author still heard wrong notes, and every one of them had been reported with
matching levels. Two things were missing: a measure of the notes themselves,
and a way to get them that did not depend on reading a spectrogram. Basic
Pitch (Bittner et al., "A Lightweight Instrument-Agnostic Model for
Polyphonic Note Transcription and Multipitch Estimation", ICASSP 2022) now
transcribes each stem to notes (`scripts/recording/notes.py`); a vote over
the blocks that repeat keeps a note when at least half of them have it and
writes the tables in `songs/quietQueenNotes.ts` (`consensus.py --ts`); and
the rendered parts are transcribed by the same model and compared with the
stems cell by cell, a cell being one pitch on one sixteenth (`notecmp.py`).
What the model mishears, it mishears on both sides.

| stem against rendered part | version 5, by eye | version 6, generated |
|---|---|---|
| voice: stem's cells the render has / render's cells the stem has | 55% / 37% | 61% / 48% |
| lead and synths: the same | 28% / 39% | 45% / 61% |
| lead and synths, in the blocks where they play | 33–53% / 25–82% | 56–86% / 59–83% |
| bass | 89% / 59% | unchanged |

What it changed: the sung lines are syllables on sixteenths 0, 2, 6, 10 and
14 with gaps between, where one long note per pitch had been written; the
lead has a G♯4 it lacked and three notes a sixteenth or two earlier; under
the lead and in the full section the synth pulses chords (G♯m, B, F♯, B over
D♯) an octave lower than written; the intro line is in octaves; the high
voice of bars 129–136 and a second voice in the ending are there at all.
The figures are still far from 100%: part of that is the model (it hears
harmonics as notes and splits held notes), part is real.

The generated version was then heard, and three things in it were wrong
that its figures favoured. The voice, struck again wherever the model heard
a syllable, was out of rhythm: the held lines from pYIN, which the author
had accepted two versions earlier, are back. The synths, written as the
model's notes came, were chopped into pieces: they are joined into held
notes (`consensus.py --legato`). And the cadence of the low line leapt up
to F♯3 with holes around it where the recording falls by step: pYIN on that
stem reads A♯2 G♯2 F♯2 and back to A♯2, a quarter each, and that is what
plays. The division of labour that came out of it is in the skill: one-voice
lines from a pitch tracker, chords from the transcription model, both voted
over the blocks that repeat, and nothing the author has accepted is
regenerated by a new method.

**The ninth version is about the sounds, with the voice's line muted**, as
its author asked: the track is written as before and its mute is on. It was
made twice. The first attempt matched each synth's spectrum to its stem
(`scripts/recording/timbre.py`, which sets one held note of a stem beside
the same note of the render), opened the low synth's filter and gave it a
resonant band to reach the stem's level above 1.4 kHz, added a saw to the
lead, and laid a bed of noise under the lead sections because the
recording's top octave stands 10 dB higher there between the drum hits. Its
author's answer: there are no buzzing synths in this song, the noise had
been taken too literally, and everything was wrecked. That commit is
reverted. What a stem holds above 1.4 kHz is also reverb, echo and whatever
the separation left there, and a spectrum matched with a brighter waveform
is a different instrument. What is kept from it is what makes the sounds
softer or is plainly measured:

| | recording's stem | version 8 | now |
|---|---|---|---|
| bass, second / third / fourth partial under the fundamental | 8–13 / 26–38 / 35–41 dB | 6 / 10 / 13 | 12 / 25 / 38 |
| bass, the octave above 350 Hz against the octave of the fundamental | −31 to −35 dB | −6 | −38 |
| low synth, octaves from 177 Hz to 5.6 kHz, against the loudest | −0 −2 0 −7 −16 | 0 −4 −8 −11 −20 | 0 −4 −6 −18 −33 |

- **The bass was a bright saw and is now nearly a sine**, as its stem is.
  Its filter was set at 340 Hz, but the filter envelope's amount is added
  to the cutoff in hertz, 12 kHz at 1: the 0.06 the patch carried held the
  filter at 630 Hz. For the same level in its stem it sits 5.7 dB lower in
  the mix.
- **The low synth** had the same fault, its filter standing near 2.8 kHz.
  It is still two saws, under a still filter at 1.3 kHz with some
  resonance: closer to the stem up to 1.4 kHz, and darker than the stem
  above, on purpose.
- **The lead keeps its two triangles.** It was 4 to 6 dB too loud against
  its stem and is lowered.
- **Filters, effects and noise are done as they were for Face My Face**,
  which its author pointed back to: as mix decisions made at their asking,
  not as things read off the recording, and labelled so. The low synth
  opens through the first four bars, sits back under the first verse and
  is fully open where it stands alone; the lead is open in its blocks and
  the chords under it sit a little back; the chords open bar by bar across
  each eight bars of the full section and of the last verses, and close
  over the last four bars. The space is that song's too: a longer plate
  and a dotted-eighth echo that crosses between the channels (feedback
  0.36). And the noise is that song's faint bed of tape hiss, about 45 dB
  under the mix (the Hiss knob; zero removes it), where the reverted
  attempt had laid a loud bed of its own under the lead sections and a
  first redo had put bursts on the bar lines. Because the hiss goes
  through the tape stage, the whole mix is 45 ms later than without it.
- **The echo could run away, and no longer can.** While voicing, a
  feedback of 0.65 grew without end. The lowpass inside the echo's loop
  had the default Q, which for a lowpass is a 2 dB peak just under the
  cutoff: a gain of 1.25 on every pass, so any feedback over 0.64 was a
  loop gain above one, inside the 0.85 the control allows. The peak is
  removed (Q of −3 dB). The lead alone with the feedback at 0.8: the old
  engine ends pinned at −3.8 dB, also through sixteen bars in which the
  lead does not play; the new one holds the lead's own level and those
  bars fall to −81 dB. Every song's echo loses that peak: forty bars of
  Face My Face differ by −29.7 dB of the signal between the two engines
  (two renders of one engine differ by −82 dB) and its level by 0.01 dB.

Section by section the synth stem and its render are within about 2 dB of
each other, except the first lead block (render 4 dB over). With the
voice muted the render is quieter than the recording, about −17 against
−14.9 LUFS; the tables above are of the eighth version, with the voice.

What is still not the song, and no figure above says otherwise:

- A synth stands where a person sings. Above 6 kHz the voice line is 8 dB
  short of the vocal stem: there are no consonants.
- The high voice in bars 129–136 is not written (sparse, and it did not
  track), nor whatever sounds 10 dB under the intro's level in the stem of
  everything else under some verse blocks (29–36, 69–76, 101–108); it may be
  the voice leaking into that stem.
- The kit is 4 dB over the drum stem between 500 and 2000 Hz and 6 dB under
  it between 150 and 500.
- The lead's echo is drier than the recording's, where one note's band is
  still 10 dB under its peak a bar later, and the synths are narrower than
  their stem (about 39% side energy against 50%).
- In bars 138-139 the lead's stem has a C♯6 for three eighths before the
  D♯6. It is not written: the lead was accepted as it is.
- A separated stem is an estimate. Demucs put part of the lead into the
  vocal stem in three blocks, so the lead's level is known less well than
  the rest.

What the skill did not foresee the first time, and now says: the grid fit
can land on an off-beat when most of a kick pattern is off the beat; a loop
does not have to resume on its old count after a break; a kick's click reads
as a hat above 13 kHz; `sounds.py` assumes four on the floor; and, the
expensive one, **a mix cannot tell a voice from a pad in the same band:
separate the stems first**.

## Keys: a piano that harmonises as you play

**Keys** (a tab above the sequencer, or at the bottom on a phone) is a keyboard
with a band behind it. Play a melody and a chord is chosen for it as you play:
a pad holds the chord, a bass plays its root, and, if you ask, one or two
harmony voices sit under each note. The chord, its Roman numeral, the
progression so far and the chords the model would choose next are on screen,
and any chord in the key can be tapped to play it now; the harmony carries on
from there.

Play it with the mouse or a finger (several at once, drag for a glissando,
strike lower on a key for louder), the computer keyboard (A W S E D F T G Y H
U J K, as in Ableton Live, Z/X for the octave, C/V for velocity), or a MIDI
keyboard with a sustain pedal. Key, scale and progression style are shared
with the generator, so a song generated afterwards is in the key you were
playing in.

**Without the clock** a chord changes when a note asks for it. **With it**
(Play) the chords move on a harmonic rhythm of half a bar, a bar or two bars,
with a motorik beat or a click and a bass in held notes, eighths, octaves or
root-fifth. **Rec** records from the next bar line and **→ SEQ** puts the take
into the sequencer — melody on the lead, voices on the pluck, chords on the
pad, the bass and the beat, with the sounds they were played on — so MIDI and
WAV export work on it.

**How the chord is chosen.** The model is MySong's (Simon, Morris & Basu,
*CHI* 2008): chords are the hidden states of a Markov chain, the melody heard
over each is the observation, and one weight on the observation — their "jazz
factor", the **Melody** knob here — trades "chords that very closely fit the
input notes" against "good chord progressions". Two things differ, and the
code says so. MySong runs Viterbi over a finished recording; a piano cannot
wait, so each chord is the best one given the chord already sounding, with a
grace window of an eighth note in which a note played on the downbeat can
still correct the chord that downbeat was given. And MySong learned its
tables from 298 lead sheets; these are written by hand, each from a source:

| table | from |
|---|---|
| a note's fit to a chord | chord tones first, equally (earworm.md §6 groups root, third and fifth); the available tensions and avoid notes of chord-scale theory (Levine, *The Jazz Theory Book*, 1995) |
| root motion | Meeùs, *Music Theory Online* 6(1), 2000: a fifth down, a third down and a second up are "dominant" progressions; preferred, not required, since rock harmony is less directional (earworm.md §3.2) |
| chord frequency | earworm.md §3.2: I, IV, V, ♭VII and ♭VI common; ii and iii rare |
| chords per mode | the generator's own palettes, plus borrowings when **Colour** is on: the major V in minor, ♭VII, iv and the secondary dominants in major |
| pad voicing | the voicing that moves least (Tymoczko, *A Geometry of Music*, 2011), under the melody |

Three or more notes struck together that spell a triad (or a triad and its
seventh) are taken as the player's own chord, in the key or not. Between chord
changes in a long slot, a note reached by step from a chord tone is a passing
note and leaves the chord alone; only a clash moves it.

**What it measures.** On the generator's own hooks, 192 of them across all
twelve scales, played against the clock a chord a bar:

| | |
|---|---|
| melody notes on beats 1 and 3 that are chord tones of the live chord | 98.0% (the chords the hooks were written over: 90.4%) |
| hooks whose strong beats fit the live chords at least as well as their own | 96.9% |
| bars whose live chord shares the root of the written one | 48.3% — a different harmonisation, not a worse one |
| pad motion per chord change | median 3 semitones, 90th percentile 6 |
| hand-played triads recognised, every chord of every mode, every key, every inversion | 100% |
| decision time per note | median about 0.001 ms |

*Ode to Joy* comes out I – IV – V – I and ends on the tonic; the G♯ in
*Greensleeves* gets E major. All of it is in `npm run verify:earworm`.

**Auto key** follows which seven notes you are playing, not which of them is
home. The Krumhansl–Schmuckler algorithm (Krumhansl & Kessler's probe-tone
profiles, *Psychological Review* 89(4), 1982) named the exact key of only
7 of 32 Aeolian and Ionian leads from this generator — its melodies lean on
the third, the fifth and the colour degrees by design, and correlation on
melodies confuses relative and neighbouring keys (Temperley, *Music
Perception* 17(1), 1999). The collection of seven notes, which is what
decides the chords, it finds from eight bars of a generated lead in 71% of
songs; the tonic is then wherever the Scale setting puts it.

## Holding a hook

Found a melody worth keeping? **Hold** pins it. Generating again keeps it note
for note and rebuilds everything else around it — including into a different
song form, so a line found in Hook Phrase mode grows into a full song without
rolling the dice on it again.

Each track also has a **↻** that rebuilds only that part, against the same
chords, tempo, hook and kick pattern.

## Getting it out

- **MIDI** — a type 1 Standard MIDI File, one track per instrument, drums on
  channel 10 with General MIDI percussion keys, velocities carrying the
  arrangement's dynamics.
- **WAV** — rendered offline through the same engine and scheduler the
  transport uses, so what you export is what you heard.
- **Presets** — a JSON file carrying the patches, the effects and the generator
  settings, so a file restores the whole state.

MIDI files written by Catafalque import back as songs, not just as patches. A preset
file now also carries the mixer and a song's moves, so a MIDI file and a
preset file together are a whole song: `npm run export:song -- "NAME" DIR`
writes both for a built-in one, and `exports/face-my-face/` holds them for
the transcription. An imported song used to come back one sixteenth too long
whenever its last note ran to the final bar line; it is now whole bars.

## Running it

```bash
npm install
npm run dev
```

No API key needed. The Gemini features (naming and patch suggestions) are
optional and ask for a key in the app if you want them; the sequencer, the
generator and every export work without one.

```bash
npm run build            # production bundle
npm run verify:earworm   # the 122 conformance checks
npm run typecheck
npm run mix              # render a song headlessly and measure it
```

`npm run mix -- out.wav --builtin Anemoia --bars 0` renders the built-in song
whole. Offline rendering schedules two bars at a time and detaches each voice
when it finishes, so its cost grows with the length of a song rather than with
the square of it — sixteen bars of Anemoia went from 34 s to 13.6 s.

One caveat on reproducibility: in the Chromium this was measured with, two
renders of the same song are not always identical. Some runs diverge from
about 0.75 s, mostly between 500 Hz and 6 kHz — the original engine does it
too — so null tests here compare against the spread of repeated renders, not
against a single one.

`npm run mix` renders through Chromium and reports peak, RMS, crest factor,
clipping, loudness spread, stereo correlation, side energy and band balance,
then writes a WAV. It is how every mix claim in the commit history was arrived
at.

## On phones

The layout collapses to one column below 1024 px: the sequencer or the piano
fills the screen, the two side panels become drawers behind a bottom tab bar,
and transport and generate stay on the top bar where they are always
reachable. The piano shows as many keys as fit at about 30 px each, and its
less-used controls fold behind **More**.
Knobs and faders use pointer events with pointer capture, so they work under a
finger.

## Layout

```
services/
  earwormGenerator.ts   scales, chords, the hook search, arrangement rendering
  earwormAnalysis.ts    the measurement layer — contour, intervals, expectation
  audioEngine.ts        synthesis, effect buses, mastering chain, held notes for the piano
  liveHarmony.ts        chords for a melody as it is played: the model, key finding, voicing
  keysEngine.ts         the piano's band: pad, bass, voices, beat, clock and recording
  songScheduler.ts      one step-scheduling path, shared by transport and render
  offlineRender.ts      OfflineAudioContext rendering for export and measurement
  songExport.ts         MIDI and WAV writing, MIDI and preset reading
components/
  Piano.tsx             the playable keyboard
  KeysModule.tsx        the piano module's screen
songs/
  score.ts              what the written songs share: spelling, chords, pad, harmoniser
  anemoia.ts            the first written song: its score, harmony and tape moves
  summer.ts             the second
  faceMyFace.ts         Copperboots' "Face My Face", transcribed bar by bar from its recording
  quietQueen.ts         "The Quiet Queen", the second transcription, made by following the skill
  quietQueenNotes.ts    its chords, generated from Basic Pitch's transcription of the stems
  arrangement.ts        song forms
  harmonyPresets.ts     progressions and voice-leading styles
scripts/
  verifyEarworm.ts      the conformance suite
  measureMix.mjs        headless mix measurement
  recording/            a recording's beat grid (grid.py), its chart (chart.py), exact note
                        onsets (onsets.py), what each sound measures like (sounds.py, and timbre.py for one note of a stem against the render), a
                        spectrogram with the grid on it, and a render compared against it
                        (features.py, compare.py). Python: numpy, scipy, librosa, soundfile
.claude/skills/
  song-reverse-engineering/   the method for turning a recording into a built-in song, as a skill
earworm.md              the specification everything above is checked against
```

## What this is not

Not a DAW, not a plugin host, and not a model — there is no neural network
here, only a scoring function and a search. It will not write you a song you
could not have written; it will write you a hundred that satisfy a stated
definition of a hook, quickly, and show its working.

---

<div align="center">
<sub>Built with Claude Code. Every number in this file is produced by a command in it.</sub>
</div>
