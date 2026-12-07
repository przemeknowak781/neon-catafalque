
import { InstrumentParams, GlobalFXParams, Track, TrackType } from "./types";

export const DEFAULT_BPM = 109;

/**
 * Mixer levels, in one place.
 *
 * These used to be written twice: once in INITIAL_TRACKS and again, three to
 * four times louder, inside the generator. Generating a song therefore threw
 * away the calibrated mix and drove the master chain into clipping — a render
 * measured +3.2 dBFS with 3.3% of samples pinned at full scale. Both the
 * initial tracks and the generator now read these.
 *
 * Rebalanced against a render: the drum voices bypass the 0.5 instrument
 * multiplier that every synth note passes through, so a kick at 0.85 sat some
 * 19 dB above a lead at 0.2. Half the mix's energy was below 120 Hz and the
 * chorused, stereo parts — the ones that make the genre sound like itself —
 * were inaudible under it.
 */
export const MIX_LEVELS: Record<TrackType, number> = {
  lead: 0.42,
  pluck: 0.45,
  pad: 0.3,
  bass: 0.32,
  fx: 0.2,
  hihat: 0.62,
  snare: 0.78,
  kick: 0.5,
};

export const SCALE_NOTES = [
  'C1', 'D1', 'D#1', 'F1', 'G1', 'G#1', 'A#1',
  'C2', 'D2', 'D#2', 'F2', 'G2', 'G#2', 'A#2',
  'C3', 'D3', 'D#3', 'F3', 'G3', 'G#3', 'A#3',
  'C4', 'D4', 'D#4', 'F4', 'G4', 'G#4', 'A#4',
  'C5'
];

/**
 * Lead. Retuned against the actual note rate: the hook plays roughly five
 * notes a bar, so at 130 BPM a note lasts around 115 ms. The old envelope had
 * a 900 ms release and a 450 ms decay, so each note sustained across the next
 * six or seven and the line turned to porridge. subLevel was 0.73, putting a
 * strong octave-below under every lead note right on top of the bass, and a
 * 40 ms glide smeared the pitch of a part whose whole job is a memorable
 * contour.
 */
export const DEFAULT_LEAD_PARAMS: InstrumentParams = {
  osc1Wave: 'sawtooth',
  osc2Wave: 'sawtooth',
  detune: 9,
  subLevel: 0.2,
  noiseLevel: 0.03,
  cutoff: 2100,
  resonance: 7.5,
  filterEnvAmount: 0.72,
  attack: 0.008,
  decay: 0.22,
  sustain: 0.32,
  release: 0.28,
  filterAttack: 0.02,
  filterDecay: 0.2,
  filterSustain: 0.3,
  filterRelease: 0.25,
  glide: 0,
  vibratoRate: 4.8,
  vibratoDepth: 9,
  // Chorus is the genre's signature: detuned saws smeared wide. The lead sits
  // slightly right of centre so it is not fighting the pad for the middle.
  chorusMix: 0.42,
  drive: 0.28,
  pan: 0.12,
  reverbSend: 0.34,
  delaySend: 0.22,
  // A gentle phaser on the lead, so the effect is present on the patch the app
  // opens with rather than only on the patches that name it.
  phaserSend: 0.5,
  // Five detuned saws. A square against a saw at a fixed interval reads as a
  // chip; a stack that beats against itself reads as an analogue lead.
  unison: 5,
  unisonDetune: 17,
};

export const DEFAULT_BASS_PARAMS: InstrumentParams = {
  osc1Wave: 'sawtooth',
  osc2Wave: 'sine',
  detune: 0.05,
  subLevel: 0.8,
  noiseLevel: 0.02,
  cutoff: 420,
  resonance: 2,
  filterEnvAmount: 0.25,
  attack: 0.006,
  decay: 0.18,
  sustain: 0.75,
  release: 0.14,
  filterAttack: 0.05,
  filterDecay: 0.2,
  filterSustain: 0.8,
  filterRelease: 0.2,
  glide: 0,
  vibratoRate: 0,
  vibratoDepth: 0,
  // §4: "prominent, steady ostinato; mild chorus/saturation". Dry and centred
  // — the bass is the anchor, and anchors do not wander.
  chorusMix: 0.06,
  drive: 0.34,
  pan: 0,
  reverbSend: 0,
  delaySend: 0,
  unison: 2,
  unisonDetune: 7,
};

export const DEFAULT_PAD_PARAMS: InstrumentParams = {
  osc1Wave: 'sawtooth',
  osc2Wave: 'triangle',
  detune: 11,
  subLevel: 0.12,
  noiseLevel: 0.02,
  cutoff: 900,
  resonance: 1.2,
  filterEnvAmount: 0.2,
  attack: 0.7,
  decay: 1.0,
  sustain: 0.75,
  release: 1.2,
  filterAttack: 0.9,
  filterDecay: 0.8,
  filterSustain: 0.7,
  filterRelease: 1.0,
  glide: 0,
  vibratoRate: 3.6,
  vibratoDepth: 7,
  // §4 "space: long reverb tails + modulation as mood glue". The pad is the
  // widest thing in the mix and carries most of the plate.
  chorusMix: 0.85,
  drive: 0.12,
  pan: -0.1,
  reverbSend: 0.62,
  delaySend: 0.1,
  // A slow flange under the pad — §4's "modulation as mood glue" on the widest
  // element, where the sweep reads as movement rather than as an effect.
  flangerSend: 0.45,
  unison: 4,
  unisonDetune: 22,
};

export const DEFAULT_PLUCK_PARAMS: InstrumentParams = {
  osc1Wave: 'sawtooth',
  osc2Wave: 'square',
  // 0.08 cents is not a detune. Two square waves that far apart beat once
  // every twenty seconds, so the patch was a single square wave — which is
  // exactly what a chiptune is.
  detune: 13,
  subLevel: 0.08,
  noiseLevel: 0.015,
  cutoff: 900,
  resonance: 11,
  filterEnvAmount: 0.75,
  attack: 0.002,
  decay: 0.22,
  sustain: 0.06,
  release: 0.28,
  filterAttack: 0.004,
  filterDecay: 0.16,
  filterSustain: 0.08,
  filterRelease: 0.14,
  glide: 0,
  vibratoRate: 0,
  vibratoDepth: 0,
  // Answers the hook from the opposite side, wet enough to sit behind it.
  chorusMix: 0.35,
  drive: 0.22,
  pan: -0.42,
  reverbSend: 0.5,
  delaySend: 0.34,
  unison: 3,
  unisonDetune: 15,
};

