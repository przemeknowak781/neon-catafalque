import type { NoteEvent, SequencerStep, TapeAutomation, Track, TrackType } from "../types";
import { MIX_LEVELS } from "../constants";
import { STEPS_PER_BAR, bar, builder, engineName, midiOf } from "./score";
import { SYNTH_FULL, SYNTH_RETURN, SYNTH_UNDER_LEAD } from "./quietQueenNotes";

/**
 * THE QUIET QUEEN — Copperboots' song, transcribed from its recording.
 *
 * The second transcription, and the first made by following
 * .claude/skills/song-reverse-engineering from the top. Everything below is a
 * measurement or is marked as a guess.
 *
 * - Tempo: the beat grid locks at 136.00 BPM over 347 s; 196 bars. The fit
 *   put its first line on an off-beat (three of the kick's five hits in a
 *   bar are off the beat), so chords and bass changed two sixteenths before
 *   every bar line and the snare fell on the wrong beats. Moved back an
 *   eighth, chroma and bass both change most on the bar line (0.315 and
 *   0.893 against at most 0.085 and 0.274 elsewhere) and the snare is on
 *   two and four.
 * - Harmony: one four-bar loop from the first bar to the last, in G-sharp
 *   minor: G#m, B, F#, then E for six sixteenths and D# for ten. Thirteen
 *   times the fourth bar walks down instead, E, D#, C#, B. Whether the D# is
 *   major or minor did not read clearly, so the pad plays it as a fifth.
 * - Bass: the strongest low peaks are 104 Hz (G#2), 124 (B2), 93 (F#2), 84
 *   (E2) and 78 (D#2), with nothing an octave under them: no sub. It holds
 *   one note to the bar (see STROKES).
 * - Drums: low-band onsets on sixteenths 0, 2, 6, 8 and 10; 150-400 Hz and
 *   6-11 kHz onsets on 4 and 12, and a weaker one on 14. No hat: above
 *   13 kHz the off-beats peak 60 dB down, 7 dB over the sixteenths between.
 *   The kit is out in bars 121-140 and from 161; everything is out in
 *   173-176, which are silent (-49 dB), and the song re-enters at 179.
 * - The voice, first version: it sings alone in bars 165-172, and there a
 *   pitch tracker can follow it in the mix: two four-bar phrases, G#3 A#3 B3 up to D#4, down through B3
 *   and A#3, round G#3, and up to E4 falling to D#4. That line is on the
 *   pluck track for those eight bars, a synth standing where the voice is,
 *   without its slides. With the stems separated (see VOICE_A below) the
 *   same line and a second one were found through the whole song.
 * - The synths, second version: with the stems separated, the 'other' stem
 *   is silent (37 to 48 dB down) under every sung verse block after the
 *   first. The first version's pad under the verses was heard into the mix
 *   and is gone. What plays is written at COUNTER, DRONE and LEAD_LINE.
 */

export const QUEEN_BPM = 136;
const BARS = 196;
export const QUEEN_STEPS = BARS * STEPS_PER_BAR;

type Root = 'G#' | 'B' | 'F#' | 'E' | 'D#' | 'C#';
const BASS_PITCH: Record<Root, string> = { 'G#': 'G#2', B: 'B2', 'F#': 'F#2', E: 'E2', 'D#': 'D#2', 'C#': 'C#2' };
/**
 * The bass holds one note to the bar. The first two versions struck it on
 * sixteenths 0, 6 and 12, from onsets of its 104 Hz partial in the mix:
 * those were the kick. In the bass stem the level dips once, at the bar
 * line, and nowhere else.
 */
const STROKES: readonly (readonly [number, number])[] = [[0, 16]];
/** Fourth bars that walk down, 1-based, as the bass column of the chart shows them. */
const WALK_DOWNS = new Set([20, 40, 60, 80, 92, 112, 144, 148, 152, 156, 182, 186, 190]);

/** What the bass plays in a bar: [step, length, root]. Bars are 0-based here. */
function bassOf(b: number): readonly (readonly [number, number, Root])[] {
  const n = b + 1;
  if ((n >= 165 && n <= 178) || n === 196) return [];
  if (n === 195) return [[0, 7, 'G#']];
  // The loop starts again on bar 179, after fourteen bars without it: two bars off the old count.
  const k = (n >= 179 ? b - 178 : b) % 4;
  if (k < 3) { const root = (['G#', 'B', 'F#'] as const)[k]; return STROKES.map(([s, l]) => [s, l, root] as const); }
  if (WALK_DOWNS.has(n)) return [[0, 6, 'E'], [6, 4, 'D#'], [10, 4, 'C#'], [14, 2, 'B']];
  return [[0, 6, 'E'], [6, 10, 'D#']];
}

