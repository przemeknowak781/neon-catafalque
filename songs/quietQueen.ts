import type { NoteEvent, SequencerStep, TapeAutomation, Track, TrackType } from "../types";
import { MIX_LEVELS } from "../constants";
import { STEPS_PER_BAR, bar, builder, midiOf } from "./score";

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

/**
 * The synth under the intro and the bars without a voice, from the 'other'
 * stem: one low line struck in eighths, G#2 for a bar, D#3 with a turn
 * through E3 down to C#3, C#3 for a bar, then A#2 G#2 F#3 A#2.
 *
 * The third version wrote it an octave up, held, with a fifth over every
 * note and an F natural over A#. Those were its harmonics: over G#2 the stem
 * has G#3, D#4, G#4, C5 (14 cents flat, a fifth harmonic), D#5; over A#2 it
 * has F4, A#4, D5, F5. And the stem's level dips before every eighth: it is
 * struck, not held. The author heard both: a wrong key and wrong plucks.
 * [step within the four bars, length, pitches].
 */
const eighths = (from: number, to: number, pitch: string) =>
  Array.from({ length: (to - from) / 2 }, (_, i) => [from + 2 * i, 2, [pitch]] as const);
const COUNTER: readonly (readonly [number, number, readonly string[]])[] = [
  ...eighths(0, 16, 'G#2'),
  ...eighths(16, 26, 'D#3'), ...eighths(26, 28, 'E3'), ...eighths(28, 30, 'D#3'), ...eighths(30, 42, 'C#3'),
  ...eighths(42, 44, 'D#3'), ...eighths(44, 48, 'C#3'),
  ...eighths(48, 52, 'A#2'), ...eighths(52, 56, 'G#2'), ...eighths(56, 60, 'F#3'), ...eighths(60, 64, 'A#2'),
];
/** First bars (1-based) of the blocks that play it, and how loud: quieter under the first verse. */
export const COUNTER_BLOCKS: readonly (readonly [number, number])[] = [
  [1, 1], [5, 1], [9, 0.6], [13, 0.6], [17, 0.8], [37, 0.8], [49, 1], [53, 1], [57, 0.8], [77, 0.8], [89, 0.8], [109, 0.8], [113, 1], [117, 1],
];
/**
 * The chords of the full section and the ending, from the same stem's
 * partials: G#m, B with its fifth on top, F#, E, and then B over the bass's
 * D# (so the chord on D# is B major in first inversion, which the mix alone
 * never showed). The loudest tone of each is listed first.
 */
const DRONE: readonly (readonly [number, number, readonly string[]])[] = [
  [0, 16, ['G#3', 'G#4', 'B4']], [16, 16, ['F#4', 'B3', 'D#4']], [32, 16, ['F#3', 'F#4', 'C#4']],
  [48, 6, ['E4', 'E3', 'B3', 'G#4']], [54, 10, ['F#4', 'B3', 'D#4']],
];
export const DRONE_BLOCKS: readonly (readonly [number, number])[] = [
  [141, 0.95], [145, 0.95], [149, 0.95], [153, 0.95], [179, 1], [183, 0.95], [187, 0.95], [191, 0.95],
];
/** The chord the return lands on in bar 179, over the drone. */
const RETURN_CHORD = ['D#4', 'B4', 'D#5'] as const;

const hasKit = (b: number) => { const n = b + 1; return n <= 120 || (n >= 141 && n <= 160) || (n >= 179 && n <= 194); };

/**
 * The voice's lines, from the vocal stem (Demucs, htdemucs) tracked with
 * pYIN and read as the median pitch per sixteenth: [step within the four
 * bars, pitch, length]. They are played on a synth, without the slides
 * between notes and without the words; a synth is not the singer.
 *
 * A is the line sung alone in bars 165-172. B is the other verse line. Each
 * four-bar block of the vocal stem was matched against both: the blocks
 * listed agree with their line on 69% to 97% of its sixteenths.
 */
const VOICE_A: readonly (readonly [number, string, number])[] = [
  [0, 'G#3', 6], [6, 'A#3', 4], [10, 'B3', 4], [14, 'C#4', 1], [15, 'D#4', 11], [26, 'B3', 3], [29, 'A#3', 5],
  [34, 'G#3', 4], [38, 'A#3', 4], [42, 'G#3', 3], [46, 'D#4', 1], [47, 'E4', 3], [50, 'D#4', 10], [62, 'F#3', 1], [63, 'G#3', 1],
];
const VOICE_B: readonly (readonly [number, string, number])[] = [
  [0, 'G#3', 5], [5, 'A#3', 5], [10, 'B3', 3], [13, 'G#3', 1], [14, 'F#3', 13], [27, 'D#4', 1], [28, 'E4', 1], [29, 'D#4', 1],
  [30, 'C#4', 5], [35, 'D#4', 2], [37, 'C#4', 3], [40, 'B3', 6], [46, 'C#4', 5], [51, 'D#4', 2], [53, 'C#4', 3], [56, 'B3', 6],
];
/** The ending's line, two bars long: less regular in the stem than A and B, and written from four statements of it. */
const VOICE_C: readonly (readonly [number, string, number])[] = [
  [4, 'C#4', 6], [10, 'B3', 3], [13, 'A#3', 4], [17, 'G#3', 3], [20, 'F#3', 5],
];
/** First bars (1-based) of the four-bar blocks that sing each line. */
export const VOICE_BLOCKS = {
  A: [21, 25, 41, 61, 65, 81, 93, 97, 121, 125, 141, 145, 165, 169],
  B: [9, 13, 29, 33, 45, 69, 73, 85, 101, 105, 149, 153, 157, 161],
  C: [183, 185, 187, 189],
} as const;
export const QUEEN_VOICE = { A: VOICE_A, B: VOICE_B, C: VOICE_C };