export const DEFAULT_GLOBAL_FX: GlobalFXParams = {
  delayTime: 0.34,
  delayFeedback: 0.38,
  reverbMix: 0.5,
  // Mastering. Width above 1 pushes the chorus and the plate out past the
  // speakers while leaving the kick and bass where they are; the shelves take
  // a little weight off the bottom and put some air back on top, which is
  // where a render measured this mix as thin.
  width: 1.35,
  lowShelf: -1.5,
  airShelf: 3.0,
  glue: 0.4,
  masterDrive: 0.22,
  // Effects. The phaser is on gently by default because it is the treatment
  // documented on the record the lead patch reconstructs; the flanger sits
  // just under it, per §4's "chorus/flanger as mood glue".
  phaserMix: 0.65,
  phaserRate: 0.35,
  flangerMix: 0.55,
  flangerRate: 0.22,
  flangerFeedback: 0.5,
  delayDivision: 0.75,
  delayPingPong: true,
  reverbSize: 2.4,
  reverbDamp: 0.25,
  sidechain: 0.3,
  sidechainRelease: 0.16,
  // Returns. The chorus is the instrument on a Juno patch rather than an
  // effect over it, so it comes back at full level; the echo sits under the
  // dry signal, which is what keeps repeats from crowding the hook.
  chorusMix: 1.0,
  delayMix: 0.9,
  delayDamp: 2600,
  reverbPreDelay: 0.028,
  phaserDepth: 0.5,
};

/**
 * Preset banks, built from documented sounds rather than invented names.
 *
 * Sources for the three that are actually cited:
 *  - Polymoog 280A "Vox Humana": the factory preset Gary Numan bought the
 *    instrument for, and the high string part on "Cars" (1979). Numan's own
 *    account, plus a phaser and studio plate reverb on the record.
 *  - Moog Source: the melody and the bassline on New Order's "Blue Monday"
 *    (1982), driven by Sumner's sequencer, over an Oberheim DMX.
 *  - Roland Juno-106: one DCO per voice, and a built-in chorus that is the
 *    defining part of its sound rather than an effect on top of it.
 *
 * Honesty about the rest: these are reconstructions from the documented
 * character of each instrument, made with the oscillators, filter and effects
 * this engine actually has. They are not sampled, measured or A/B'd against
 * the originals. Where a name refers to a band rather than a machine it
 * describes a genre convention, not a verified patch — searching did not
 * confirm which synths Clan of Xymox or the Sisters of Mercy used on record,
 * so no preset here claims to be theirs.
 */