type Table = readonly (readonly [number, string, number, number])[];

/**
 * How the upper parts were arrived at, after seven versions. Reading the
 * stems' spectrograms by eye gave wrong notes (harmonics as fifths). A
 * transcription model's notes, used as they came, gave the right pitches
 * chopped into pieces, and for the voice a rhythm of its own. What the
 * author accepted, part by part, is this:
 *
 * - one-voice lines (the voice, the low synth line) from pYIN on the stem,
 *   the median pitch per sixteenth voted over the blocks that repeat, held
 *   for as long as the pitch holds;
 * - chords (quietQueenNotes.ts) from Basic Pitch, voted and joined;
 * - the lead from Basic Pitch's vote, written out with its octave.
 */

/**
 * The low synth line: the intro, quieter under the first verse, and where
 * the voice rests. G#2 for a bar, D#3 turning through E3 down to C#3, and a
 * cadence that falls without a break, A#2 G#2 F#2, back to A#2. The A#2
 * comes in two sixteenths before its bar. An earlier version leapt up to
 * F#3 there and left holes; the author heard a pause where the line falls.
 * The octave above is doubled, as the stem's partials are stronger there.
 */
const SYNTH_INTRO: Table = ([
  [0, 'G#2', 16], [16, 'D#3', 9], [25, 'E3', 3], [28, 'D#3', 2], [30, 'C#3', 12], [42, 'D#3', 2], [44, 'C#3', 2],
  [46, 'A#2', 6], [52, 'G#2', 4], [56, 'F#2', 4], [60, 'A#2', 4],
] as const).flatMap(([step, pitch, length]) => [
  [step, pitch, length, 0.9] as const, [step, pitch.replace(/\d/, (d) => String(Number(d) + 1)), length, 0.55] as const,
]);

/**
 * The voice's two verse lines and the ending's, from pYIN on the vocal stem.
 * Notes are held from one pitch to the next: a version that struck them
 * again where the model heard syllables was, to the author, out of rhythm.
 */
const VOICE_A: Table = ([
  [0, 'G#3', 6], [6, 'A#3', 4], [10, 'B3', 4], [14, 'C#4', 1], [15, 'D#4', 11], [26, 'B3', 3], [29, 'A#3', 5],
  [34, 'G#3', 4], [38, 'A#3', 4], [42, 'G#3', 3], [46, 'D#4', 1], [47, 'E4', 3], [50, 'D#4', 10], [62, 'F#3', 1], [63, 'G#3', 1],
] as const).map(([s, p, l]) => [s, p, l, 0.9] as const);
const VOICE_B: Table = ([
  [0, 'G#3', 5], [5, 'A#3', 5], [10, 'B3', 3], [13, 'G#3', 1], [14, 'F#3', 13], [27, 'D#4', 1], [28, 'E4', 1], [29, 'D#4', 1],
  [30, 'C#4', 5], [35, 'D#4', 2], [37, 'C#4', 3], [40, 'B3', 6], [46, 'C#4', 5], [51, 'D#4', 2], [53, 'C#4', 3], [56, 'B3', 6],
] as const).map(([s, p, l]) => [s, p, l, 0.9] as const);
/** The ending's line, two bars long. */
const VOICE_END: Table = ([[4, 'C#4', 6], [10, 'B3', 3], [13, 'A#3', 4], [17, 'G#3', 3], [20, 'F#3', 5]] as const).map(([s, p, l]) => [s, p, l, 1] as const);
/** The high voice of bars 129-136, four bars sung twice: Basic Pitch on the vocal stem, one block, joined. */
const VOICE_HIGH: Table = ([[14, 'C#5', 2], [16, 'D#5', 2], [30, 'C#5', 11], [46, 'G#4', 9]] as const).map(([s, p, l]) => [s, p, l, 0.8] as const);

/** The lead: D#5 C#5 B4, A#4 G#4 F#4, twice, with its octave. Basic Pitch's vote over its six blocks. */
const LEAD_LINE: Table = ([
  [4, 'D#5', 4], [8, 'C#5', 4], [12, 'B4', 4], [16, 'A#4', 4], [20, 'G#4', 2], [22, 'F#4', 14],
  [36, 'D#5', 4], [40, 'C#5', 4], [44, 'B4', 4], [48, 'A#4', 4], [52, 'G#4', 2], [54, 'F#4', 9],
] as const).map(([s, p, l]) => [s, p, l, 0.9] as const);

