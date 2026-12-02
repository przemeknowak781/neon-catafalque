import { CHORD_PALETTES, MODES, type GenMode } from "./earwormGenerator";

/**
 * Live harmony: chords chosen for a melody while it is being played.
 *
 * The model is the one MySong uses to accompany a sung melody (Simon, Morris &
 * Basu, "MySong: Automatic Accompaniment Generation for Vocal Melodies", CHI
 * 2008, pp. 725-734): chords are the hidden states of a Markov chain, the
 * melody heard over each chord is the observation, and one weight — their
 * "jazz factor" — multiplies the log-probability of the observation, so that
 * a low setting favours "good chord progressions" and a high one "chords that
 * very closely fit the input notes". FOLLOW below is that weight.
 *
 * Two things differ, and both are stated rather than hidden:
 *
 * 1. MySong runs Viterbi over a finished recording. A piano cannot wait for
 *    the end of the song: a chord has to sound when the note does. Every
 *    chord already played is committed — it was heard — so the right online
 *    decision is the best chord given the committed one before it, which is
 *    what `decide` computes. There is no look-ahead and no revision of the
 *    past beyond a short grace window at the start of each chord, where a
 *    note played on the downbeat may still correct the chord that downbeat
 *    was given.
 *
 * 2. MySong learns its transition and observation tables from 298 lead
 *    sheets. These tables are written by hand from published music theory,
 *    each with its source, and are checked against what they produce in
 *    scripts/verifyEarworm.ts rather than fitted to a corpus. They are a
 *    stated model, not a learned one.
 */

// --- pitch helpers ----------------------------------------------------------

export const mod12 = (n: number) => ((n % 12) + 12) % 12;
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Display spelling: the flat and sharp signs, not b and #. */
const pretty = (name: string) => name.replace('#', '♯').replace(/^([A-G])b/, '$1♭');

export type Quality = 'maj' | 'min' | 'dim' | 'aug';

const QUALITY_INTERVALS: Record<Quality, readonly [number, number]> = {
  maj: [4, 7],
  min: [3, 7],
  dim: [3, 6],
  aug: [4, 8],
};

export interface LiveChord {
  /** Root pitch class, 0-11, absolute. */
  root: number;
  quality: Quality;
  /** Root, third, fifth, as absolute pitch classes. */
  pcs: readonly number[];
  /** The seventh a voicing may add: the mode's own, or a minor seventh on a borrowed dominant. */
  seventh: number;
  /** Scale degree 0-6 of the root, or -1 for a borrowed chord. */
  degree: number;
  /** Roman numeral relative to the tonic, flats and sharps relative to the major scale. */
  roman: string;
  /** Chord symbol, spelled for the key: 'E♭', 'Cm', 'B°'. */
  name: string;
  /** Borrowed from outside the mode. */
  colour: boolean;
  /** Stable identity, for comparing chords across key changes. */
  id: string;
}

const ROMAN = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];

function qualityOf(third: number, fifth: number): Quality | null {
  if (third === 4 && fifth === 7) return 'maj';
  if (third === 3 && fifth === 7) return 'min';
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 4 && fifth === 8) return 'aug';
  return null;
}

/**
 * Which way a key is spelled. The 7-note modes are spelled from the major
 * scale they are rotations of: D dorian is C major's notes, so no flats; G
 * dorian is F major's, so B♭. The altered scales borrow the spelling of the
 * natural minor or major on the same tonic.
 */
const PARENT_OFFSET: Partial<Record<GenMode, number>> = {
  ionian: 0, major_pentatonic: 0, dorian: 10, phrygian: 8, lydian: 7, mixolydian: 5,
  aeolian: 3, minor_pentatonic: 3, harmonic_minor: 3, melodic_minor: 3,
  phrygian_dominant: 8, double_harmonic: 8,
};
const FLAT_MAJORS = new Set([5, 10, 3, 8, 1]); // F, B♭, E♭, A♭, D♭

export function prefersFlats(tonic: number, mode: GenMode): boolean {
  return FLAT_MAJORS.has(mod12(tonic + (PARENT_OFFSET[mode] ?? 0)));
}

export function pcName(pc: number, flats: boolean): string {
  return pretty((flats ? FLATS : SHARPS)[mod12(pc)]);
}

export function makeChord(root: number, quality: Quality, tonic: number, mode: GenMode, degree: number, colour: boolean, seventh?: number): LiveChord {
  const [third, fifth] = QUALITY_INTERVALS[quality];
  const r = mod12(root);
  const interval = mod12(r - tonic);
  let roman = ROMAN[interval];
  if (quality === 'min' || quality === 'dim') roman = roman.toLowerCase();
  if (quality === 'dim') roman += '°';
  if (quality === 'aug') roman += '+';
  // A root the numeral marks flat is spelled flat (♭VII in C is B♭, not A♯),
  // one it marks sharp is spelled sharp, and the rest follow the key.
  const flats = roman.includes('♭') ? true : roman.includes('♯') ? false : prefersFlats(tonic, mode);
  const suffix = quality === 'maj' ? '' : quality === 'min' ? 'm' : quality === 'dim' ? '°' : '+';
  return {
    root: r,
    quality,
    pcs: [r, mod12(r + third), mod12(r + fifth)],
    seventh: mod12(seventh ?? r + 10),
    degree,
    roman,
    name: `${pcName(r, flats)}${suffix}`,
    colour,
    id: `${r}${quality}`,
  };
}

/**
 * The chord three or more struck notes spell, if they spell one: a triad,
 * or a triad with its minor or major seventh. Played that way, the notes
 * are the player's own harmony and are taken as given, in the key or not.
 */