export const INSTRUMENT_PRESETS: Partial<Record<TrackType, Record<string, InstrumentParams>>> = {
  lead: {
    // Face My Face, the riff's upper layer, built from what the recording
    // shows of it. Its harmonics fall like a saw's to about 3 kHz and faster
    // above (880 Hz 0 dB, 1760 -4, 2640 -13, 3520 -16 in bar 28): two saws
    // under a filter a little above 3 kHz. It is nearly as strong in the
    // side channel as in the middle, so a small unison stack and the chorus.
    // A note is at full level within 10 ms and its envelope beats several
    // times a second: the saws are a good few cents apart. Six voices,
    // because the melody note holds while the E is struck over it.
    'Mirror Riff': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 12, drift: 3,
      unison: 2, unisonDetune: 12,
      subLevel: 0, noiseLevel: 0.003,
      cutoff: 3300, resonance: 0.8, filterEnvAmount: 0.08,
      attack: 0.004, decay: 0.25, sustain: 0.8, release: 0.28,
      filterAttack: 0.004, filterDecay: 0.3, filterSustain: 0.7, filterRelease: 0.3,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.55, drive: 0.06, pan: 0,
      reverbSend: 0.38, delaySend: 0.34, phaserSend: 0,
      polyphony: 6,
      filterDrive: 0.12, lowCut: 380,
    },
// The Quiet Queen's lead, from the 'other' stem where it plays alone
    // (bars 137-140): 20 dB less above 2 kHz than between 500 and 2000 Hz,
    // so close to a triangle; wide, so chorused.
    'Queen Lead': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'triangle', detune: 8, drift: 3,
      unison: 2, unisonDetune: 10, subLevel: 0, noiseLevel: 0.002,
      cutoff: 2200, resonance: 0.8, filterEnvAmount: 0.05,
      attack: 0.01, decay: 0.3, sustain: 0.85, release: 0.3,
      filterAttack: 0.01, filterDecay: 0.3, filterSustain: 0.8, filterRelease: 0.3,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.85, drive: 0, pan: 0, reverbSend: 0.6, delaySend: 0.5, phaserSend: 0,
      polyphony: 6, lowCut: 300,
    },
    // The Quiet Queen. A synth standing where a low voice sings alone: a
    // triangle and a sine, a slow attack, and vibrato that comes in late,
    // as a held sung note's does. Not an imitation of the singer.
    'Queen Voice': {
      ...DEFAULT_LEAD_PARAMS,
      // The vocal stem holds as much between 500 and 2000 Hz as below 500,
      // and 9 dB less above: a saw under a filter near 2.4 kHz, not a triangle.
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 4, drift: 3,
      unison: 1, unisonDetune: 0, subLevel: 0, noiseLevel: 0.012,
      cutoff: 3200, resonance: 2.5, filterEnvAmount: 0.1, lowCut: 280,
      attack: 0.03, decay: 0.4, sustain: 0.85, release: 0.22,
      filterAttack: 0.03, filterDecay: 0.4, filterSustain: 0.7, filterRelease: 0.25,
      glide: 50, vibratoRate: 5.2, vibratoDepth: 14, vibratoDelay: 0.25, lfoToFilter: 0,
      chorusMix: 0.5, drive: 0.05, pan: 0, reverbSend: 0.38, delaySend: 0.08, phaserSend: 0,
    },
        // Polymoog 280A. A preset-based, fully polyphonic instrument: the patch is
    // a chorused string-voice, not a filter sweep, so the filter barely moves
    // and the character lives in the detuned stack and the modulation.
    'Vox Humana': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'triangle', detune: 16,
      unison: 6, unisonDetune: 26,
      subLevel: 0.1, noiseLevel: 0.01,
      cutoff: 3400, resonance: 1.6, filterEnvAmount: 0.12,
      attack: 0.12, decay: 0.6, sustain: 0.85, release: 0.7,
      filterAttack: 0.3, filterDecay: 0.6, filterSustain: 0.8, filterRelease: 0.6,
      vibratoRate: 5.2, vibratoDepth: 24, lfoToFilter: 0.05,
      chorusMix: 0.95, drive: 0.1, pan: 0.05,
      reverbSend: 0.62, delaySend: 0.18,
      // The phaser is the one documented part of this signal chain: "Cars" was
      // recorded through one, widely reported as an MXR Phase 90.
      phaserSend: 0.9,
    },
    // Moog Source: monophonic, one filter, and a sequencer hammering it. Short,
    // resonant, and the same every time — which is the point of a sequence.
    'Source Sequence': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 7,
      unison: 2, unisonDetune: 9,
      subLevel: 0.35, noiseLevel: 0.02,
      cutoff: 1100, resonance: 12, filterEnvAmount: 0.85,
      attack: 0.004, decay: 0.14, sustain: 0.18, release: 0.14,
      filterAttack: 0.006, filterDecay: 0.11, filterSustain: 0.12, filterRelease: 0.12,
      glide: 0, vibratoDepth: 0,
      chorusMix: 0.15, drive: 0.45, pan: 0.1,
      reverbSend: 0.2, delaySend: 0.3,
    },
    // Juno-106 archetype: a single DCO per voice, kept deliberately plain, with
    // the chorus doing the work. Minimal filter movement is the whole idea.
    'Juno Cold': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 5,
      unison: 3, unisonDetune: 12,
      subLevel: 0.25, noiseLevel: 0,
      cutoff: 2600, resonance: 2.5, filterEnvAmount: 0.2,
      attack: 0.02, decay: 0.4, sustain: 0.6, release: 0.45,
      filterAttack: 0.05, filterDecay: 0.4, filterSustain: 0.6, filterRelease: 0.4,
      vibratoRate: 4.2, vibratoDepth: 11, lfoToFilter: 0.12,
      chorusMix: 0.98, drive: 0.08, pan: -0.06,
      reverbSend: 0.45, delaySend: 0.2,
    },
    'Ice Pick': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'square', osc2Wave: 'sawtooth', detune: 22,
      unison: 4, unisonDetune: 20,
      subLevel: 0.12, noiseLevel: 0.05,
      cutoff: 700, resonance: 16, filterEnvAmount: 0.95,
      attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.2,
      filterAttack: 0.003, filterDecay: 0.13, filterSustain: 0.05, filterRelease: 0.15,
      chorusMix: 0.3, drive: 0.4, pan: 0.18,
      reverbSend: 0.4, delaySend: 0.4,
    },
    'Blade Chorus': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 14,
      unison: 7, unisonDetune: 32,
      subLevel: 0.18, noiseLevel: 0.02,
      cutoff: 1900, resonance: 6, filterEnvAmount: 0.6,
      attack: 0.03, decay: 0.35, sustain: 0.45, release: 0.5,
      filterAttack: 0.05, filterDecay: 0.35, filterSustain: 0.4, filterRelease: 0.4,
      chorusMix: 0.9, drive: 0.35, pan: 0,
      reverbSend: 0.5, delaySend: 0.28,
      phaserSend: 0.35,
    },
    'Ether Glide': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'sawtooth', detune: 19,
      unison: 5, unisonDetune: 24,
      subLevel: 0.14, noiseLevel: 0.01,
      cutoff: 2200, resonance: 4, filterEnvAmount: 0.35,
      attack: 0.2, decay: 0.7, sustain: 0.8, release: 1.1,
      filterAttack: 0.35, filterDecay: 0.7, filterSustain: 0.7, filterRelease: 0.9,
      glide: 190, vibratoRate: 4.6, vibratoDepth: 34,
      chorusMix: 0.92, drive: 0.06, pan: -0.14,
      reverbSend: 0.75, delaySend: 0.34,
      flangerSend: 0.75,
    },
    // Anemoia. An original patch, not a reconstruction, and the fourth by
    // this name. The first, a saw and a pulse seven cents apart with a
    // delayed vibrato and a glide, was heard as wailing: near 1 kHz those
    // seven cents beat at about 4 Hz, a tremolo under the vibrato. The second,
    // a square and a triangle an octave apart, sounded like an ocarina; the
    // third, a locked saw and square through a resonant filter, was a lead
    // that stood in front of the song instead of inside it. This one is a
    // blurred pluck that plays the melody as block chords: struck, decaying
    // to almost nothing, its release left long and sent into the chorus, the
    // delay and the plate, so every chord smears into the next. Eight voices,
    // because the song writes three at a time and lets them ring.
    'Afterimage': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'triangle', detune: 6,
      unison: 1, unisonDetune: 0,
      subLevel: 0, noiseLevel: 0.006,
      cutoff: 1050, resonance: 1.6, filterEnvAmount: 0.3,
      attack: 0.004, decay: 1.25, sustain: 0.08, release: 1.1,
      filterAttack: 0.003, filterDecay: 0.32, filterSustain: 0.05, filterRelease: 0.6,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.3, drive: 0.06, pan: 0,
      reverbSend: 0.52, delaySend: 0.3, phaserSend: 0,
      polyphony: 8,
    },
    // The Summer We Never Had. Original. A polyphonic brass lead in the manner
    // of an early-eighties polysynth brass patch: a square and a saw an octave
    // above it (no shared partials, so no beating; a three-copy unison version
    // measured 27 cents of pitch wobble and was dropped), the drift off, no
    // vibrato, no glide, since the hook is played as three-note chords. What
    // makes it brass is the filter: closed at rest and swelling open over the
    // first 60 ms of each note before settling, the "blat" of a section.
    // A plate and a dotted-eighth echo behind it, as the records of the
    // decade had.
    'Prism Brass': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'square', osc2Wave: 'sawtooth', detune: 1200, drift: 0,
      unison: 1, unisonDetune: 0,
      subLevel: 0.06, noiseLevel: 0.004,
      cutoff: 1250, resonance: 1.6, filterEnvAmount: 0.52,
      attack: 0.02, decay: 0.7, sustain: 0.6, release: 0.4,
      filterAttack: 0.06, filterDecay: 0.5, filterSustain: 0.3, filterRelease: 0.32,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.12, drive: 0.18, pan: 0,
      reverbSend: 0.44, delaySend: 0.28, phaserSend: 0,
      polyphony: 8,
    },
    // The Summer We Never Had. Original. A singing mono lead: a saw and a
    // square locked at one pitch with the drift off, so nothing beats; a
    // short glide between notes, a vibrato of five cents that arrives a
    // third of a second into a note, a bright filter with a little bite, and
    // drive. One voice, so the line phrases.
    'Signal Flare': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 0, drift: 0,
      unison: 1, unisonDetune: 0,
      subLevel: 0.1, noiseLevel: 0.004,
      cutoff: 2600, resonance: 2.5, filterEnvAmount: 0.3,
      attack: 0.012, decay: 0.5, sustain: 0.7, release: 0.3,
      filterAttack: 0.01, filterDecay: 0.4, filterSustain: 0.4, filterRelease: 0.3,
      glide: 45, vibratoRate: 5.4, vibratoDepth: 5, vibratoDelay: 0.35, lfoToFilter: 0,
      chorusMix: 0.15, drive: 0.28, pan: 0,
      reverbSend: 0.38, delaySend: 0.34, phaserSend: 0,
    },
    'Long Exposure': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 9,
      unison: 5, unisonDetune: 18,
      subLevel: 0, noiseLevel: 0.005,
      cutoff: 2600, resonance: 1.1, filterEnvAmount: 0.3,
      attack: 0.04, decay: 0.9, sustain: 0.6, release: 0.6,
      filterAttack: 0.03, filterDecay: 0.6, filterSustain: 0.35, filterRelease: 0.5,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.35, drive: 0.12, pan: 0,
      reverbSend: 0.42, delaySend: 0.26, phaserSend: 0,
      polyphony: 8,
    },
    // Blade Chorus, the house lead, opened up: a five-voice chorused stack
    // (seven, four at a time, was mud) with eight-note polyphony for block chords, a slightly calmer
    // filter so four of it at once do not pile up resonance, and a shorter
    // release so written rests stay rests.
    'Blade Chords': {
      ...DEFAULT_LEAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 14,
      unison: 5, unisonDetune: 26,
      subLevel: 0.1, noiseLevel: 0.02,
      cutoff: 1900, resonance: 3.5, filterEnvAmount: 0.5,
      attack: 0.03, decay: 0.35, sustain: 0.45, release: 0.4,
      filterAttack: 0.05, filterDecay: 0.35, filterSustain: 0.4, filterRelease: 0.4,
      chorusMix: 0.9, drive: 0.3, pan: 0,
      reverbSend: 0.4, delaySend: 0.22,
      phaserSend: 0.35,
      polyphony: 8,
    },
  },

  bass: {
    // The Blue Monday bassline: a Moog Source, monophonic, short and hard.
// Face My Face. The recording's bass is a note in the second octave
    // with its sub-octave at about the same level (between the drum hits the
    // 45-65 Hz band is 1.7 dB under the 100-120 Hz one) and little above:
    // the 150-300 Hz band is 10 dB down. Dark and round, but each note
    // speaks: a triangle and a saw, so the second harmonic is there without
    // a saw's full ladder; a filter at 250 Hz that opens for a twelfth of a
    // second on the attack and closes again; and the sub oscillator above
    // its usual ceiling, because here it is half the sound.
    'Mirror Bass': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'sawtooth', detune: 4, drift: 1,
      unison: 1, unisonDetune: 0,
      subLevel: 1.95, noiseLevel: 0,
      cutoff: 250, resonance: 0.7, filterEnvAmount: 0.08,
      attack: 0.004, decay: 0.25, sustain: 0.95, release: 0.06,
      filterAttack: 0.003, filterDecay: 0.08, filterSustain: 0.1, filterRelease: 0.06,
      glide: 0, vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0, drive: 0.15, pan: 0, reverbSend: 0, delaySend: 0,
    },