/** First bars (1-based) of the blocks each table plays in, with a level. */
export const SYNTH_BLOCKS: readonly (readonly [Table, readonly (readonly [number, number])[]])[] = [
  // The low line in octaves: the intro, quieter under the first verse, and where the voice rests.
  [SYNTH_INTRO, [[1, 1], [5, 1], [9, 0.6], [13, 0.6], [49, 1], [53, 1], [113, 1], [117, 1]]],
  [SYNTH_UNDER_LEAD, [[17, 0.73], [37, 0.73], [57, 0.73], [77, 0.73], [89, 0.73], [109, 0.73]]],
  [SYNTH_FULL, [[141, 0.51], [145, 0.51], [149, 0.51], [153, 0.51]]],
  [SYNTH_RETURN, [[179, 0.9], [183, 0.62], [187, 0.57], [191, 0.57]]],
];
const hasKit = (b: number) => { const n = b + 1; return n <= 120 || (n >= 141 && n <= 160) || (n >= 179 && n <= 194); };

/** First bars (1-based) of the four-bar blocks that sing each line. */
export const VOICE_BLOCKS = {
  A: [21, 25, 41, 61, 65, 81, 93, 97, 121, 125, 141, 145, 165, 169],
  B: [9, 13, 29, 33, 45, 69, 73, 85, 101, 105, 149, 153, 157, 161],
} as const;
export const LEAD_BLOCKS = [17, 37, 57, 77, 89, 109];

function buildNotes(): Record<'lead' | 'pluck' | 'pad' | 'bass', NoteEvent[]> {
  const lead = builder('lead'), voice = builder('pluck'), pad = builder('pad'), bass = builder('bass');
  const put = (to: ReturnType<typeof builder>, table: readonly (readonly [number, string, number, number])[], first: number, level = 1) => {
    for (const [step, pitch, length, velocity] of table) {
      if (bar(first - 1) + step + length <= QUEEN_STEPS) to.add(bar(first - 1) + step, pitch, length, Math.min(1, velocity * level));
    }
  };
  const up = (table: Table, by: number, level: number): Table => table.map(([st, p, l, v]) => [st, engineName(midiOf(p) + by), l, v * level] as const);
  for (const first of LEAD_BLOCKS) { put(lead, LEAD_LINE, first, 0.8); put(lead, up(LEAD_LINE, 12, 0.6), first, 0.8); }
  // Bars 137-140: the lead alone, an octave up, before the full section.
  put(lead, up(LEAD_LINE, 12, 1), 137, 0.85);
  // Bar 178, the way back in: four falling eighths in octaves on the last
  // two beats, alone in the 'other' stem after a silent bar.
  for (const [step, pitch] of [[8, 'B4'], [10, 'A#4'], [12, 'G#4'], [14, 'F#4']] as const) {
    lead.add(bar(177) + step, pitch, 2, 0.85);
    lead.add(bar(177) + step, midiOf(pitch) + 12, 2, 0.6);
  }
  for (let b = 0; b < BARS; b++) {
    // The bass stem grows through the song: 3 dB under its final level
    // for the first twenty bars, 1.5 under until bar 68.
    const grow = b < 20 ? 0.72 : b < 68 ? 0.85 : 1;
    for (const [step, length, root] of bassOf(b)) bass.add(bar(b) + step, BASS_PITCH[root], length, (step === 0 ? 0.95 : 0.86) * grow);
  }
  for (const [table, blocks] of SYNTH_BLOCKS) for (const [first, level] of blocks) put(pad, table, first, level);
  for (const [name, table] of [['A', VOICE_A], ['B', VOICE_B]] as const) {
    for (const first of VOICE_BLOCKS[name]) {
      // The vocal stem's level: 5 dB from the first verse to the last section.
      const sung = first < 21 ? 0.55 : first < 61 ? 0.7 : first < 121 ? 0.8 : first >= 165 ? 0.62 : 0.95;
      put(voice, table, first, sung);
    }
  }
  for (const first of [129, 133]) put(voice, VOICE_HIGH, first);
  for (const first of [183, 185, 187, 189]) put(voice, VOICE_END, first);
  return { lead: lead.notes, pluck: voice.notes, pad: pad.notes, bass: bass.notes };
}