export function spelledChord(pcsIn: readonly number[], tonic: number, mode: GenMode): LiveChord | null {
  const pcs = [...new Set(pcsIn.map(mod12))];
  if (pcs.length < 3 || pcs.length > 4) return null;
  const scale = (MODES[mode] as readonly number[]).map((i) => mod12(i + tonic));
  for (const root of pcs) {
    for (const q of ['maj', 'min', 'dim', 'aug'] as Quality[]) {
      const [third, fifth] = QUALITY_INTERVALS[q];
      const triad = [root, mod12(root + third), mod12(root + fifth)];
      if (!triad.every((pc) => pcs.includes(pc))) continue;
      const rest = pcs.filter((pc) => !triad.includes(pc));
      if (rest.length > 1) continue;
      if (rest.length === 1 && ![10, 11].includes(mod12(rest[0] - root))) continue;
      const degree = scale.indexOf(root);
      const diatonic = degree >= 0 && triad.every((pc) => scale.includes(pc));
      return makeChord(root, q, tonic, mode, diatonic ? degree : -1, !diatonic, rest[0]);
    }
  }
  return null;
}

// --- the chord vocabulary --------------------------------------------------

/**
 * Borrowed chords, offered only when colour is on. Each is the standard
 * borrowing for its mode family, as semitones above the tonic and a quality:
 *
 * - Minor modes take the major dominant, V, whose third is the leading tone:
 *   the reason harmonic minor exists, and the generator's own palette for it
 *   (i - iv - V - ♭VI). A melody that raises the seventh asks for this chord.
 * - Major modes take the flat side — ♭VII and iv, mixture from the parallel
 *   minor — which earworm.md §3.2 calls the common "flat-side" resources of
 *   rock harmony, and the two secondary dominants pop uses most, II (V of V)
 *   and III (V of vi).
 * - Harmonic and melodic minor take back the natural minor's ♭III and ♭VII.
 */
const COLOUR_CHORDS: Partial<Record<GenMode, readonly (readonly [number, Quality])[]>> = {
  aeolian: [[7, 'maj']],
  minor_pentatonic: [[7, 'maj']],
  dorian: [[7, 'maj']],
  phrygian: [[7, 'maj']],
  harmonic_minor: [[3, 'maj'], [10, 'maj']],
  melodic_minor: [[3, 'maj'], [10, 'maj']],
  ionian: [[10, 'maj'], [5, 'min'], [2, 'maj'], [4, 'maj']],
  major_pentatonic: [[10, 'maj'], [5, 'min'], [2, 'maj'], [4, 'maj']],
  mixolydian: [[7, 'maj']],
  lydian: [[5, 'maj']],
};

export function chordVocabulary(tonic: number, mode: GenMode, colour: boolean): LiveChord[] {
  const scale = MODES[mode] as readonly number[];
  const palette = CHORD_PALETTES[mode] ?? [0, 3, 4];
  const out: LiveChord[] = [];
  for (const d of palette) {
    const root = scale[d];
    const third = mod12(scale[(d + 2) % 7] - root);
    const fifth = mod12(scale[(d + 4) % 7] - root);
    const q = qualityOf(third, fifth);
    if (!q) continue;
    out.push(makeChord(tonic + root, q, tonic, mode, d, false, tonic + scale[(d + 6) % 7]));
  }
  if (colour) {
    for (const [interval, q] of COLOUR_CHORDS[mode] ?? []) {
      const root = mod12(tonic + interval);
      if (out.some((c) => c.root === root && c.quality === q)) continue;
      out.push(makeChord(root, q, tonic, mode, -1, true));
    }
  }
  return out;
}

// --- observation: how well a note sits on a chord ---------------------------

/**
 * Fit of one pitch over one chord, by the interval above the chord's root,
 * from -1 (a clash) to 1 (a chord tone).
 *
 * Chord tones score highest, and equally, which is earworm.md §6's rule read
 * backwards: a strong-beat note prefers "root/third/fifth" (grouped, at
 * 0.65), so the chord a strong-beat note is given should contain it. The rest is the available-tensions and
 * avoid-notes convention of chord-scale theory (Levine, The Jazz Theory Book,
 * 1995): the ninth, and the sixth and sevenths a chord's own scale supplies,
 * are colours; a note a semitone above a chord tone — the fourth over a major
 * triad, the flat sixth over a minor one, any flat ninth — is the clash.
 * The numbers are a hand-set ordering of that convention, not measurements.
 */
const FIT: Record<Quality, readonly number[]> = {
  //      R    ♭9    9    ♭3/♯9  3    4/11  ♭5/♯11  5    ♭6    6    ♭7    7
  maj: [1.0, -1.0, 0.35, -0.5, 1.0, -0.6, -0.3, 1.0, -0.9, 0.3, 0.2, 0.3],
  min: [1.0, -1.0, 0.35, 1.0, -1.0, 0.25, -0.6, 1.0, -0.7, 0.1, 0.4, -0.3],
  dim: [1.0, -1.0, 0.2, 1.0, -0.8, 0.1, 0.9, -0.6, 0.0, 0.2, 0.3, -0.4],
  aug: [1.0, -1.0, 0.3, -0.6, 1.0, -0.4, 0.0, -0.6, 0.9, -0.3, 0.2, 0.3],
};

export const noteFit = (pc: number, chord: LiveChord): number => FIT[chord.quality][mod12(pc - chord.root)];

export const isChordTone = (pc: number, chord: LiveChord): boolean => chord.pcs.includes(mod12(pc));

interface Evidence { pc: number; weight: number; bass?: boolean }

/**
 * Weighted mean fit of the evidence to a chord. The mean is taken over at
 * least EVIDENCE_FLOOR of weight, so a single held-over note, or nothing,
 * does not count as much as a struck downbeat: thin evidence leaves the
 * decision to the progression.
 */
const EVIDENCE_FLOOR = 0.6;