// The Quiet Queen. The recording's bass has no sub-octave, and its
    // spectral peaks are a fundamental and a second harmonic at 0.3 to 0.65
    // of it with little above: a saw's first two partials (a saw's second
    // is 0.5) under a filter at about 500 Hz. Leaner than the other song's
    // bass, the sub oscillator almost off.
    'Queen Bass': {
      ...DEFAULT_BASS_PARAMS,
      // In the bass stem a held note is its fundamental, a second partial 8
      // to 13 dB under it, a third 26 to 38 under: nearly a sine. The filter
      // envelope is off because its amount adds hertz to the cutoff (12 kHz
      // at 1): with 0.06 the filter stood at 630 Hz, not 340, and the bass
      // was a bright saw, 25 dB over the stem in the octave above 350 Hz.
      osc1Wave: 'sine', osc2Wave: 'sawtooth', detune: 3, drift: 1,
      unison: 1, unisonDetune: 0, subLevel: 0, noiseLevel: 0,
      cutoff: 240, resonance: 2.2, filterEnvAmount: 0,
      attack: 0.004, decay: 0.3, sustain: 0.9, release: 0.06,
      filterAttack: 0.004, filterDecay: 0.15, filterSustain: 0.4, filterRelease: 0.06,
      glide: 0, vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0, drive: 0, pan: 0, reverbSend: 0, delaySend: 0,
    },
        'Source Bass': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 6,
      unison: 2, unisonDetune: 6,
      subLevel: 0.7, noiseLevel: 0.01,
      cutoff: 480, resonance: 7, filterEnvAmount: 0.5,
      attack: 0.004, decay: 0.14, sustain: 0.5, release: 0.1,
      filterAttack: 0.005, filterDecay: 0.12, filterSustain: 0.3, filterRelease: 0.1,
      chorusMix: 0.04, drive: 0.42, pan: 0, reverbSend: 0, delaySend: 0,
    },
    // TB-303 behaviour: a steep resonant filter with a fast envelope, which is
    // what makes an acid line move rather than the notes themselves.
    'Acid Cell': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 3,
      unison: 1, unisonDetune: 0,
      subLevel: 0.4, noiseLevel: 0,
      cutoff: 260, resonance: 19, filterEnvAmount: 0.95,
      attack: 0.002, decay: 0.16, sustain: 0.15, release: 0.08,
      filterAttack: 0.004, filterDecay: 0.2, filterSustain: 0.05, filterRelease: 0.1,
      glide: 55,
      chorusMix: 0, drive: 0.55, pan: 0, reverbSend: 0.05, delaySend: 0.1,
    },
    'Sub Anchor': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sine', osc2Wave: 'sine', detune: 2,
      unison: 1, unisonDetune: 0,
      subLevel: 0.95, noiseLevel: 0.02,
      cutoff: 190, resonance: 1, filterEnvAmount: 0.1,
      attack: 0.008, decay: 0.25, sustain: 0.85, release: 0.16,
      chorusMix: 0, drive: 0.2, pan: 0, reverbSend: 0, delaySend: 0,
    },
    'Ghost Train': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'triangle', detune: 11,
      unison: 3, unisonDetune: 10,
      subLevel: 0.55, noiseLevel: 0.04,
      cutoff: 620, resonance: 4, filterEnvAmount: 0.4,
      attack: 0.006, decay: 0.3, sustain: 0.7, release: 0.2,
      chorusMix: 0.12, drive: 0.5, pan: 0, reverbSend: 0.08, delaySend: 0,
    },
    'Juno Bass': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 4,
      unison: 2, unisonDetune: 8,
      subLevel: 0.6, noiseLevel: 0,
      cutoff: 540, resonance: 3, filterEnvAmount: 0.3,
      attack: 0.01, decay: 0.22, sustain: 0.75, release: 0.18,
      vibratoRate: 3.1, vibratoDepth: 4, lfoToFilter: 0.1,
      chorusMix: 0.35, drive: 0.25, pan: 0, reverbSend: 0.06, delaySend: 0,
    },
    // Anemoia. Original. The octave bass of night-drive synth pop: a short
    // filter blip on every eighth, so the line plucks rather than drones.
    // The sub is low because the song's roots already sit in the first
    // octave, where a sub-octave lands under the 28 Hz subsonic filter and
    // spends headroom on nothing.
    'Tail Lights': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 4,
      unison: 2, unisonDetune: 6,
      subLevel: 0.2, noiseLevel: 0.008,
      cutoff: 360, resonance: 4.5, filterEnvAmount: 0.17,
      attack: 0.004, decay: 0.2, sustain: 0.68, release: 0.11,
      filterAttack: 0.004, filterDecay: 0.16, filterSustain: 0.14, filterRelease: 0.12,
      glide: 0, vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0.1, drive: 0.3, pan: 0, reverbSend: 0, delaySend: 0,
    },
    // The Summer We Never Had. Original. A sequenced darkwave bass: a saw and a
    // square at one pitch through a resonant 24 dB filter that snaps shut in a
    // tenth of a second, so a run of straight eighths on one note reads as a
    // machine rather than a player; drive for the harmonics a small speaker
    // can reproduce; the octave sub kept moderate, as a record of the time
    // would have had it, not the modern sub-bass of the earlier version.
    'Overpass': {
      ...DEFAULT_BASS_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 0, drift: 0,
      unison: 1, unisonDetune: 0,
      subLevel: 0.4, noiseLevel: 0.004,
      cutoff: 360, resonance: 5.5, filterEnvAmount: 0.58,
      attack: 0.002, decay: 0.16, sustain: 0.35, release: 0.06,
      filterAttack: 0.002, filterDecay: 0.11, filterSustain: 0.06, filterRelease: 0.07,
      glide: 0, vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0, drive: 0.4, pan: 0, reverbSend: 0, delaySend: 0,
    },
  },

  pad: {
    // The same Polymoog voice with the envelope opened out — the sound Numan
    // described as the reason he bought the instrument.
// The Quiet Queen's low line and the chords of its full section: a saw
    // with a struck front and a held body, partials up to the sixth present.
    // A version that fell away within an eighth and was struck in eighths
    // was, to the author, chopped up.
    'Queen Pad': {
      ...DEFAULT_PAD_PARAMS,
      // Its author: there are no buzzing synths in this song. The filter
      // envelope had been holding this filter near 2.8 kHz (its amount adds
      // hertz), an open saw. The filter is now at 1.3 kHz and still, with
      // enough resonance to lean on the band near 1 kHz where the stem's
      // partials stand out, and above 1.4 kHz the sound is darker than the
      // stem, on purpose. (A triangle in place of one saw was 8 to 10 dB
      // short of the stem between 350 and 1400 Hz: muffled.)
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 8,
      unison: 2, unisonDetune: 10, subLevel: 0, noiseLevel: 0,
      cutoff: 1300, resonance: 3, filterEnvAmount: 0,
      attack: 0.012, decay: 0.5, sustain: 0.8, release: 0.22,
      filterAttack: 0.008, filterDecay: 0.4, filterSustain: 0.7, filterRelease: 0.22,
      vibratoRate: 0.2, vibratoDepth: 0, lfoToFilter: 0,
      chorusMix: 0.8, drive: 0.04, pan: 0,
      reverbSend: 0.4, delaySend: 0.05, phaserSend: 0, flangerSend: 0,
      polyphony: 8, lowCut: 220,
    },
    // Face My Face. The chorus chords: a wide, bright, sustained pad, read
    // from the side channel, where its chord tones stand clear of the bass.
    'Mirror Pad': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 10,
      unison: 2, unisonDetune: 14,
      subLevel: 0, noiseLevel: 0.004,
      cutoff: 2300, resonance: 0.8, filterEnvAmount: 0.06,
      attack: 0.12, decay: 0.8, sustain: 0.9, release: 0.5,
      filterAttack: 0.3, filterDecay: 1, filterSustain: 0.85, filterRelease: 0.5,
      vibratoRate: 0.2, vibratoDepth: 0, lfoToFilter: 0.03,
      chorusMix: 0.7, drive: 0.04, pan: 0,
      reverbSend: 0.5, delaySend: 0.05, phaserSend: 0, flangerSend: 0,
      polyphony: 8, lowCut: 240,
    },
        'Vox Humana Wide': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'triangle', detune: 18,
      unison: 6, unisonDetune: 30,
      subLevel: 0.1, noiseLevel: 0.01,
      cutoff: 1500, resonance: 1.4, filterEnvAmount: 0.15,
      attack: 0.5, decay: 1.2, sustain: 0.9, release: 1.6,
      filterAttack: 0.6, filterDecay: 1.0, filterSustain: 0.85, filterRelease: 1.4,
      vibratoRate: 5.0, vibratoDepth: 21, lfoToFilter: 0.05,
      chorusMix: 0.98, drive: 0.08, pan: -0.08,
      reverbSend: 0.8, delaySend: 0.12,
      phaserSend: 0.8,
    },
    // Juno-106 pad practice for the genre: slow attack, long release, and the
    // filter left almost still so the chorus is what moves.
    'Juno Fog': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 8,
      unison: 4, unisonDetune: 18,
      subLevel: 0.14, noiseLevel: 0.01,
      cutoff: 850, resonance: 1.2, filterEnvAmount: 0.1,
      attack: 0.9, decay: 1.4, sustain: 0.9, release: 1.8,
      filterAttack: 1.0, filterDecay: 1.2, filterSustain: 0.85, filterRelease: 1.5,
      vibratoRate: 2.4, vibratoDepth: 6, lfoToFilter: 0.14,
      chorusMix: 1.0, drive: 0.05, pan: -0.12,
      reverbSend: 0.7, delaySend: 0.08,
    },
    'Solina Veil': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 26,
      unison: 7, unisonDetune: 36,
      subLevel: 0.06, noiseLevel: 0.02,
      cutoff: 2100, resonance: 1, filterEnvAmount: 0.08,
      attack: 0.35, decay: 1.0, sustain: 0.95, release: 1.4,
      vibratoRate: 6.2, vibratoDepth: 15,
      chorusMix: 1.0, drive: 0.04, pan: 0.1,
      reverbSend: 0.72, delaySend: 0.1,
      phaserSend: 0.55,
    },
    'Cathedral': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'sine', detune: 14,
      unison: 5, unisonDetune: 20,
      subLevel: 0.2, noiseLevel: 0.03,
      cutoff: 620, resonance: 2, filterEnvAmount: 0.25,
      attack: 1.4, decay: 1.8, sustain: 0.95, release: 2.4,
      filterAttack: 1.5, filterDecay: 1.5, filterSustain: 0.9, filterRelease: 2.0,
      chorusMix: 0.8, drive: 0.06, pan: 0,
      reverbSend: 0.95, delaySend: 0.2,
    },
    'Event Horizon': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'square', osc2Wave: 'sawtooth', detune: 30,
      unison: 5, unisonDetune: 28,
      noiseLevel: 0.09, cutoff: 1800, resonance: 5, filterEnvAmount: 0.4,
      attack: 0.7, decay: 1.6, sustain: 0.8, release: 2.0,
      vibratoRate: 1.4, vibratoDepth: 46, lfoToFilter: 0.3,
      chorusMix: 0.9, drive: 0.16, pan: 0.14,
      reverbSend: 0.85, delaySend: 0.3,
      flangerSend: 0.7,
    },
    // Anemoia. Original. A warm stack with the filter breathing at a third of
    // a hertz, and eight voices rather than four: the song voice-leads
    // four-note chords and holds common tones across the barline, which at
    // four voices would cut every change dead. The Juno-106 has six; eight
    // leaves room for a release to overlap the next chord's attack. The LFO
    // moves the filter only: the pad's top voice harmonises the melody a
    // sixth below, and a sixth that drifts in pitch is a sixth out of tune.
    'Faded Slide': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'triangle', detune: 9,
      unison: 3, unisonDetune: 12,
      subLevel: 0.04, noiseLevel: 0.02,
      cutoff: 1250, resonance: 1.1, filterEnvAmount: 0.08,
      attack: 0.55, decay: 1.2, sustain: 0.88, release: 1.5,
      filterAttack: 1.1, filterDecay: 1.4, filterSustain: 0.8, filterRelease: 1.3,
      vibratoRate: 0.33, vibratoDepth: 0, lfoToFilter: 0.12,
      chorusMix: 0.6, drive: 0.06, pan: -0.06,
      reverbSend: 0.62, delaySend: 0.08,
      flangerSend: 0, phaserSend: 0.25,
      polyphony: 8,
    },
    // The Summer We Never Had. The chord lead of the earlier versions, moved
    // to the back: the same five-voice supersaw, a little darker, playing the
    // chord melody an octave down as the song's pad.
    'Long Exposure': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 9,
      unison: 5, unisonDetune: 18,
      subLevel: 0, noiseLevel: 0.005,
      cutoff: 1900, resonance: 1.1, filterEnvAmount: 0.25,
      attack: 0.05, decay: 0.9, sustain: 0.6, release: 0.7,
      filterAttack: 0.03, filterDecay: 0.6, filterSustain: 0.35, filterRelease: 0.5,
      glide: 0, vibratoRate: 0, vibratoDepth: 0, vibratoDelay: 0, lfoToFilter: 0,
      chorusMix: 0.35, drive: 0.12, pan: 0,
      reverbSend: 0.42, delaySend: 0.26, phaserSend: 0,
      polyphony: 8,
    },
    // The Summer We Never Had. Original. A string machine rather than a
    // supersaw: two saws eight cents apart, no unison stack, the ensemble made
    // by the chorus bus the way a Solina's or a Juno's was, and a slow phaser
    // over it, the classic late-seventies treatment. Slow in and slow out,
    // the filter brighter than a modern pad, ducking a little under the kick.
    'Cassette Strings': {
      ...DEFAULT_PAD_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 8,
      unison: 1, unisonDetune: 0,
      subLevel: 0, noiseLevel: 0.008,
      cutoff: 2100, resonance: 0.8, filterEnvAmount: 0.08,
      attack: 0.4, decay: 1.2, sustain: 0.9, release: 1.5,
      filterAttack: 0.8, filterDecay: 1.4, filterSustain: 0.85, filterRelease: 1.2,
      vibratoRate: 0.2, vibratoDepth: 0, lfoToFilter: 0.06,
      chorusMix: 0.75, drive: 0.06, pan: 0,
      reverbSend: 0.5, delaySend: 0.04,
      flangerSend: 0, phaserSend: 0.4,
      polyphony: 8,
    },
  },

  pluck: {
// Face My Face, the riff's lower layer: the same line an octave down,
    // and in the centre (at A4 the recording's side channel is 16 dB under
    // its middle, where the upper layer's is 2). One saw pair, no unison,
    // almost no chorus.
    'Mirror Riff Low': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 6,
      unison: 1, unisonDetune: 0,
      subLevel: 0, noiseLevel: 0.002,
      cutoff: 2600, resonance: 0.8, filterEnvAmount: 0.08,
      attack: 0.004, decay: 0.2, sustain: 0.75, release: 0.2,
      filterAttack: 0.004, filterDecay: 0.25, filterSustain: 0.7, filterRelease: 0.2,
      vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0.1, drive: 0.06, pan: 0,
      reverbSend: 0.22, delaySend: 0.08,
      polyphony: 4, lowCut: 260,
    },