function buildDrums(): Record<'kick' | 'snare' | 'hihat' | 'fx', SequencerStep[]> {
  const blank = (): SequencerStep[] => Array.from({ length: QUEEN_STEPS }, () => ({ active: false, velocity: 0 }));
  const kick = blank(), snare = blank(), hihat = blank(), fx = blank();
  const hit = (lane: SequencerStep[], step: number, velocity: number) => { lane[step] = { active: true, velocity }; };
  for (let b = 0; b < BARS; b++) {
    if (!hasKit(b)) continue;
    for (const s of [0, 2, 6, 8, 10]) hit(kick, bar(b) + s, s === 0 ? 1 : 0.92);
    for (const s of [4, 12]) hit(snare, bar(b) + s, 0.92);
    // The weaker stroke before the bar line.
    hit(snare, bar(b) + 14, 0.75);
  }
  // Bar 161: the downbeat, and then the kit is gone.
  hit(kick, bar(160), 1);
  return { kick, snare, hihat, fx };
}

const TRACK_META: Record<TrackType, { name: string; color: string }> = {
  lead: { name: 'QUEEN LEAD', color: 'bg-neon-purple' },
  pluck: { name: 'VOICE LINE', color: 'bg-teal-500' },
  pad: { name: 'QUEEN PAD', color: 'bg-blue-800' },
  bass: { name: 'QUEEN BASS', color: 'bg-indigo-600' },
  fx: { name: 'FX', color: 'bg-neon-pink' },
  hihat: { name: 'HH', color: 'bg-yellow-400' },
  snare: { name: 'SD', color: 'bg-cyan-400' },
  kick: { name: 'BD', color: 'bg-red-500' },
};

/** Track levels, set against the recording: see the README for both sides. */
const QUEEN_LEVELS: Record<TrackType, number> = {
  lead: 0.13, pluck: 0.36, pad: 0.137, bass: 0.3,
  fx: MIX_LEVELS.fx, hihat: MIX_LEVELS.hihat, snare: 0.33, kick: 0.095,
};

/**
 * Filter moves, made the way Face My Face's were: by section, as a mix
 * decision its author asked for, not read off the recording (whose stems
 * show only the first of these, the low synth darker under the first verse).
 *
 * - The low synth opens through the first four bars, sits back under the
 *   first verse and is fully open where it stands alone.
 * - The lead is open in its blocks; the chords under it sit a little back.
 * - The chords open bar by bar across each eight bars of the full section
 *   and across the last verses, so those sections grow instead of arriving
 *   all at once, and close again over the last four bars.
 */
const INTRO_CUTOFF = [0.35, 0.5, 0.7, 0.9];
const from = (barNumber: number) => bar(barNumber - 1);
const opening = (first: number): TapeAutomation[] =>
  Array.from({ length: 8 }, (_, i) => ({ step: from(first + i), cutoff: { pad: Math.round((0.65 + (0.6 * i) / 7) * 100) / 100 } }));
export const QUEEN_TAPE: readonly TapeAutomation[] = [
  ...INTRO_CUTOFF.map((scale, i) => ({ step: from(1 + i), cutoff: { pad: scale } })),
  { step: from(5), cutoff: { pad: 1 } },
  { step: from(9), cutoff: { pad: 0.7 } },
  ...[17, 37, 57, 77, 89, 109, 179].map((b) => ({ step: from(b), cutoff: { pad: 0.85, lead: 1.1 } })),
  ...[49, 113].map((b) => ({ step: from(b), cutoff: { pad: 1.1 } })),
  { step: from(137), cutoff: { lead: 1.1 } },
  ...opening(141), ...opening(149), ...opening(183),
  ...[0, 1, 2, 3].map((i) => ({ step: from(191 + i), cutoff: { pad: Math.round((1.25 - i * 0.1) * 100) / 100 } })),
].sort((x, y) => x.step - y.step);

/**
 * The voice's line is written and kept, and muted: its author asked for it
 * to be silent while the synths are voiced. Unmute the track to hear it.
 */
const MUTED = new Set<TrackType>(['pluck']);

export function buildQueenTracks(): Track[] {
  const notes = buildNotes();
  const steps = buildDrums();
  const order: TrackType[] = ['lead', 'pluck', 'pad', 'bass', 'fx', 'hihat', 'snare', 'kick'];
  return order.map((id) => ({
    id, ...TRACK_META[id], volume: QUEEN_LEVELS[id], isCollapsed: id === 'pad', isMuted: MUTED.has(id), isSoloed: false,
    ...(id in notes ? { notes: notes[id as keyof typeof notes] } : { steps: steps[id as keyof typeof steps] }),
  }));
}

/** The bass's root on every sixteenth it plays, for the checks. */
export const queenBass = (b: number) => bassOf(b);
