
export type Note = string;

export interface InstrumentParams {
  osc1Wave: OscillatorType;
  osc2Wave: OscillatorType;
  detune: number;
  subLevel: number;
  noiseLevel: number;
  cutoff: number;
  resonance: number;
  filterEnvAmount: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  filterAttack: number;
  filterDecay: number;
  filterSustain: number;
  filterRelease: number;
  glide: number; // in ms
  vibratoRate: number;
  vibratoDepth: number;
  chorusMix: number;

  // --- Sound design. Optional so existing presets keep working. ---
  /** Pre-VCA saturation, 0-1. earworm.md §4 asks for "mild chorus/saturation". */
  drive?: number;
  /** Static placement, -1 (left) to 1 (right). */
  pan?: number;
  /** Send to the plate, 0-1. §4: "reverb pre-delay", "long reverb tails". */
  reverbSend?: number;
  /** Send to the tempo-free echo, 0-1. */
  delaySend?: number;
  /** How far apart the chorus voices are placed, 0-1. */
  stereoWidth?: number;
  /** Detuned copies per oscillator, 1-7. Two perfectly tuned oscillators are
   *  one waveform; a stack of slightly detuned ones is an analogue synth. */
  unison?: number;
  /** Total detune spread across the unison stack, in cents. */
  unisonDetune?: number;
  /** Send to the phaser bus, 0-1. */
  phaserSend?: number;
  /** Send to the flanger bus, 0-1. */
  flangerSend?: number;
  /** LFO to filter cutoff, 0-1. The Juno-106's LFO reaches the VCF as well as
   *  the oscillators; this is that destination. */
  lfoToFilter?: number;
  /**
   * Seconds before the LFO reaches full depth, 0-3. The Juno-106 has this as
   * the LFO's DELAY TIME control, 0 to 3 s in Roland's own specification: a
   * note starts straight and the vibrato blooms into it, which is how a held
   * note is sung rather than how it is wobbled. Absent means no delay.
   */
  vibratoDelay?: number;
  /**
   * How far each oscillator's pitch may wander over a note, in cents: a
   * random offset at the strike and another by the release. Absent means the
   * engine's 4.5, which is what keeps two oscillators at one pitch from
   * fusing into a single waveform. 0 holds a voice exactly in tune, which a
   * melody harmonised by other parts may want.
   */
  drift?: number;
  /**
   * Voices this patch may sound at once, 1-8. Absent means the engine's
   * default of four; for the lead and bass, absent means one voice, and a
   * patch that sets it plays them polyphonically. A pad that
   * voice-leads four-note chords needs room for the previous chord's release
   * to overlap the next chord's attack; at four voices every change is a cut.
   */
  polyphony?: number;
  /**
   * Free-running oscillators. Web Audio starts every oscillator at phase
   * zero, so a detuned stack begins each note in phase and beats the same
   * way every time: every note has the same attack and the same ripple
   * after it, which no bank of analogue oscillators does. With this set,
   * each oscillator of a note starts at one of sixteen phases, drawn from a
   * seeded stream of its own.
   */
  freePhase?: boolean;
  /**
   * Saturation between the filter's two stages, 0-1. A ladder filter
   * overdrives inside the filter, not after it: the second stage then
   * smooths what the saturation added, which is why a driven Moog growls
   * instead of fizzing. Absent means none, and the stages are joined as
   * they always were.
   */
  filterDrive?: number;
  /**
   * How far a note's velocity moves the filter, in octaves per unit of
   * velocity around 0.8. A louder note on almost any instrument is also a
   * brighter one; without this, velocity is only a volume control.
   */
  velocityToFilter?: number;
  /** Highpass on the voice, in Hz, to keep a part out of the band another part owns. Absent means none. */
  lowCut?: number;
  /**
   * A fixed peak in the voice's spectrum, after the filter: its centre in
   * Hz, its height in dB and its Q. It does not follow the note, so it is a
   * formant, the body of an instrument or a resonant band left standing
   * while the lowpass above it is open. Absent, or a gain of 0, means none.
   */
  formantFreq?: number;
  formantGain?: number;
  formantQ?: number;
}

export interface GlobalFXParams {
  delayTime: number;
  delayFeedback: number;
  reverbMix: number;

  // --- Mastering. Optional so older saved patches still load. ---
  /** Mid/side width. 1 = untouched, 0 = mono, >1 widens. */
  width?: number;
  /** Low shelf at 110 Hz, in dB. */
  lowShelf?: number;
  /** High shelf at 7 kHz, in dB — "air". */
  airShelf?: number;
  /** Bus compression amount, 0-1. */
  glue?: number;
  /** Master saturation, 0-1. */
  masterDrive?: number;

  // --- Effects. §4 asks for "modulation (chorus/flanger) as mood glue"; the
  // phaser is the treatment documented on the record the lead patch comes from.
  /** Phaser send, 0-1. */
  phaserMix?: number;
  /** Phaser sweep rate in Hz. */
  phaserRate?: number;
  /** Flanger send, 0-1. */
  flangerMix?: number;
  /** Flanger sweep rate in Hz. */
  flangerRate?: number;
  /** Flanger regeneration, 0-0.9. */
  flangerFeedback?: number;
  /** Echo division of a beat: 0.25 = sixteenth, 0.5 = eighth, 0.75 = dotted. */
  delayDivision?: number;
  /** Bounce the echo between the channels. */
  delayPingPong?: boolean;
  /** Reverb tail length in seconds, 0.6-5. */
  reverbSize?: number;
  /** How fast the tail loses its top end, 0-1. */
  reverbDamp?: number;
  /** How far the kick ducks everything else, 0-0.9. */
  sidechain?: number;
  /** How long the duck takes to recover, in seconds. */
  sidechainRelease?: number;