// The Quiet Queen: the voice's line, on the pluck track.
    'Queen Voice': {
      ...DEFAULT_PLUCK_PARAMS,
      // The vocal stem holds as much between 500 and 2000 Hz as below 500,
      // and 9 dB less above: a saw under a filter near 2.4 kHz, not a triangle.
      osc1Wave: 'sawtooth', osc2Wave: 'sawtooth', detune: 4, drift: 3,
      unison: 1, unisonDetune: 0, subLevel: 0, noiseLevel: 0.012,
      cutoff: 3200, resonance: 2.5, filterEnvAmount: 0.1, lowCut: 280,
      attack: 0.03, decay: 0.4, sustain: 0.85, release: 0.22,
      filterAttack: 0.03, filterDecay: 0.4, filterSustain: 0.7, filterRelease: 0.25,
      glide: 50, vibratoRate: 5.2, vibratoDepth: 14, vibratoDelay: 0.25, lfoToFilter: 0,
      chorusMix: 0.5, drive: 0.05, pan: 0, reverbSend: 0.38, delaySend: 0.08, phaserSend: 0,
    },
    // Original, for the piano module. A struck and decaying tone rather than
    // a model of a piano: a triangle for the body and a quiet saw for the
    // hammer's brightness, with the filter closing faster than the level
    // falls, because the upper partials of a struck string die away faster
    // than its fundamental (Fletcher & Rossing, The Physics of Musical
    // Instruments, 2nd ed., 1998, ch. 12). Centred, nearly dry of
    // modulation, and twelve voices, so it can be played as an instrument.
    'Neon Keys': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'sawtooth', detune: 7,
      unison: 2, unisonDetune: 8,
      subLevel: 0.12, noiseLevel: 0.008,
      cutoff: 1100, resonance: 1.2, filterEnvAmount: 0.42,
      attack: 0.002, decay: 1.6, sustain: 0.16, release: 0.38,
      filterAttack: 0.002, filterDecay: 0.55, filterSustain: 0.12, filterRelease: 0.3,
      vibratoRate: 0, vibratoDepth: 0, drift: 2,
      chorusMix: 0.3, drive: 0.06, pan: 0,
      reverbSend: 0.38, delaySend: 0.06,
      polyphony: 8,
    },
    // Sparse, metallic and short — the counter-figure, not a second lead.
    'Glass Rosary': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'triangle', osc2Wave: 'sine', detune: 24,
      unison: 3, unisonDetune: 18,
      subLevel: 0.04, noiseLevel: 0.01,
      cutoff: 2400, resonance: 3, filterEnvAmount: 0.5,
      attack: 0.001, decay: 0.35, sustain: 0.02, release: 0.6,
      filterAttack: 0.002, filterDecay: 0.3, filterSustain: 0.05, filterRelease: 0.4,
      chorusMix: 0.5, drive: 0.1, pan: -0.4,
      reverbSend: 0.7, delaySend: 0.42,
    },
    'Cold Arp': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'sawtooth', osc2Wave: 'square', detune: 13,
      unison: 3, unisonDetune: 15,
      subLevel: 0.08, noiseLevel: 0.015,
      cutoff: 900, resonance: 11, filterEnvAmount: 0.75,
      attack: 0.002, decay: 0.22, sustain: 0.06, release: 0.28,
      chorusMix: 0.35, drive: 0.22, pan: -0.42,
      reverbSend: 0.5, delaySend: 0.34,
    },
    'Ghost Echoes': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'sine', osc2Wave: 'triangle', detune: 20,
      unison: 4, unisonDetune: 22,
      subLevel: 0.05, noiseLevel: 0,
      cutoff: 1300, resonance: 6, filterEnvAmount: 0.3,
      attack: 0.003, decay: 0.5, sustain: 0.04, release: 1.1,
      chorusMix: 0.7, drive: 0.06, pan: -0.5,
      reverbSend: 0.85, delaySend: 0.55,
    },
    'Bit Mercy': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'square', osc2Wave: 'square', detune: 26,
      unison: 2, unisonDetune: 24,
      noiseLevel: 0.06, cutoff: 1600, resonance: 15, filterEnvAmount: 0.9,
      attack: 0.001, decay: 0.1, sustain: 0, release: 0.14,
      chorusMix: 0.25, drive: 0.45, pan: -0.3,
      reverbSend: 0.35, delaySend: 0.5,
    },
    // Anemoia. Original. A music box tine is a bar clamped at one end, and a
    // uniform cantilever's second mode sits at about 6.27 times its first
    // (Euler-Bernoulli beam theory; Fletcher & Rossing, The Physics of Musical
    // Instruments, ch. 2). The first version of this patch put its second sine
    // there, 3177 cents up. It now sits two octaves up, at 4x, and that is a
    // choice, not physics: in the song the music box doubles the chorus
    // melody over held chords, and a partial on every note that belongs to
    // no chord tone is the opposite of what the harmony needed. The filter
    // envelope still closes over it within a tenth of a second, so the upper
    // partial is only the brightness of the strike.
    'Music Box Mobile': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'sine', osc2Wave: 'sine', detune: 2400,
      unison: 1, unisonDetune: 0,
      subLevel: 0, noiseLevel: 0.004,
      cutoff: 2600, resonance: 1.5, filterEnvAmount: 0.45,
      attack: 0.001, decay: 0.7, sustain: 0, release: 1.4,
      filterAttack: 0.001, filterDecay: 0.12, filterSustain: 0.02, filterRelease: 0.2,
      vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0.22, drive: 0.04, pan: -0.32,
      reverbSend: 0.6, delaySend: 0.42,
      polyphony: 6,
    },
    // The Summer We Never Had. Original. The arpeggio pluck: two squares a few
    // cents apart through a filter that snaps shut in under a tenth of a
    // second, chorused, with the dotted-eighth echo turning the sixteenths
    // into the interlocking pattern the arpeggiators of the decade made.
    'Night Bus': {
      ...DEFAULT_PLUCK_PARAMS,
      osc1Wave: 'square', osc2Wave: 'square', detune: 6,
      unison: 1, unisonDetune: 0,
      subLevel: 0, noiseLevel: 0.002,
      cutoff: 1100, resonance: 4, filterEnvAmount: 0.5,
      attack: 0.001, decay: 0.18, sustain: 0, release: 0.2,
      filterAttack: 0.001, filterDecay: 0.08, filterSustain: 0.03, filterRelease: 0.1,
      vibratoRate: 0, vibratoDepth: 0,
      chorusMix: 0.3, drive: 0.12, pan: 0,
      reverbSend: 0.24, delaySend: 0.38,
      polyphony: 6,
    },
  },
};