function fitOf(evidence: readonly Evidence[], chord: LiveChord): number {
  let sum = 0;
  let total = 0;
  for (const e of evidence) {
    sum += e.weight * noteFit(e.pc, chord);
    total += e.weight;
    // A played low note under others is taken as the bass: the root of the
    // chord the player means, unless the chord is in inversion.
    if (e.bass && e.pc === chord.root) sum += 0.2 * e.weight;
  }
  return total > 0 ? sum / Math.max(total, EVIDENCE_FLOOR) : 0;
}

// --- transitions: which chord follows which ---------------------------------

/**
 * Root motion, from Meeùs ("Toward a Post-Schoenbergian Grammar of Tonal and
 * Pre-tonal Harmonic Progressions", Music Theory Online 6(1), 2000, ¶7):
 * "dominant" progressions are a fifth down (the principal one) or, as
 * substitutes, a third down or a second up; "subdominant" progressions are
 * their reverses. In the Bach chorale he counts, 23 of 25 progressions are
 * dominant (¶11). Rock and pop are far less directional — earworm.md §3.2
 * cites Temperley's corpus work for "less classical directional push" and
 * the flat-side descent i - ♭VII - ♭VI is the genre's signature — so the
 * dominant family is preferred here, not required.
 *
 * Indexed by the root's rise in semitones.
 */
const ROOT_MOTION = [
  0.0,   // 0  same root, different quality
  -0.3,  // 1  semitone up
  0.35,  // 2  second up: dominant substitute (IV-V)
  0.0,   // 3  minor third up
  0.0,   // 4  major third up
  0.6,   // 5  fourth up = fifth down: the principal dominant progression (V-I, I-IV)
  -0.5,  // 6  tritone
  0.15,  // 7  fifth up: subdominant, but the plagal IV-I rock leans on
  0.35,  // 8  major third down: dominant substitute (I-♭VI)
  0.35,  // 9  minor third down: dominant substitute (I-vi)
  0.1,   // 10 second down: the flat-side descent (i-♭VII-♭VI)
  -0.1,  // 11 semitone down (♭VI-V, the Andalusian close)
];

/**
 * How often a chord on each root is used, by its rise above the tonic, as a
 * plain preference rather than a frequency: earworm.md §3.2 (citing
 * Temperley's rock-corpus work) names IV, V, ♭VII and VI as the common roots
 * besides the tonic, and the supertonic and mediant are the rare ones in the
 * same literature. Without this the transition table alone prefers ii and
 * iii whenever they share the melody note, because their root motions are
 * "dominant" ones — and a song that wanders I - ii - iii - ii sounds like
 * nobody's progression.
 */
const ROOT_PRIOR = [
  0.3,   // 0  I / i
  -0.1,  // 1  ♭II
  0.0,   // 2  ii
  0.05,  // 3  ♭III
  -0.15, // 4  iii / III
  0.3,   // 5  IV / iv
  -0.3,  // 6  ♯IV
  0.3,   // 7  V / v
  0.2,   // 8  ♭VI
  0.15,  // 9  vi / VI
  0.2,   // 10 ♭VII
  -0.2,  // 11 vii°
];

export interface HarmonyConfig {
  /** Tonic pitch class, 0-11. */
  tonic: number;
  mode: GenMode;
  /** Re-estimate the key from what is played. */
  autoKey: boolean;
  /** Offer the borrowed chords. */
  colour: boolean;
  /** A loop of scale degrees to lean on (HARMONY_PRESETS), or null. */
  loop: readonly number[] | null;
  /** Weight on the melody against the progression: MySong's jazz factor. */
  follow: number;
  /** Harmonic rhythm: chord per bar, half bar or two bars against a clock, or free. */
  rhythm: HarmonicRhythm;
}

export type HarmonicRhythm = 'free' | 'half' | 'bar' | 'twoBars';

export const DEFAULT_HARMONY: HarmonyConfig = {
  tonic: 0, mode: 'aeolian', autoKey: false, colour: true, loop: null, follow: 2, rhythm: 'bar',
};

const SLOT_STEPS: Record<Exclude<HarmonicRhythm, 'free'>, number> = { half: 8, bar: 16, twoBars: 32 };

function transition(from: LiveChord | null, to: LiveChord, config: HarmonyConfig, tonicPc: number): number {
  let score = ROOT_PRIOR[mod12(to.root - tonicPc)];
  if (to.colour) score -= 0.4;
  if (to.quality === 'dim') score -= 0.3;
  const loop = config.loop;
  if (loop && to.degree >= 0 && loop.includes(to.degree)) score += 0.2;
  if (!from) return score + (to.root === tonicPc ? 0.7 : 0);
  score += ROOT_MOTION[mod12(to.root - from.root)];
  // Arrival on the tonic from a chord with a leading tone or a flat-seventh
  // pull: the cadence every mode keeps.
  const fromInterval = mod12(from.root - tonicPc);
  if (to.root === tonicPc && (fromInterval === 7 || fromInterval === 10 || fromInterval === 11)) score += 0.4;
  if (loop && from.degree >= 0 && to.degree >= 0) {
    for (let i = 0; i < loop.length; i++) {
      if (loop[i] === from.degree && loop[(i + 1) % loop.length] === to.degree && from.degree !== to.degree) {
        score += 0.8;
        break;
      }
    }
  }
  return score;
}

// --- key finding --------------------------------------------------------------

/**
 * Probe-tone key profiles, Krumhansl & Kessler ("Tracing the Dynamic Changes
 * in Perceived Tonal Organization in a Spatial Representation of Musical
 * Keys", Psychological Review 89(4), 1982, Figure 2): how well each of the
 * twelve tones was rated to fit a major or minor key context, tonic first.
 * The paper plots them rather than tabulating them; these are the values
 * commonly quoted for them, and they agree with Figure 2 to the precision
 * the graph can be read. Correlating a duration-weighted pitch-class
 * histogram with these, rotated to each tonic, is the Krumhansl-Schmuckler
 * key-finding algorithm (Krumhansl, Cognitive Foundations of Musical Pitch,
 * 1990).
 */
export const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
export const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