  // --- Return levels. Voices decide how much they send; these decide how
  // much comes back. Without them an effect is either on at unity or absent.
  /** Chorus return level, 0-1.5. */
  chorusMix?: number;
  /** Echo return level, 0-1.5. */
  delayMix?: number;
  /** Cutoff of the lowpass in the echo's feedback path, in Hz. */
  delayDamp?: number;
  /** Gap before the reverb tail arrives, in seconds. */
  reverbPreDelay?: number;
  /** How wide the phaser sweeps, 0-1. */
  phaserDepth?: number;

  // --- Tape. The whole mix printed to a cassette and played back on a
  // machine that has seen better days. All optional and all off by default,
  // so every existing patch renders exactly as it did.
  /** Wow: slow speed wander of the whole mix, peak deviation in cents, 0-40. */
  tapeWow?: number;
  /** Wow rate in Hz, 0.05-4. */
  tapeWowRate?: number;
  /** Flutter: fast capstan wobble, peak deviation in cents, 0-12. */
  tapeFlutter?: number;
  /** Tape hiss level, 0-1. */
  tapeHiss?: number;
  /** Bandwidth of the tape in Hz: a lowpass on the whole mix. 0 means off. */
  tapeTone?: number;

  // --- More mastering, all flat or stock by default.
  /** Peaking band at 320 Hz, in dB: the boxy low-mid of a dense synth mix. */
  lowMid?: number;
  /** Peaking band at 3.2 kHz, in dB. */
  presence?: number;
  /** Everything below this frequency, in Hz, summed to mono. 10 = off. */
  bassMono?: number;
  /** Limiter threshold in dB, -12 to 0. Default -3. */
  limiterThreshold?: number;
  /** Gain into the master chain, before the bus compressor and limiter, 0.1-2. Default 1. */
  masterTrim?: number;

  // --- Drum voicing per song. Absent fields keep the stock kit.
  /** Kick pitch at the strike, in Hz (falls to 48). Default 165. */
  kickPitch?: number;
  /** Kick body decay in seconds. Default 0.34. */
  kickDecay?: number;
  /** Kick click level, 0-1. Default 0.3. */
  kickClick?: number;
  /** How long the kick's pitch takes to fall to 48 Hz, in seconds. Default 0.09. */
  kickSweep?: number;
  /** How long the kick's body stays at full level before it decays, in seconds. Default 0. */
  kickHold?: number;
  /** How long the snare's reverb is let through before the gate shuts, in s. Default 0.11. */
  snareGate?: number;
  /** Snare send into the plate, 0-1.5. Default 0.9. */
  snareVerb?: number;
  /** A layered clap under the snare, 0-1. Default 0. */
  snareClap?: number;
  /** Snare shell tuning multiplier. Default 1. */
  snareTone?: number;
  /** Level of the snare's noise against its shell. Default 0.62. */
  snareNoise?: number;
  /** Centre of the snare's noise band, in Hz. Default 1900. */
  snareBand?: number;
  /** Level of the snare shell's upper tone (331 Hz at stock tuning). Default 0.24. */
  snareRing?: number;
  /** Hi-hat decay in seconds. Default 0.07. */
  hatDecay?: number;
  /** Noise mixed into the hat's six square oscillators, 0-1. Default 0: metal only. */
  hatNoise?: number;
  /** Centre of the hat's band, in Hz. Default 10200. */
  hatTone?: number;
  /** How long the snare's noise rings, in seconds. Default 0.19. */
  snareDecay?: number;
  /** Level of a second, brighter noise layer above 5 kHz: the wires. Default 0. */
  snareWires?: number;
  /** Highpass on what is sent to the reverb, in Hz. Default none. */
  reverbLowCut?: number;
}

/**
 * The tape is the one effect a song is allowed to move while it plays: a
 * memory is not equally sharp all the way through. Each event glides the tape
 * towards new settings from its step onward. Values are the same units as the
 * GlobalFXParams fields of the same names.
 */
export interface TapeAutomation {
  step: number;
  wow?: number;
  flutter?: number;
  hiss?: number;
  tone?: number;
  /** Time constant of the glide, in seconds. */
  glide?: number;
  /**
   * Filter cutoff of a part, as a multiple of its patch's own, for notes
   * that start from this step on: a filter opening over an intro. Not a
   * tape move, but it travels with them because it is the same kind of
   * thing, a setting a song changes while it plays.
   */
  cutoff?: Partial<Record<string, number>>;
  /**
   * A bed of noise in the mix itself, 0-1, from this step on: the hiss a
   * section is produced with, as an instrument rather than as tape. It is
   * white noise above 2 kHz, falling away gently above 10, wide, and it does
   * not pass through the tape stage, so a song can use it with the tape off.
   */
  noise?: number;
}

export interface NoteEvent {
  id: string;
  note: string;
  startStep: number;
  duration: number;
  velocity: number;
}

export interface SequencerStep {
  active: boolean;
  velocity: number;
}

export type TrackType = 'kick' | 'snare' | 'hihat' | 'fx' | 'lead' | 'bass' | 'pad' | 'pluck';

export interface Track {
  id: TrackType;
  name: string;
  color: string;
  volume: number;
  isCollapsed: boolean;
  isMuted?: boolean;
  isSoloed?: boolean;
  steps?: SequencerStep[];
  notes?: NoteEvent[];
}