/**
 * Song presets: a whole instrument set plus the effects that go with it.
 *
 * Per-instrument patches are useful for building a sound; these are for
 * arriving at one. Each names its provenance, and each is honest about
 * whether that provenance is a documented instrument or a genre convention.
 */
export interface SongPreset {
  name: string;
  /** Where the sound comes from, and how firmly. */
  note: string;
  lead: string;
  bass: string;
  pad: string;
  pluck: string;
  fx: Partial<GlobalFXParams>;
}

export const SONG_PRESETS: readonly SongPreset[] = [
  {
    name: 'Machine 1979',
    note: 'Polymoog 280A "Vox Humana" — the preset Numan bought the instrument for, with the phaser-and-plate treatment the record used.',
    lead: 'Vox Humana', bass: 'Source Bass', pad: 'Vox Humana Wide', pluck: 'Glass Rosary',
    fx: { reverbMix: 0.55, delayTime: 0.28, delayFeedback: 0.3, width: 1.5, airShelf: 4, lowShelf: -2, glue: 0.35, masterDrive: 0.18 },
  },
  {
    name: 'Blue Sequence',
    note: 'Moog Source over an Oberheim DMX: monophonic lead and bass, both driven by a sequencer. Dry, hard and narrow by design.',
    lead: 'Source Sequence', bass: 'Source Bass', pad: 'Juno Fog', pluck: 'Cold Arp',
    fx: { reverbMix: 0.26, delayTime: 0.38, delayFeedback: 0.42, width: 1.15, airShelf: 2, lowShelf: 0, glue: 0.5, masterDrive: 0.3 },
  },
  {
    name: 'Juno Winter',
    note: 'Roland Juno-106 practice: one oscillator per voice, the filter left almost still, and the built-in chorus doing the work.',
    lead: 'Juno Cold', bass: 'Juno Bass', pad: 'Juno Fog', pluck: 'Ghost Echoes',
    fx: { reverbMix: 0.48, delayTime: 0.3, delayFeedback: 0.34, width: 1.55, airShelf: 2.5, lowShelf: -1, glue: 0.3, masterDrive: 0.15 },
  },
  {
    name: 'Cold Cathedral',
    note: 'Genre convention rather than a specific instrument: slow attacks, long releases, everything soaked in the plate.',
    lead: 'Ether Glide', bass: 'Sub Anchor', pad: 'Cathedral', pluck: 'Ghost Echoes',
    fx: { reverbMix: 0.72, delayTime: 0.45, delayFeedback: 0.46, width: 1.6, airShelf: 1.5, lowShelf: -2.5, glue: 0.25, masterDrive: 0.12 },
  },
  {
    name: 'Acid Procession',
    note: 'Genre convention: a resonant sequenced bass line under a hard lead, closer to EBM than to coldwave.',
    lead: 'Ice Pick', bass: 'Acid Cell', pad: 'Event Horizon', pluck: 'Bit Mercy',
    fx: { reverbMix: 0.3, delayTime: 0.24, delayFeedback: 0.5, width: 1.25, airShelf: 3.5, lowShelf: 0.5, glue: 0.55, masterDrive: 0.42 },
  },
  {
    name: 'Velvet Ruin',
    note: 'Genre convention: a wide chorused lead over a driven bass, the loudest and most forward of these.',
    lead: 'Blade Chorus', bass: 'Ghost Train', pad: 'Solina Veil', pluck: 'Cold Arp',
    fx: { reverbMix: 0.44, delayTime: 0.33, delayFeedback: 0.38, width: 1.45, airShelf: 3, lowShelf: -1.5, glue: 0.42, masterDrive: 0.26 },
  },
  {
    name: 'Anemoia',
    note: 'Original patches, not reconstructions, written for the built-in song of the same name and played back through a worn tape: a few cents of wow where a good deck has under one, hiss, and a lowpass where the top of the tape used to be.',
    lead: 'Afterimage', bass: 'Tail Lights', pad: 'Faded Slide', pluck: 'Music Box Mobile',
    fx: {
      reverbMix: 0.55, reverbSize: 3.4, reverbDamp: 0.45, reverbPreDelay: 0.04,
      delayTime: 0.4, delayDivision: 0.75, delayFeedback: 0.42, delayMix: 0.85,
      delayDamp: 2200, delayPingPong: true,
      chorusMix: 0.9, phaserMix: 0.35, phaserRate: 0.16, phaserDepth: 0.4,
      flangerMix: 0, sidechain: 0.32, sidechainRelease: 0.2,
      width: 1.15, lowShelf: -1, airShelf: 1, glue: 0.42, masterDrive: 0.24,
      tapeWow: 3, tapeWowRate: 0.5, tapeFlutter: 1, tapeHiss: 0.3, tapeTone: 13000,
    },
  },
  {
    name: 'The Summer We Never Had',
    note: 'Original patches for the second built-in song, voiced as an early-eighties darkwave record: a polyphonic brass lead whose filter swells on every note, a string machine through chorus and phaser, a sequenced eighth-note bass, a chorused square arpeggio, and a drum machine with a light clap under the snare. Mastered to about -12 LUFS with headroom under -1 dBTP.',
    lead: 'Prism Brass', bass: 'Overpass', pad: 'Cassette Strings', pluck: 'Night Bus',
    fx: {
      reverbMix: 0.42, reverbSize: 2.3, reverbDamp: 0.4, reverbPreDelay: 0.03,
      delayTime: 0.42, delayDivision: 0.75, delayFeedback: 0.38, delayMix: 0.8,
      delayDamp: 2800, delayPingPong: true,
      chorusMix: 0.9, phaserMix: 0.3, phaserRate: 0.12, phaserDepth: 0.45,
      flangerMix: 0, sidechain: 0.45, sidechainRelease: 0.16,
      width: 1.12, lowShelf: 0, airShelf: 2.5, glue: 0.35, masterDrive: 0.18,
      lowMid: -1.5, presence: 1, bassMono: 150, limiterThreshold: -6.5, masterTrim: 0.43,
      kickPitch: 140, kickDecay: 0.28, kickClick: 0.45,
      snareVerb: 0.9, snareClap: 0.3, snareTone: 0.95, hatDecay: 0.06,
      tapeWow: 1.5, tapeWowRate: 0.5, tapeFlutter: 0.5, tapeHiss: 0.12, tapeTone: 17000,
    },
  },
  {
    name: 'Face My Face',
    note: 'Built for the transcription of Copperboots\' "Face My Face" from what its recording shows of each sound: a two-layer saw riff, wide above and centred below; a wide saw pad; a dark held bass that is half sub-octave; a kick that falls from 130 Hz in 25 ms and is gone in a tenth of a second; a dry snare tuned to 156 Hz. Not the session\'s own presets.',
    lead: 'Mirror Riff', bass: 'Mirror Bass', pad: 'Mirror Pad', pluck: 'Mirror Riff Low',
    fx: {
      // An experiment in space, by ear rather than by the recording: a
      // longer plate, a dotted-eighth echo bouncing between the channels so
      // it falls between the riff's eighths instead of on them, and the mix
      // ducking harder but more briefly under the kick, which is 60 ms long.
      reverbMix: 0.5, reverbSize: 2.9, reverbDamp: 0.45, reverbPreDelay: 0.035,
      delayTime: 0.38, delayDivision: 0.75, delayFeedback: 0.36, delayMix: 0.85,
      delayDamp: 2400, delayPingPong: true,
      chorusMix: 0.9, phaserMix: 0, flangerMix: 0,
      sidechain: 0.4, sidechainRelease: 0.16,
      width: 0.78, lowShelf: -1, lowMid: -1.5, presence: 2.5, airShelf: 3.5, glue: 0.4, masterDrive: 0.2,
      bassMono: 150, masterTrim: 0.46, limiterThreshold: -4,
      kickPitch: 130, kickSweep: 0.025, kickHold: 0.022, kickDecay: 0.125, kickClick: 0.4,
      snareTone: 0.85, snareVerb: 0.6, snareClap: 0.25, snareNoise: 0.36, snareBand: 1500, snareRing: 0.1, snareDecay: 0.3, snareWires: 0.05,
      hatNoise: 0.5, reverbLowCut: 280,
      // A bed of hiss under everything, some 45 dB below the mix. The
      // recording has none; its author asked for one to sit between the
      // synths. Turn the Hiss knob to zero to hear it without.
      tapeWow: 0, tapeFlutter: 0, tapeHiss: 0.06, tapeTone: 0,
    },
  },
  {
    name: 'The Quiet Queen',
    note: 'Built for the transcription of Copperboots\' "The Quiet Queen" from what its recording shows: a lean bass with no sub, a dark line in fifths, a near-triangle lead, a dark kit without a hat, and a synth standing where the voice sings. Voiced against the separated stems. A darker, wider and quieter master than the other transcription\'s, as the recording is.',
    lead: 'Queen Lead', bass: 'Queen Bass', pad: 'Queen Pad', pluck: 'Queen Voice',
    fx: {
      // Space as in the other transcription, by ear and at its author's
      // asking rather than from the recording: a longer plate and a
      // dotted-eighth echo that crosses between the channels.
      reverbMix: 0.5, reverbSize: 2.9, reverbDamp: 0.45, reverbPreDelay: 0.035, reverbLowCut: 280,
      delayTime: 0.33, delayDivision: 0.75, delayFeedback: 0.36, delayMix: 0.85, delayDamp: 2400, delayPingPong: true,
      chorusMix: 1, phaserMix: 0, flangerMix: 0,
      sidechain: 0.15, sidechainRelease: 0.1,
      width: 1.0, lowShelf: 0, lowMid: 0, presence: 0, airShelf: 1, glue: 0.4, masterDrive: 0.2,
      bassMono: 150, masterTrim: 0.33, limiterThreshold: -6,
      // From the drum stem: a short kick, at its peak 20 ms after the
      // stroke, 3 dB down at 50 ms, 14 at 80 and 18 at 100. An earlier
      // setting followed the tail after that (bass leaking into the stem)
      // with a 200 ms decay; with strokes 220 ms apart that was a rumble
      // and the rhythm fell apart.
      kickPitch: 75, kickSweep: 0.012, kickHold: 0.05, kickDecay: 0.17, kickClick: 0.25,
      snareTone: 0.3, snareVerb: 0.5, snareClap: 0.2, snareNoise: 0.5, snareBand: 2400, snareRing: 0.06, snareWires: 0.06,
      // The same faint bed of hiss as the other transcription, some 45 dB
      // under the mix, for the synths to sit in. Not from the recording.
      // Turn the Hiss knob to zero to hear the song without it.
      tapeWow: 0, tapeFlutter: 0, tapeHiss: 0.06, tapeTone: 0,
    },
  },
];