/**
 * The lead synth: a falling line, D#5 C#5 B4 down to A#4 and F#4, two bars
 * and then the same two with a G# passed through, doubled an octave up.
 * It is wide, so it was read from the side channel, as the difference
 * between the four-bar blocks that have it and the blocks that do not.
 * The first transcription missed it altogether and took its width for a
 * louder pad; the song's author said the lead was wrong, and it was absent.
 * [step within the four bars, pitch, length].
 */
const LEAD_LINE: readonly (readonly [number, string, number])[] = [
  [4, 'D#5', 4], [8, 'C#5', 6], [14, 'B4', 2], [16, 'A#4', 6], [22, 'F#4', 10],
  [37, 'D#5', 3], [40, 'C#5', 6], [46, 'B4', 2], [48, 'A#4', 4], [52, 'G#4', 3], [55, 'F#4', 9],
];
/**
 * First bars (1-based) of the blocks that carry it. In these six the line
 * stands 4.2 to 4.8 times over what is around it. In bars 137-140 the
 * 'other' stem has it alone, an octave higher.
 */
export const LEAD_BLOCKS = [17, 37, 57, 77, 89, 109];

function buildNotes(): Record<'lead' | 'pluck' | 'pad' | 'bass', NoteEvent[]> {
  const lead = builder('lead'), voice = builder('pluck'), pad = builder('pad'), bass = builder('bass');
  for (const first of LEAD_BLOCKS) {
    for (const [step, pitch, length] of LEAD_LINE) {
      lead.add(bar(first - 1) + step, pitch, length, 0.7);
      lead.add(bar(first - 1) + step, midiOf(pitch) + 12, length, 0.45);
    }
  }
  for (let b = 0; b < BARS; b++) {
    const at = bar(b);
    const line = bassOf(b);
    // The bass stem grows through the song: 3 dB under its final level
    // for the first twenty bars, 1.5 under until bar 68.
    const grow = b < 20 ? 0.72 : b < 68 ? 0.85 : 1;
    for (const [step, length, root] of line) bass.add(at + step, BASS_PITCH[root], length, (step === 0 ? 0.95 : 0.86) * grow);
  }
  for (const [blocks, line] of [[COUNTER_BLOCKS, COUNTER], [DRONE_BLOCKS, DRONE]] as const) {
    for (const [first, level] of blocks) {
      for (const [step, length, pitches] of line) {
        pitches.forEach((pitch, i) => pad.add(bar(first - 1) + step, pitch, length, (i === 0 ? 0.85 : 0.6) * level));
      }
    }
  }
  for (const pitch of RETURN_CHORD) pad.add(bar(178), pitch, 16, 0.6);
  // Bars 137-140: the lead alone, an octave up, before the full section.
  for (const [step, pitch, length] of LEAD_LINE) lead.add(bar(136) + step, midiOf(pitch) + 12, length, 0.8);
  // Bar 178, the way back in: four falling eighths in octaves on the last
  // two beats, alone in the 'other' stem after a silent bar.
  for (const [step, pitch] of [[8, 'B4'], [10, 'A#4'], [12, 'G#4'], [14, 'F#4']] as const) {
    lead.add(bar(177) + step, pitch, 2, 0.85);
    lead.add(bar(177) + step, midiOf(pitch) + 12, 2, 0.6);
  }
  for (const [name, line] of [['A', VOICE_A], ['B', VOICE_B], ['C', VOICE_C]] as const) {
    for (const first of VOICE_BLOCKS[name]) {
      // The vocal stem's level: 5 dB from the first verse to the last section.
      const sung = name === 'C' ? 1 : first < 21 ? 0.5 : first < 61 ? 0.62 : first < 121 ? 0.7 : first >= 165 ? 0.55 : 0.85;
      for (const [step, pitch, length] of line) voice.add(bar(first - 1) + step, pitch, length, sung);
    }
  }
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
  lead: 0.17, pluck: 0.4, pad: 0.125, bass: 0.58,
  fx: MIX_LEVELS.fx, hihat: MIX_LEVELS.hihat, snare: 0.33, kick: 0.095,
};

export const QUEEN_TAPE: readonly TapeAutomation[] = [];

export function buildQueenTracks(): Track[] {
  const notes = buildNotes();
  const steps = buildDrums();
  const order: TrackType[] = ['lead', 'pluck', 'pad', 'bass', 'fx', 'hihat', 'snare', 'kick'];
  return order.map((id) => ({
    id, ...TRACK_META[id], volume: QUEEN_LEVELS[id], isCollapsed: id === 'pad', isMuted: false, isSoloed: false,
    ...(id in notes ? { notes: notes[id as keyof typeof notes] } : { steps: steps[id as keyof typeof steps] }),
  }));
}

/** The bass's root on every sixteenth it plays, for the checks. */
export const queenBass = (b: number) => bassOf(b);