export interface KeyEstimate { tonic: number; minor: boolean; r: number }

/** The best of the 24 keys by correlation alone: the Krumhansl-Schmuckler algorithm as published. */
export function estimateKeyKS(histogram: readonly number[]): KeyEstimate {
  let best: KeyEstimate = { tonic: 0, minor: true, r: -2 };
  for (let tonic = 0; tonic < 12; tonic++) {
    const major = keyCorrelation(histogram, tonic, false);
    const minor = keyCorrelation(histogram, tonic, true);
    if (major > best.r) best = { tonic, minor: false, r: major };
    if (minor > best.r) best = { tonic, minor: true, r: minor };
  }
  return best;
}

const MAJOR_SET = [0, 2, 4, 5, 7, 9, 11];

export interface CollectionEstimate {
  /** Root of the major scale whose seven notes hold the most of what was played. */
  root: number;
  /** The share of the played duration inside those seven notes, 0-1. */
  coverage: number;
}

/**
 * Which seven notes a melody is using: the diatonic collection holding the
 * most of the played duration, ties within 2% broken by the probe-tone
 * correlation of its major or relative-minor tonic.
 *
 * It stops there on purpose. Correlation with the profiles, on melodies,
 * confuses a key with its relative and its neighbours — Temperley ("What's
 * Key for Key? The Krumhansl-Schmuckler Key-Finding Algorithm
 * Reconsidered", Music Perception 17(1), 1999) discusses why — and on this
 * generator's own leads it rarely names the tonic (the melodies lean on the
 * third, the fifth and the colour degrees by design, earworm.md §6). The
 * collection it gets right far more often, and the collection is what
 * decides which chords exist. Which of its notes is home is left to the
 * player's Scale setting. verifyEarworm measures both.
 */
export function estimateCollection(histogram: readonly number[]): CollectionEstimate {
  const total = histogram.reduce((s, x) => s + x, 0);
  if (total <= 0) return { root: 0, coverage: 0 };
  const coverage = Array.from({ length: 12 }, (_, root) =>
    MAJOR_SET.reduce((s, i) => s + histogram[mod12(root + i)], 0) / total);
  const top = Math.max(...coverage);
  let best = { root: 0, coverage: 0, r: -2 };
  coverage.forEach((c, root) => {
    if (c < top - 0.02) return;
    const r = Math.max(keyCorrelation(histogram, root, false), keyCorrelation(histogram, mod12(root + 9), true));
    if (r > best.r) best = { root, coverage: c, r };
  });
  return { root: best.root, coverage: best.coverage };
}

/** Share of the played duration inside a collection. */
export function coverageOf(histogram: readonly number[], root: number): number {
  const total = histogram.reduce((s, x) => s + x, 0);
  return total > 0 ? MAJOR_SET.reduce((s, i) => s + histogram[mod12(root + i)], 0) / total : 0;
}

/** The tonic a mode has on a collection: D for Dorian on C major's notes. */
export function tonicOnCollection(root: number, mode: GenMode): number {
  return mod12(root - (PARENT_OFFSET[mode] ?? 0));
}

/** The collection a key's mode is drawn from. */
export function collectionOf(tonic: number, mode: GenMode): number {
  return mod12(tonic + (PARENT_OFFSET[mode] ?? 0));
}

function keyCorrelation(histogram: readonly number[], tonic: number, minor: boolean): number {
  const rotated = Array.from({ length: 12 }, (_, i) => histogram[mod12(i + tonic)]);
  return correlation(rotated, minor ? KK_MINOR : KK_MAJOR);
}


// --- the harmonizer ---------------------------------------------------------------

/** A melody note as the harmonizer saw it. */
interface Heard {
  midi: number;
  velocity: number;
  on: number;
  off: number | null;
  /** Position in sixteenth steps on the clock, rounded, when there is one. */
  step: number | null;
}

export interface ChordEvent {
  chord: LiveChord;
  /** Audio time the chord starts. */
  at: number;
  /** Step on the clock it starts, when there is one. */
  step: number | null;
  /** Why it changed: a new slot, a correction in the grace window, a clash at mid-slot, or a free change. */
  kind: 'start' | 'slot' | 'grace' | 'mid' | 'free' | 'key' | 'manual';
}

export interface Decision {
  chord: LiveChord | null;
  changed: boolean;
  /** When the chord should sound: never earlier than requested, and never in the past of the caller's clock. */
  at: number;
  kind: ChordEvent['kind'];
}

/** Metric weight of a sixteenth position in a 4/4 bar: earworm.md §5's anchors on beats 1 and 3. */
export function metricWeight(step: number): number {
  const s = ((step % 16) + 16) % 16;
  if (s === 0) return 1.0;
  if (s === 8) return 0.8;
  if (s % 4 === 0) return 0.6;
  if (s % 2 === 0) return 0.4;
  return 0.25;
}

/** Steps after a chord's start in which a downbeat note may still correct it: an eighth note. */
export const GRACE_STEPS = 2;
/** How much better a correction has to be than the chord already sounding. */
const REVISE_MARGIN = 0.15;
/**
 * Half way through a long slot the chord may move if the note there is not
 * one of its tones and another chord beats it by this much. On any other
 * beat it takes a clash (a note fitting worse than CLASH) to move it.
 */
const MID_MARGIN = 0.4;
const CLASH = -0.5;
/** Notes struck within this of a free-time change are the same chord, arriving: they may correct it. */
const STRUM = 0.08;
/** In free time, no change sooner than this after the last one, in seconds. */
const FREE_MIN_HOLD = 0.3;
/**
 * What keeping the sounding chord is worth at a slot boundary, against a
 * transition score: as much as a plain progression, less than a strong one
 * (a fifth down to a primary triad scores 0.9), so with the melody equally
 * happy either way the chord moves only for a good reason.
 */
const SLOT_STAY = 0.6;