export const INITIAL_TRACKS: Track[] = [
  { id: 'lead', name: 'NOCTURNAL LEAD', color: 'bg-neon-purple', volume: MIX_LEVELS.lead, isCollapsed: false, notes: [] },
  { id: 'pluck', name: 'NOCTURNAL PLUCK', color: 'bg-teal-500', volume: MIX_LEVELS.pluck, isCollapsed: false, notes: [] },
  { id: 'pad', name: 'NOCTURNAL PAD', color: 'bg-blue-800', volume: MIX_LEVELS.pad, isCollapsed: true, notes: [] },
  { id: 'bass', name: 'NOCTURNAL BASS', color: 'bg-indigo-600', volume: MIX_LEVELS.bass, isCollapsed: false, notes: [] },
  { id: 'fx', name: 'FX', color: 'bg-neon-pink', volume: MIX_LEVELS.fx, isCollapsed: false, steps: Array(128).fill(null).map(() => ({ active: false, velocity: 0.7 })) },
  { id: 'hihat', name: 'HH', color: 'bg-yellow-400', volume: MIX_LEVELS.hihat, isCollapsed: false, steps: Array(128).fill(null).map(() => ({ active: false, velocity: 0.6 })) },
  { id: 'snare', name: 'SD', color: 'bg-cyan-400', volume: MIX_LEVELS.snare, isCollapsed: false, steps: Array(128).fill(null).map(() => ({ active: false, velocity: 0.9 })) },
  { id: 'kick', name: 'BD', color: 'bg-red-500', volume: MIX_LEVELS.kick, isCollapsed: false, steps: Array(128).fill(null).map(() => ({ active: false, velocity: 1.0 })) },
];
