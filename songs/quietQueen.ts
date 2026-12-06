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
 *   (E2) and 78 (D#2), with nothing an octave under them: no sub. Onsets of
 *   the 104 Hz partial fall on sixteenths 0, 6 and 12 of the bar.
 * - Drums: low-band onsets on sixteenths 0, 2, 6, 8 and 10; 150-400 Hz and
 *   6-11 kHz onsets on 4 and 12, and a weaker one on 14. No hat: above
 *   13 kHz the off-beats peak 60 dB down, 7 dB over the sixteenths between.
 *   The kit is out in bars 121-140 and from 161; everything is out in
 *   173-176, which are silent (-49 dB), and the song re-enters at 179.
 * - The voice sings alone in bars 165-172, and there a pitch tracker can
 *   follow it: two four-bar phrases, G#3 A#3 B3 up to D#4, down through B3
 *   and A#3, round G#3, and up to E4 falling to D#4. That line is on the
 *   pluck track for those eight bars, a synth standing where the voice is,
 *   without its slides. Everywhere else the voice shares the mix and is not
 *   transcribed.
 * - The pad: straight lines in the spectrogram at the chord's tones (G#4 and
 *   D#4 over G#m, F#4 D#4 B3 over B, and so on), wide in the side channel
 *   and loudest in bars 141-156. Which bars it plays in was judged from the
 *   level of the 300-2000 Hz band and the side channel per four bars, with
 *   a voice in the same band; its entries are the least certain thing here.
 */

export const QUEEN_BPM = 136;
const BARS = 196;
export const QUEEN_STEPS = BARS * STEPS_PER_BAR;

type Root = 'G#' | 'B' | 'F#' | 'E' | 'D#' | 'C#';
const BASS_PITCH: Record<Root, string> = { 'G#': 'G#2', B: 'B2', 'F#': 'F#2', E: 'E2', 'D#': 'D#2', 'C#': 'C#2' };
const PAD_VOICING: Record<Root, readonly string[]> = {
  'G#': ['G#3', 'D#4', 'G#4', 'B4'],
  B: ['B3', 'D#4', 'F#4', 'B4'],
  'F#': ['C#4', 'F#4', 'A#4', 'C#5'],
  E: ['E4', 'G#4', 'B4', 'E5'],
  'D#': ['D#4', 'A#4', 'D#5'],
  'C#': ['C#4', 'G#4', 'C#5'],
};
/** The bass and kick's shared rhythm: three strokes to the bar. */
const STROKES: readonly (readonly [number, number])[] = [[0, 6], [6, 6], [12, 4]];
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
  return [[0, 6, 'E'], [6, 6, 'D#'], [12, 4, 'D#']];
}

/** How loud the pad is in a bar, 0 for out. See the header: the least certain part. */
function padOf(b: number): number {
  const n = b + 1;
  const block = n >= 179 ? 0 : Math.floor(b / 4) * 4 + 1;
  if (n <= 8 || (n >= 49 && n <= 56) || (n >= 129 && n <= 136) || (n >= 165 && n <= 178) || n >= 195) return 0;
  if ((n >= 141 && n <= 156) || (n >= 179 && n <= 194)) return 1;
  if ([137, 157].includes(block)) return 0.85;
  if (n >= 113 && n <= 120) return 0.4;
  return 0.55;
}

const hasKit = (b: number) => { const n = b + 1; return n <= 120 || (n >= 141 && n <= 160) || (n >= 179 && n <= 194); };

/** The voice's line where it sings alone, bars 165-172: [step, pitch, length] per bar. */
const VOICE: readonly (readonly (readonly [number, string, number])[])[] = [
  [[0, 'G#3', 6], [6, 'A#3', 4], [10, 'B3', 5]],
  [[0, 'D#4', 9], [10, 'B3', 3], [14, 'A#3', 4]],
  [[2, 'G#3', 3], [6, 'A#3', 4], [10, 'G#3', 4]],
  [[0, 'E4', 2], [2, 'D#4', 7], [10, 'D#4', 2], [12, 'B3', 2], [14, 'G#3', 8]],
  [[6, 'A#3', 3], [9, 'B3', 5]],
  [[0, 'D#4', 10], [11, 'B3', 2], [14, 'A#3', 3]],
  [[2, 'G#3', 3], [5, 'A#3', 3], [8, 'G#3', 5]],
  [[0, 'E4', 2], [2, 'D#4', 14]],
];
export const QUEEN_VOICE = VOICE;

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
 * stands 4.2 to 4.8 times over what is around it. From bar 137 on something
 * of it shows (1.5 to 2.9) but not clearly enough to write.
 */
export const LEAD_BLOCKS = [17, 37, 57, 77, 89, 109];

function buildNotes(): Record<'lead' | 'pluck' | 'pad' | 'bass', NoteEvent[]> {
  const lead = builder('lead'), voice = builder('pluck'), pad = builder('pad'), bass = builder('bass');
  for (const first of LEAD_BLOCKS) {
    for (const [step, pitch, length] of LEAD_LINE) {
      lead.add(bar(first - 1) + step, pitch, length, 0.85);
      lead.add(bar(first - 1) + step, midiOf(pitch) + 12, length, 0.6);
    }
  }
  for (let b = 0; b < BARS; b++) {
    const at = bar(b);
    const line = bassOf(b);
    for (const [step, length, root] of line) bass.add(at + step, BASS_PITCH[root], length, step === 0 ? 0.95 : 0.86);
    const level = padOf(b);
    if (level > 0 && line.length) {
      // One chord per bass root, held for as long as the bass stays on it.
      let i = 0;
      while (i < line.length) {
        let j = i;
        while (j + 1 < line.length && line[j + 1][2] === line[i][2]) j++;
        const start = line[i][0]; const end = line[j][0] + line[j][1];
        for (const pitch of PAD_VOICING[line[i][2]]) pad.add(at + start, pitch, end - start, 0.8 * level);
        i = j + 1;
      }
    }
  }
  // Bar 178, the way back in: three falling notes on the last two beats,
  // read off the spectrogram. Whether a voice or a synth plays them there
  // did not show; they are on the lead.
  for (const [step, pitch, length] of [[8, 'A#4', 4], [12, 'G#4', 2], [14, 'F#4', 2]] as const) lead.add(bar(177) + step, pitch, length, 0.85);
  VOICE.forEach((cells, i) => {
    for (const [step, pitch, length] of cells) voice.add(bar(164 + i) + step, pitch, length, 0.85);
  });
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
    hit(snare, bar(b) + 14, 0.45);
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
  lead: 0.25, pluck: 0.3, pad: 0.19, bass: 0.46,
  fx: MIX_LEVELS.fx, hihat: MIX_LEVELS.hihat, snare: 0.5, kick: 0.28,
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