export class LiveHarmonizer {
  config: HarmonyConfig;
  private vocabulary: LiveChord[] = [];
  private notes: Heard[] = [];
  private events: ChordEvent[] = [];
  private clock: { start: number; secondsPerStep: number } | null = null;
  /** Slot index the current chord was decided for, on the clock. */
  private slot = -1;
  /** The note group being decided in free time: when it began, and the chord before it. */
  private group: { start: number; from: LiveChord | null; pushed: boolean } | null = null;
  /** Slot in which a mid-slot change has already been made: one per slot. */
  private movedInSlot = -1;
  private histogram = new Array<number>(12).fill(0);
  private histogramAt = 0;
  private keyVotes = 0;
  /** The key in force, which autoKey may move away from the configured one. */
  tonic: number;
  mode: GenMode;

  constructor(config: Partial<HarmonyConfig> = {}) {
    this.config = { ...DEFAULT_HARMONY, ...config };
    this.tonic = this.config.tonic;
    this.mode = this.config.mode;
    this.rebuild();
  }

  setConfig(partial: Partial<HarmonyConfig>) {
    const keyChanged = (partial.tonic !== undefined && partial.tonic !== this.config.tonic) ||
      (partial.mode !== undefined && partial.mode !== this.config.mode);
    this.config = { ...this.config, ...partial };
    if (keyChanged || partial.autoKey === false) {
      this.tonic = this.config.tonic;
      this.mode = this.config.mode;
    }
    this.rebuild();
  }

  private rebuild() {
    this.vocabulary = chordVocabulary(this.tonic, this.mode, this.config.colour);
  }

  get chords(): readonly LiveChord[] { return this.vocabulary; }
  get history(): readonly ChordEvent[] { return this.events; }
  get current(): LiveChord | null { return this.events.length ? this.events[this.events.length - 1].chord : null; }

  /** Forget everything played; the key returns to the configured one. */
  reset() {
    this.notes = [];
    this.events = [];
    this.slot = -1;
    this.group = null;
    this.movedInSlot = -1;
    this.histogram.fill(0);
    this.keyVotes = 0;
    this.tonic = this.config.tonic;
    this.mode = this.config.mode;
    this.rebuild();
  }

  /**
   * Run against a clock of sixteenth steps from `start`, or free when null.
   * `keepSlot` is for a tempo change mid-run: the clock is re-anchored so the
   * step count carries on, and the slot in progress stays the slot.
   */
  setClock(start: number | null, secondsPerStep = 0.125, keepSlot = false) {
    this.clock = start === null ? null : { start, secondsPerStep };
    if (!keepSlot) this.slot = -1;
  }

  /**
   * The player chose the chord: it sounds from `time` and the harmony carries
   * on from it, so the next decision is made with this chord as the one
   * before.
   */
  force(chord: LiveChord, time: number): Decision {
    const step = this.stepAt(time);
    this.push(chord, time, step === null ? null : Math.round(step), 'manual');
    return { chord, changed: true, at: time, kind: 'manual' };
  }

  stepAt(time: number): number | null {
    if (!this.clock) return null;
    return (time - this.clock.start) / this.clock.secondsPerStep;
  }

  timeOfStep(step: number): number {
    return this.clock ? this.clock.start + step * this.clock.secondsPerStep : 0;
  }

  private get slotSteps(): number | null {
    return this.config.rhythm === 'free' || !this.clock ? null : SLOT_STEPS[this.config.rhythm];
  }

  /** The chords worth trying next from the current one, with the model's relative weights. */
  likelyNext(count = 3): { chord: LiveChord; weight: number }[] {
    const from = this.current;
    const scored = this.vocabulary
      .filter((c) => !from || c.id !== from.id)
      .map((c) => ({ chord: c, s: transition(from, c, this.config, this.tonic) }));
    const max = Math.max(...scored.map((x) => x.s));
    const exp = scored.map((x) => ({ chord: x.chord, e: Math.exp(2 * (x.s - max)) }));
    const total = exp.reduce((s, x) => s + x.e, 0);
    return exp.sort((a, b) => b.e - a.e).slice(0, count).map((x) => ({ chord: x.chord, weight: x.e / total }));
  }

  /** Which seven notes the playing has used, and how much of it they hold. */
  keyEstimate(): CollectionEstimate & { notes: number } {
    const total = this.histogram.reduce((s, x) => s + x, 0);
    return { ...estimateCollection(this.histogram), notes: total };
  }

  // --- input ---

  noteOn(midi: number, velocity: number, time: number): Decision {
    this.decayHistogram(time);
    this.histogram[mod12(midi)] += 0.25 + 0.75 * velocity;
    const step = this.stepAt(time);
    const heard: Heard = { midi, velocity, on: time, off: null, step: step === null ? null : Math.round(step) };
    this.notes.push(heard);
    this.prune(time);
    const keyMoved = this.updateKey();
    const decision = this.slotSteps === null ? this.decideFree(time) : this.decideOnClock(heard, time);
    if (keyMoved && !decision.changed) decision.kind = 'key';
    return decision;
  }

