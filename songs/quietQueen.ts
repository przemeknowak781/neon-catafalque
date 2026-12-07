import type { NoteEvent, SequencerStep, TapeAutomation, Track, TrackType } from "../types";
import { MIX_LEVELS } from "../constants";
import { STEPS_PER_BAR, bar, builder, midiOf } from "./score";
import {
  LEAD_ALONE, LEAD_LINE, SYNTH_FULL, SYNTH_INTRO, SYNTH_RETURN, SYNTH_UNDER_LEAD,
  VOICE_A, VOICE_B, VOICE_END_1, VOICE_END_2, VOICE_END_3, VOICE_HIGH,
} from "./quietQueenNotes";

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
 * The upper parts are in quietQueenNotes.ts, as Basic Pitch (Bittner et al.,
 * ICASSP 2022) transcribed them from the separated stems and a vote over the
 * repeating blocks kept them. Four versions were written by reading
 * spectrograms of the stems by eye: each time the author heard wrong notes
 * that the level and balance figures did not show (harmonics written as
 * fifths, a held line that is struck, sung syllables written as one long
 * note). Here nothing is read by eye: the tables are generated, and the
 * render is transcribed by the same model and compared with the stems note
 * by note (scripts/recording/notecmp.py).
 */

/** First bars (1-based) of the blocks each table plays in, with a level. */
export const SYNTH_BLOCKS: readonly (readonly [readonly (readonly [number, string, number, number])[], readonly (readonly [number, number])[]])[] = [
  // The low line in octaves: the intro, quieter under the first verse, and where the voice rests.
  [SYNTH_INTRO, [[1, 1], [5, 1], [9, 0.6], [13, 0.6], [49, 1], [53, 1], [113, 1], [117, 1]]],
  [SYNTH_UNDER_LEAD, [[17, 1], [37, 1], [57, 1], [77, 1], [89, 1], [109, 1]]],
  [SYNTH_FULL, [[141, 1], [145, 1], [149, 1], [153, 1]]],
  [SYNTH_RETURN, [[179, 1], [183, 1], [187, 1], [191, 1]]],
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
  for (const first of LEAD_BLOCKS) put(lead, LEAD_LINE, first, 0.8);
  // Bars 137-140: the lead alone, an octave up, before the full section.
  put(lead, LEAD_ALONE, 137, 0.85);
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
  // The high voice of bars 129-136 and the ending's three blocks, each as transcribed once.
  put(voice, VOICE_HIGH, 129, 0.8);
  put(voice, VOICE_END_1, 183); put(voice, VOICE_END_2, 187); put(voice, VOICE_END_3, 191);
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
  lead: 0.2, pluck: 0.36, pad: 0.11, bass: 0.58,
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