  noteOff(midi: number, time: number) {
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i];
      if (n.midi === midi && n.off === null) {
        n.off = time;
        // Held notes weigh more in the key estimate: duration is what the
        // probe-tone profiles were compared against in key-finding work.
        this.histogram[mod12(midi)] += Math.min(2, Math.max(0, time - n.on));
        return;
      }
    }
  }

  /**
   * A new slot on the clock: the chord for it is decided now, slightly
   * ahead of its downbeat, from the notes that will be sounding across the
   * barline and any played just early for it, and from the chord before.
   */
  slotStart(slot: number, time: number): Decision {
    const steps = this.slotSteps;
    if (steps === null) return { chord: this.current, changed: false, at: time, kind: 'slot' };
    this.slot = slot;
    const start = slot * steps;
    const evidence = this.slotEvidence(start, time);
    const current = this.current;
    if (evidence.length === 0) {
      // Silence: hold the chord, unless there is a loop to walk.
      if (current && !this.config.loop) return { chord: current, changed: false, at: time, kind: 'slot' };
    }
    const best = this.best(evidence, current);
    if (current && best.id === current.id) return { chord: current, changed: false, at: time, kind: 'slot' };
    this.push(best, time, start, current ? 'slot' : 'start');
    return { chord: best, changed: true, at: time, kind: current ? 'slot' : 'start' };
  }

  // --- decisions ---

  private decideOnClock(heard: Heard, time: number): Decision {
    const steps = this.slotSteps!;
    const current = this.current;
    const q = heard.step!;
    const slot = Math.floor(q / steps);
    if (!current) {
      // First note before any slot has been scheduled: start here.
      const best = this.best(this.slotEvidence(slot * steps, time), null);
      this.push(best, time, q, 'start');
      return { chord: best, changed: true, at: time, kind: 'start' };
    }
    if (slot !== this.slot) return { chord: current, changed: false, at: time, kind: 'slot' };
    // A chord the player chose holds for the rest of its slot.
    const last = this.events[this.events.length - 1];
    if (last.kind === 'manual' && last.step !== null && last.step >= slot * steps) {
      return { chord: current, changed: false, at: time, kind: 'manual' };
    }
    const offset = q - slot * steps;
    if (offset <= GRACE_STEPS) {
      // The grace window: this note is the downbeat's note, a little late.
      // The slot's chord is re-decided from the chord before it, and replaced
      // only if the new choice is clearly better.
      const start = slot * steps;
      const evidence = this.slotEvidence(start, time);
      const prev = this.chordBefore(start);
      const spelled = this.spelledIn(this.notes.filter((n) => n.step !== null && n.step >= start && n.step <= start + GRACE_STEPS));
      if (spelled) {
        if (spelled.id === current.id) return { chord: current, changed: false, at: time, kind: 'grace' };
        this.revise(spelled, time, start);
        return { chord: spelled, changed: true, at: time, kind: 'grace' };
      }
      const best = this.best(evidence, prev);
      if (best.id !== current.id && this.score(evidence, prev, best) > this.score(evidence, prev, current) + REVISE_MARGIN) {
        this.revise(best, time, start);
        return { chord: best, changed: true, at: time, kind: 'grace' };
      }
      return { chord: current, changed: false, at: time, kind: 'grace' };
    }
    // Half way through a long slot, a note that is not a chord tone may move
    // the chord; on any other beat only a clash does. Off the beat, a
    // non-chord tone is a passing or neighbour note, which §6 allows freely.
    const struck = this.spelledIn(this.notes.filter((n) => n.step === q && time - n.on < STRUM));
    if (struck) {
      if (struck.id === current.id) return { chord: current, changed: false, at: time, kind: 'mid' };
      this.push(struck, time, q, 'mid');
      return { chord: struck, changed: true, at: time, kind: 'mid' };
    }
    const mid = steps >= 16 ? steps / 2 : null;
    const atMid = mid !== null && offset >= mid && offset <= mid + GRACE_STEPS;
    const onBeat = q % 4 === 0;
    if (atMid || onBeat) {
      const start = atMid ? slot * steps + mid! : q;
      const evidence = this.slotEvidence(start, time);
      const fit = fitOf(evidence, current);
      // A dissonance reached by step from a chord tone is a passing or
      // neighbour note on its way somewhere (the counterpoint textbook's
      // definition); only an outright clash with the chord moves it.
      const before = this.notes.filter((n) => n !== heard && n.on < heard.on).pop();
      const passing = !isChordTone(heard.midi, current) && before !== undefined &&
        isChordTone(before.midi, current) && Math.abs(heard.midi - before.midi) <= 2;
      const threshold = passing ? -0.9 : atMid ? 0.5 : CLASH;
      if (fit < threshold && this.movedInSlot !== slot) {
        const best = this.best(evidence, current);
        if (best.id !== current.id && this.score(evidence, current, best) > this.score(evidence, current, current) + MID_MARGIN) {
          this.push(best, time, start, 'mid');
          this.movedInSlot = slot;
          return { chord: best, changed: true, at: time, kind: 'mid' };
        }
      }
    }
    return { chord: current, changed: false, at: time, kind: 'slot' };
  }

  private decideFree(time: number): Decision {
    // Notes struck within STRUM of the first are one event — a chord played
    // by hand arrives over a few tens of milliseconds — and are decided
    // together, as at the first one's moment, from the chord before them.
    if (!this.group || time - this.group.start > STRUM) {
      this.group = { start: time, from: this.current, pushed: false };
    }
    const group = this.group;
    const from = group.from;
    const evidence = this.freeEvidence(group.start, time);
    if (!from) {
      const best = this.spelledIn(this.notes.filter((n) => n.on >= group.start - 1e-6)) ?? this.best(evidence, null);
      if (group.pushed) this.events[this.events.length - 1] = { ...this.events[this.events.length - 1], chord: best };
      else this.push(best, group.start, null, 'start');
      group.pushed = true;
      return { chord: best, changed: true, at: time, kind: 'start' };
    }
    const lastBefore = group.pushed ? this.events[this.events.length - 2] : this.events[this.events.length - 1];
    const elapsed = group.start - (lastBefore?.at ?? -Infinity);
    const spelled = this.spelledIn(this.notes.filter((n) => n.on >= group.start - 1e-6));
    if (elapsed < FREE_MIN_HOLD && !spelled) return { chord: this.current, changed: false, at: time, kind: 'free' };
    // Staying is worth less the longer a chord has lasted: a held chord
    // invites a change, a fresh one resists it.
    const stay = 0.4 + 0.6 * Math.exp(-(elapsed - FREE_MIN_HOLD) / 1.5);
    const best = spelled ?? this.best(evidence, from, stay);
    const current = this.current!;
    if (best.id === current.id) return { chord: current, changed: false, at: time, kind: 'free' };
    if (group.pushed) {
      if (best.id === from.id) {
        // The rest of the chord took back the change its first note made.
        this.events.pop();
        group.pushed = false;
      } else {
        this.events[this.events.length - 1] = { ...this.events[this.events.length - 1], chord: best };
      }
    } else {
      this.push(best, group.start, null, 'free');
      group.pushed = true;
    }
    return { chord: best, changed: true, at: time, kind: 'free' };
  }

  private spelledIn(notes: readonly Heard[]): LiveChord | null {
    if (notes.length < 3) return null;
    const chord = spelledChord(notes.map((n) => n.midi), this.tonic, this.mode);
    if (!chord) return null;
    // The vocabulary's own copy, when it has one, so identities compare. An
    // augmented triad is symmetrical — C-E-G♯ and A♭-C-E are the same three
    // notes — so it is matched by its notes, and named as the key names it.
    const same = (c: LiveChord) => c.pcs.length === chord.pcs.length && c.pcs.every((pc) => chord.pcs.includes(pc));
    return this.vocabulary.find((c) => c.id === chord.id) ??
      (chord.quality === 'aug' ? this.vocabulary.find((c) => c.quality === 'aug' && same(c)) : undefined) ?? chord;
  }

  /**
   * follow * fit + transition: MySong's weighted sum of log-probabilities.
   * Keeping the chord that is sounding earns `stay` instead of a transition.
   */
  private score(evidence: readonly Evidence[], from: LiveChord | null, to: LiveChord, stay = SLOT_STAY): number {
    const move = from && from.id === to.id ? stay : transition(from, to, this.config, this.tonic);
    return this.config.follow * fitOf(evidence, to) + move;
  }

  private best(evidence: readonly Evidence[], from: LiveChord | null, stay = SLOT_STAY): LiveChord {
    let best = from ?? this.vocabulary[0];
    let bestScore = from ? this.score(evidence, from, from, stay) : -Infinity;
    for (const c of this.vocabulary) {
      const s = this.score(evidence, from, c, stay);
      if (s > bestScore + 1e-9) { best = c; bestScore = s; }
    }
    return best;
  }

  private chordBefore(step: number): LiveChord | null {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      if (e.step !== null && e.step < step) return e.chord;
    }
    return null;
  }

  private push(chord: LiveChord, at: number, step: number | null, kind: ChordEvent['kind']) {
    this.events.push({ chord, at, step, kind });
    if (this.events.length > 256) this.events.splice(0, this.events.length - 256);
  }

  /** A correction replaces the slot's chord rather than adding a change after it. */
  private revise(chord: LiveChord, at: number, step: number) {
    const last = this.events[this.events.length - 1];
    if (last && last.step === step) {
      this.events[this.events.length - 1] = { chord, at: last.at, step, kind: 'grace' };
    } else {
      this.push(chord, at, step, 'grace');
    }
  }

  /**
   * What a slot's chord has to fit: notes played on or just after its start
   * at their metric weight (a note rounded onto the downbeat counts as the
   * downbeat's), and notes held across the start, at less — a note held over
   * the barline is often a suspension, struck over the old chord and meant
   * to resolve over the new one.
   */
  private slotEvidence(start: number, time: number): Evidence[] {
    const out: Evidence[] = [];
    const startTime = this.timeOfStep(start);
    for (const n of this.notes) {
      if (n.step === null) continue;
      const v = 0.75 + 0.25 * n.velocity;
      if (n.step >= start && n.step <= start + GRACE_STEPS) {
        out.push({ pc: mod12(n.midi), weight: metricWeight(n.step) * v });
      } else if (n.step < start && (n.off === null || n.off > startTime) && n.on <= time) {
        out.push({ pc: mod12(n.midi), weight: 0.4 * v });
      }
    }
    this.markBass(out);
    return out;
  }

  /**
   * In free time: the notes of the group being decided (and anything struck
   * with them) at full weight, what is still held at half, and the recent
   * past fading with a time constant of 0.9 s.
   */
  private freeEvidence(groupStart: number, time: number): Evidence[] {
    const out: Evidence[] = [];
    for (const n of this.notes) {
      const age = time - n.on;
      const v = 0.75 + 0.25 * n.velocity;
      let w: number;
      if (n.on >= groupStart - 1e-6) w = 1.5;
      else if (n.off === null) w = Math.max(0.5, Math.exp(-age / 0.9));
      else w = Math.exp(-age / 0.9) * 0.6;
      if (w < 0.05) continue;
      out.push({ pc: mod12(n.midi), weight: w * v });
    }
    const together = this.notes.filter((n) => n.on >= groupStart - 1e-6 || n.off === null);
    if (together.length >= 2) {
      const low = Math.min(...together.map((n) => n.midi));
      out.push({ pc: mod12(low), weight: 0, bass: true });
    }
    return out;
  }

  private markBass(evidence: Evidence[]) {
    // Only meaningful when several notes sound together; a melody alone has no bass.
    const held = this.notes.filter((n) => n.off === null);
    if (held.length >= 2) {
      const low = Math.min(...held.map((n) => n.midi));
      evidence.push({ pc: mod12(low), weight: 0, bass: true });
    }
  }

  private prune(time: number) {
    // Keep what is held and the last few seconds; the decisions look no further back.
    this.notes = this.notes.filter((n) => n.off === null || time - n.off < 4);
    if (this.notes.length > 64) this.notes.splice(0, this.notes.length - 64);
  }

  private decayHistogram(time: number) {
    const dt = Math.max(0, time - this.histogramAt);
    this.histogramAt = time;
    // A memory of about twenty seconds, so a modulation is followed.
    const k = Math.exp(-dt / 20);
    for (let i = 0; i < 12; i++) this.histogram[i] *= k;
  }

  /**
   * With autoKey on, follow the seven notes being played: once another
   * collection holds at least 6% more of the playing than the one in force,
   * on two notes running, after at least six notes' worth of evidence, the
   * tonic moves to where the configured mode sits on it. The mode itself
   * stays the player's choice (see estimateCollection for why).
   */
  private updateKey(): boolean {
    if (!this.config.autoKey) return false;
    const total = this.histogram.reduce((s, x) => s + x, 0);
    if (total < 6) return false;
    const best = estimateCollection(this.histogram);
    const inForce = collectionOf(this.tonic, this.mode);
    if (best.root === inForce || best.coverage < coverageOf(this.histogram, inForce) + 0.06) {
      this.keyVotes = 0;
      return false;
    }
    this.keyVotes++;
    if (this.keyVotes < 2) return false;
    this.keyVotes = 0;
    this.tonic = tonicOnCollection(best.root, this.mode);
    this.rebuild();
    return true;
  }
}

// --- voicing --------------------------------------------------------------------

/**
 * Pad voicing: the chord's tones, placed to move as little as possible from
 * the previous voicing — parsimonious voice leading, the principle behind
 * every smooth chord change from the chorale to the string pad (Tymoczko, A
 * Geometry of Music, 2011, ch. 2) — inside a register under the melody, so
 * the tune stays the top voice (the written songs' own rule, checked in
 * verifyEarworm: "the lead is never under the pad").
 *
 * For points on a line, sorting both voicings and pairing them in order is
 * the matching with the least total motion, so the distance of two voicings
 * of the same size is the sum of their sorted differences.
 */
export interface VoicingOptions {
  /** Lowest pad note, MIDI. */
  floor: number;
  /** Highest pad note, MIDI; the melody's low edge pulls it down. */
  ceiling: number;
  /** Add the chord's seventh. */
  seventh: boolean;
  /** Where the voicing likes to sit when it has no history, MIDI. */
  centre: number;
}

export const DEFAULT_VOICING: VoicingOptions = { floor: 45, ceiling: 69, seventh: false, centre: 57 };

export function voiceDistance(a: readonly number[], b: readonly number[]): number {
  if (!a.length || !b.length) return 0;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  if (sa.length === sb.length) return sa.reduce((s, x, i) => s + Math.abs(x - sb[i]), 0);
  // Different sizes: every voice of each goes to the nearest of the other.
  const near = (x: number, set: number[]) => Math.min(...set.map((y) => Math.abs(x - y)));
  return (sa.reduce((s, x) => s + near(x, sb), 0) + sb.reduce((s, y) => s + near(y, sa), 0)) / 2;
}

export function voiceChord(chord: LiveChord, previous: readonly number[], options: VoicingOptions, melody: number | null = null): number[] {
  const pcs = options.seventh ? [...chord.pcs, chord.seventh] : [...chord.pcs];
  const lo = options.floor;
  const hi = Math.max(options.floor + 12, options.ceiling);
  const candidates = pcs.map((pc) => {
    const out: number[] = [];
    for (let m = lo; m <= hi; m++) if (mod12(m) === pc) out.push(m);
    return out;
  });
  let best: number[] = [];
  let bestCost = Infinity;
  const pick: number[] = [];
  const walk = (i: number) => {
    if (i === candidates.length) {
      const v = [...pick].sort((x, y) => x - y);
      let cost = 0;
      // Voices closer than a whole tone are a cluster, not a pad.
      for (let k = 1; k < v.length; k++) {
        const gap = v[k] - v[k - 1];
        if (gap < 2) return;
        if (gap === 2) cost += 1.5;
        if (gap > 9) cost += (gap - 9) * 0.6;
      }
      // The root at the bottom where it can be: a triad in root position or
      // first inversion reads as the chord; a six-four is an event.
      if (mod12(v[0]) !== chord.root) cost += mod12(v[0]) === chord.pcs[2] ? 2.5 : 0.8;
      cost += previous.length
        ? voiceDistance(v, previous)
        : Math.abs((v[0] + v[v.length - 1]) / 2 - options.centre) * 0.8;
      if (melody !== null) {
        if (v[v.length - 1] >= melody) cost += 8;
        for (const x of v) if (Math.abs(x - melody) % 12 === 1 || Math.abs(x - melody) % 12 === 11) cost += 1.2;
      }
      if (cost < bestCost) { bestCost = cost; best = v; }
      return;
    }
    for (const m of candidates[i]) { pick.push(m); walk(i + 1); pick.pop(); }
  };
  walk(0);
  return best.length ? best : pcs.map((pc) => lo + mod12(pc - lo));
}

/** Bass: the chord's root in a fixed octave band, nearest the last bass note. */
export function bassNote(chord: LiveChord, previous: number | null, floor = 28): number {
  const options = [floor + mod12(chord.root - floor), floor + mod12(chord.root - floor) + 12].filter((m) => m < floor + 13);
  if (previous === null) return options[0];
  return options.reduce((a, b) => (Math.abs(b - previous) < Math.abs(a - previous) ? b : a));
}

/**
 * Harmony voices under a melody note, the live form of songs/score.ts's
 * `harmonise`: the nearest chord tones below the note, each at least a minor
 * third under the voice above, above the pad's top voice, and never a
 * semitone (or a minor ninth) from the melody, each other or the pad.
 */
export function harmonyVoices(melody: number, chord: LiveChord, pad: readonly number[], voices: number): number[] {
  if (voices <= 0) return [];
  const tones = new Set(chord.pcs);
  const floor = Math.max(-1, ...pad);
  const out: number[] = [];
  let above = melody;
  for (let m = melody - 3; m > floor && out.length < voices && m >= melody - 24; m--) {
    if (m > above - 3) continue;
    if (!tones.has(mod12(m))) continue;
    const rubs = [melody, ...out, ...pad].some((x) => Math.abs(x - m) === 1 || Math.abs(x - m) === 13);
    if (rubs) continue;
    out.push(m);
    above = m;
  }
  return out;
}
