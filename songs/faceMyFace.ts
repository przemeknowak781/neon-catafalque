import type { NoteEvent, SequencerStep, TapeAutomation, Track, TrackType } from "../types";
import { MIX_LEVELS } from "../constants";
import { STEPS_PER_BAR, bar, builder, midiOf } from "./score";

/**
 * FACE MY FACE — Copperboots' song, transcribed from its recording.
 *
 * The song was not written in this instrument: it is restated here from a
 * stereo master, on the engine's four voices and its drum machine, and
 * every figure below is a measurement or is marked as a guess.
 *
 * How it was measured, with numpy and librosa (the grid fit and the
 * comparison of a render against the recording are kept in
 * scripts/recording/; the rest was read off spectra and spectrograms):
 *
 * - Tempo: a beat grid fitted to the low-band onsets over the whole track
 *   locks at 118.00 BPM with no drift over 184 s, so the bar lines are exact.
 *   Ninety bars and a tail.
 * - Bar phase: chroma changes most (0.129 against 0.02-0.09) and the bass
 *   changes note most often (64% of bars) going into grid step 0.
 * - Harmony: the strongest low pitch per sixteenth, and beat-synchronous
 *   chroma, bar by bar. A minor throughout. Verse: Am Am F F E E Am Am, the
 *   E major (its G-sharp is in the riff). Chorus: Dm E Am F, Dm E F-G.
 * - Bass: spectral peaks per bar at 55 and 110 Hz (A), 44 and 87 (F), 41
 *   and 83 (E), 36.5 and 73 (D): a note in the second octave with a
 *   sub-octave at about the same level, and little above them (the third
 *   and fifth harmonics of the sub are 10 and 28 dB down): a dark, round
 *   bass. Its level per sixteenth drops to a quarter on the sixth sixteenth
 *   of every verse bar, and to a half on the fourteenth of every second
 *   one: held notes re-struck there. In the chorus it holds.
 * - Drums: low-band onsets on all four beats, 150-400 Hz onsets on two and
 *   four, and a faint tick on the off-beat eighths. None of it in the intro:
 *   the first transcription put an eighth-note hat and a snare roll there,
 *   reading the riff's own attacks in the 6-9 kHz band as a hat. They peak
 *   56 to 75 dB down; the hat written over them measured 35 to 50 dB
 *   louder. The author said there is no hat there, and there is not. Bar 4
 *   has two short bursts of noise between 1 and 10 kHz, at its second and
 *   tenth sixteenths, and no drum; they are not restated. The kick,
 *   heard alone in bar 12, falls from 130 Hz to 46 within 20 ms and loses
 *   20 dB in about 60: short and tight. The snare's body is at 156 Hz.
 * - The riff: eighth notes, a melody note on each beat and a return to E on
 *   each off-beat: A E C E B E G-sharp E. The first transcription had the E
 *   as a held drone, because at a sixteenth's resolution a note re-struck
 *   every beat with a long tail reads as one; its author said otherwise,
 *   and onsets measured at 3 ms in the intro agree, the E's falling on
 *   sixteenths 2, 6, 10 and 14 of the bar in three octaves. Two layers an
 *   octave apart: the upper (A5...) wide, nearly as strong in the side
 *   channel as in the middle, its melody notes holding the whole beat; the
 *   lower (A4...) in the centre. In the upper layer the E measures about
 *   6 dB under the melody notes, in the lower level with them. From the
 *   second verse on, the E bars read G-sharp, B, B, G-sharp on the beats.
 * - The chorus pad: side-channel chroma per bar, and the voicings from the
 *   spectrogram (D4 A4 D5 F5 and so on).
 *
 * What is not here:
 *
 * - The voice. There is a low sung vocal in the middle of the mix; its
 *   fundamentals share the bass's harmonics, and without separating the
 *   stems no pitch track of it could be trusted.
 * - The fills. The break bars show 1.5-6 kHz activity in their second half
 *   that could be a snare fill, a voice or both; a short snare figure stands
 *   in for it and is a guess.
 * - The exact instruments. The patches are built from what the recording
 *   shows of each sound (harmonic levels, envelopes, width); they are not
 *   the session's own presets.
 */

export const FACE_BPM = 118;
const BARS = 90;
export const FACE_STEPS = BARS * STEPS_PER_BAR;

// --- form -------------------------------------------------------------------

type SectionType = 'intro' | 'groove' | 'verse' | 'chorus' | 'riff' | 'outro';
/** The form, in bars, as the level curve and the harmony divide it. */
export const FACE_FORM: readonly { type: SectionType; label: string; bars: number }[] = [
  { type: 'intro', label: 'INTRO', bars: 4 },
  { type: 'groove', label: 'GROOVE', bars: 8 },
  { type: 'verse', label: 'VERSE 1', bars: 8 },
  { type: 'chorus', label: 'CHORUS 1', bars: 8 },
  { type: 'riff', label: 'RIFF', bars: 4 },
  { type: 'verse', label: 'VERSE 2', bars: 8 },
  { type: 'verse', label: 'VERSE 2B', bars: 8 },
  { type: 'chorus', label: 'CHORUS 2', bars: 8 },
  { type: 'chorus', label: 'CHORUS 3', bars: 8 },
  { type: 'riff', label: 'RIFF', bars: 3 },
  { type: 'verse', label: 'VERSE 3', bars: 8 },
  { type: 'verse', label: 'VERSE 3B', bars: 8 },
  { type: 'outro', label: 'OUTRO', bars: 7 },
];

// --- the score, bar by bar ----------------------------------------------------

type Root = 'A' | 'F' | 'E' | 'D' | 'G';
type RiffShape = 'tonic' | 'dominant' | null;
/** How the bass plays a bar: [step, length] pairs on the bar's root. */
type BassFigure = readonly (readonly [number, number])[];

interface BarScore {
  /** One root, or two for the bar that splits F and G. */
  roots: readonly Root[];
  bass: BassFigure;
  riff: RiffShape;
  /** The chorus pad's chord, by root; null where there is none. */
  pad: readonly Root[] | null;
  kick: readonly number[];
  snare: readonly number[];
  hats: boolean;
  /** A snare figure in the bar's last beat. A guess: see the header. */
  fill: boolean;
  /** Relative level of the synths in this bar, for the intro's fade-in. */
  level: number;
}

const FOUR = [0, 4, 8, 12] as const;
const BACKBEAT = [4, 12] as const;
/** The verse bass: held, re-struck on the seventh sixteenth, and in every second bar on the fifteenth too. */
const VERSE_A: BassFigure = [[0, 5], [6, 10]];
const VERSE_B: BassFigure = [[0, 5], [6, 7], [14, 2]];
const HOLD: BassFigure = [[0, 16]];

const VERSE_ROOTS: readonly Root[] = ['A', 'A', 'F', 'F', 'E', 'E', 'A', 'A'];
const CHORUS_ROOTS: readonly (readonly Root[])[] = [['D'], ['E'], ['A'], ['F'], ['D'], ['E'], ['F', 'G'], ['A']];

function groove(root: Root, second: boolean, riff: RiffShape): BarScore {
  return {
    roots: [root], bass: second ? VERSE_B : VERSE_A, riff, pad: null,
    kick: FOUR, snare: BACKBEAT, hats: true, fill: false, level: 1,
  };
}

/** A break: the downbeat, then the bar left to the voice. `beats` is how long the bass and kick carry on. */
function breakBar(root: Root, bassSteps: number, kick: readonly number[], keep: { riff?: boolean; fill?: boolean; snare?: boolean }): BarScore {
  return {
    roots: [root], bass: bassSteps > 0 ? [[0, bassSteps]] : [], riff: keep.riff ? 'tonic' : null,
    pad: null, kick, snare: keep.snare ? BACKBEAT : [], hats: keep.snare ?? false,
    fill: keep.fill ?? false, level: 1,
  };
}

function buildScore(): BarScore[] {
  const score: BarScore[] = [];
  let verses = 0;
  let choruses = 0;
  let riffs = 0;
  for (const section of FACE_FORM) {
    for (let i = 0; i < section.bars; i++) {
      if (section.type === 'intro') {
        // The riff alone, coming up: the recording's bars measure -38, -31,
        // -29 and -22 dB against -17 for the groove that follows. Much of
        // that rise is a filter opening, which this engine cannot move
        // during a song; here it is level alone.
        score.push({
          roots: ['A'], bass: [], riff: 'tonic', pad: null, kick: [], snare: [],
          hats: false, fill: false, level: [0.28, 0.64, 0.75, 1][i],
        });
      } else if (section.type === 'groove' || section.type === 'verse') {
        const root = VERSE_ROOTS[i];
        // The first time through, the riff ignores the chords. From the
        // second, it takes the dominant's own notes over E.
        const riff: RiffShape = section.type === 'verse' && root === 'E' ? 'dominant' : 'tonic';
        if (i < 7) { score.push(groove(root, i % 2 === 1, riff)); continue; }
        // The eighth bar of every verse but the last is a break, each a
        // little different, as measured.
        const which = section.type === 'groove' ? 0 : ++verses;
        if (which === 0) score.push(breakBar('A', 4, FOUR, { riff: true, snare: true }));
        else if (which === 1) score.push(breakBar('A', 4, [0, 4], { riff: true, fill: true }));
        else if (which === 2) score.push(breakBar('A', 3, [0], { fill: true }));
        else if (which === 3) score.push(breakBar('A', 3, [0], { riff: true, fill: true }));
        else if (which === 4) score.push(breakBar('A', 1, [0], { fill: true }));
        else score.push(groove('A', true, 'tonic'));
      } else if (section.type === 'chorus') {
        const roots = CHORUS_ROOTS[i];
        if (i < 7) {
          score.push({
            roots, bass: roots.length === 2 ? [[0, 8], [8, 8]] : HOLD, riff: null, pad: roots,
            kick: FOUR, snare: BACKBEAT, hats: true, fill: false, level: 1,
          });
          continue;
        }
        // The chorus's eighth bar: the riff alone the first time, the tonic
        // under the pad the second, and the riff back over the groove the third.
        choruses++;
        if (choruses === 1) score.push(breakBar('A', 0, [0], { riff: true }));
        else if (choruses === 2) score.push({ roots: ['A'], bass: HOLD, riff: null, pad: ['A'], kick: FOUR, snare: BACKBEAT, hats: true, fill: false, level: 1 });
        else score.push({ ...groove('A', false, 'tonic'), bass: HOLD });
      } else if (section.type === 'riff') {
        // Am, Am, F and a break: the first interlude is four bars, the
        // second three, because the chorus before it already played the
        // first of them.
        const roots: Root[] = section.bars === 4 ? ['A', 'A', 'F'] : ['A', 'F'];
        if (i < roots.length) score.push(groove(roots[i], i % 2 === 1, 'tonic'));
        else score.push(breakBar(++riffs === 1 ? 'E' : 'G', 1, [0], {}));
      } else {
        // The outro is the chorus with the kit out and the bass thinned to
        // single notes, which is how its low end measures.
        const roots = CHORUS_ROOTS[i];
        const sparse: BassFigure[] = [
          [[0, 9]], [[0, 2]], [[5, 1], [14, 1]], [[0, 4], [13, 1]], [[0, 15]], [[0, 2], [6, 7], [15, 1]], [[0, 8], [13, 2]],
        ];
        score.push({ roots, bass: sparse[i], riff: null, pad: roots, kick: [], snare: [], hats: false, fill: false, level: 0.8 - i * 0.05 });
      }
    }
  }
  return score;
}

// --- pitches ------------------------------------------------------------------

/** Bass notes in the second octave; the patch puts the sub-octave under them. */
const BASS_PITCH: Record<Root, string> = { A: 'A2', F: 'F2', E: 'E2', D: 'D2', G: 'G2' };
/** The pad's chords as the side channel shows them, root at the bottom. */
const PAD_VOICING: Record<Root, readonly string[]> = {
  D: ['D4', 'A4', 'D5', 'F5'],
  E: ['E4', 'B4', 'E5', 'G#5'],
  A: ['E4', 'A4', 'C5', 'E5'],
  F: ['F4', 'C5', 'F5', 'A5'],
  G: ['G4', 'B4', 'D5', 'G5'],
};
/**
 * The riff's melody, one note to a beat; between every two of them the line
 * returns to the E below, on the off-beat eighth.
 */
const RIFF: Record<'tonic' | 'dominant', readonly string[]> = {
  tonic: ['A5', 'C6', 'B5', 'G#5'],
  dominant: ['G#5', 'B5', 'B5', 'G#5'],
};
const PEDAL = 'E5';
/** The hat's level: set so the render's off-beats measure as the recording's do above 13 kHz. */
const HAT_LEVEL = 0.015;
/**
 * The upper layer's E against its melody notes. In the recording it sits a
 * few dB under them (bar 28: -34 dB against -29); because the melody note
 * is still sounding when the E is struck, the E has to be written nearly as
 * loud as the melody to measure that way in a render.
 */
const PEDAL_LEVEL = 0.9;

/** The chord of each bar, for anything that wants to check the notes against it. */
export function faceHarmony(): { bar: number; at: number; root: string; tones: number[] }[] {
  const tones: Record<Root, string[]> = { A: ['A', 'C', 'E'], F: ['F', 'A', 'C'], E: ['E', 'G#', 'B'], D: ['D', 'F', 'A'], G: ['G', 'B', 'D'] };
  return buildScore().flatMap((b, i) => b.roots.map((r, k) => ({
    bar: i, at: k * 8, root: r, tones: tones[r].map((t) => midiOf(`${t}4`) % 12),
  })));
}

// --- tracks -------------------------------------------------------------------

function buildNotes(score: BarScore[]): Record<'lead' | 'pluck' | 'pad' | 'bass', NoteEvent[]> {
  const lead = builder('lead');
  const pluck = builder('pluck');
  const pad = builder('pad');
  const bass = builder('bass');
  score.forEach((b, i) => {
    const at = bar(i);
    if (b.riff) {
      // The lower layer is nearly absent from the intro (13 dB under the
      // upper one in bar 4) and level with it once the groove is in.
      const low = b.kick.length === 0 && b.level < 1 ? 0.25 : 1;
      RIFF[b.riff].forEach((pitch, beat) => {
        const step = at + beat * 4;
        // Upper layer: the melody note holds its whole beat, the E is struck
        // over it on the off-beat. Lower layer: plain eighths, the E as loud
        // as the melody.
        lead.add(step, pitch, 4, 0.86 * b.level);
        lead.add(step + 2, PEDAL, 2, 0.86 * PEDAL_LEVEL * b.level);
        pluck.add(step, midiOf(pitch) - 12, 2, 0.5 * b.level * low);
        pluck.add(step + 2, midiOf(PEDAL) - 12, 2, 0.5 * b.level * low);
      });
    }
    if (b.pad) {
      b.pad.forEach((root, k) => {
        const start = at + (b.pad!.length === 2 ? k * 8 : 0);
        const length = b.pad!.length === 2 ? 8 : 16;
        for (const pitch of PAD_VOICING[root]) pad.add(start, pitch, length, 0.8 * b.level);
      });
    }
    b.bass.forEach(([step, length]) => {
      const root = b.roots.length === 2 && step >= 8 ? b.roots[1] : b.roots[0];
      // The outro's bass measures lighter: single notes with no sub under them.
      const light = b.kick.length === 0 && b.pad ? 0.6 : 1;
      bass.add(at + step, BASS_PITCH[root], length, (step === 0 ? 0.95 : 0.88) * light);
    });
  });
  return { lead: lead.notes, pluck: pluck.notes, pad: pad.notes, bass: bass.notes };
}

function buildDrums(score: BarScore[]): Record<'kick' | 'snare' | 'hihat' | 'fx', SequencerStep[]> {
  const blank = (): SequencerStep[] => Array.from({ length: FACE_STEPS }, () => ({ active: false, velocity: 0 }));
  const kick = blank(), snare = blank(), hihat = blank(), fx = blank();
  const hit = (lane: SequencerStep[], step: number, velocity: number) => {
    lane[step] = { active: true, velocity: Math.round(velocity * 1000) / 1000 };
  };
  score.forEach((b, i) => {
    const at = bar(i);
    for (const s of b.kick) hit(kick, at + s, s === 0 ? 1 : 0.94);
    for (const s of b.snare) hit(snare, at + s, 0.92);
    if (b.hats) {
      // The off-beat eighths only, and barely there: above 13 kHz the
      // recording's off-beats peak 45 dB down, 16 dB over the sixteenths
      // between them and under the beats. On the beat the kick and snare
      // cover whatever the hat is doing, so nothing was measured there.
      for (const s of [2, 6, 10, 14]) hit(hihat, at + s, HAT_LEVEL);
    }
    if (b.fill) {
      for (const [s, v] of [[12, 0.5], [14, 0.62], [15, 0.74]] as const) hit(snare, at + s, v);
    }
  });
  return { kick, snare, hihat, fx };
}

const TRACK_META: Record<TrackType, { name: string; color: string }> = {
  lead: { name: 'MIRROR RIFF', color: 'bg-neon-purple' },
  pluck: { name: 'RIFF LOW', color: 'bg-teal-500' },
  pad: { name: 'MIRROR PAD', color: 'bg-blue-800' },
  bass: { name: 'MIRROR BASS', color: 'bg-indigo-600' },
  fx: { name: 'FX', color: 'bg-neon-pink' },
  hihat: { name: 'HH', color: 'bg-yellow-400' },
  snare: { name: 'SD', color: 'bg-cyan-400' },
  kick: { name: 'BD', color: 'bg-red-500' },
};

/**
 * Track levels, set against the recording rather than taken from the
 * project's own mix: there the riff alone (bar 28) sits 7 dB under the full
 * groove and the band below 120 Hz carries 41% of the level, so the bass and
 * the kick lead and the synths sit well back.
 */
const FACE_LEVELS: Record<TrackType, number> = {
  lead: 0.12, pluck: 0.125, pad: 0.2, bass: 0.41,
  fx: MIX_LEVELS.fx, hihat: MIX_LEVELS.hihat, snare: MIX_LEVELS.snare, kick: 0.62,
};

/**
 * No tape moves: the recording is a clean modern master. What moves is the
 * riff's filter, which opens through the intro: in the recording the riff's
 * attacks above 6 kHz come up far faster than its level does, bar by bar.
 */
const INTRO_CUTOFF = [0.2, 0.36, 0.58, 0.85];
/**
 * Filter moves through the rest of the song, an experiment its author asked
 * for and not something read off the recording: the riff a little darker
 * under the verses and fully open when it stands alone, and the pad opening
 * across each chorus, bar by bar, so the chorus grows instead of arriving
 * all at once.
 */
function mixMoves(): TapeAutomation[] {
  const moves: TapeAutomation[] = [];
  let at = 0;
  for (const section of FACE_FORM) {
    if (section.type === 'verse' || section.type === 'groove') moves.push({ step: bar(at), cutoff: { lead: 0.8, pluck: 0.85 } });
    if (section.type === 'riff') moves.push({ step: bar(at), cutoff: { lead: 1.1, pluck: 1 } });
    if (section.type === 'chorus' || section.type === 'outro') {
      for (let i = 0; i < section.bars; i++) {
        const open = section.type === 'outro' ? 1 - i * 0.07 : 0.65 + (0.6 * i) / 7;
        moves.push({ step: bar(at + i), cutoff: { pad: open, lead: 1.1, pluck: 1 } });
      }
    }
    at += section.bars;
  }
  return moves;
}

export const FACE_TAPE: readonly TapeAutomation[] = [
  ...INTRO_CUTOFF.map((scale, i) => ({ step: bar(i), cutoff: { lead: scale, pluck: scale } })),
  ...mixMoves().filter((m) => m.step >= bar(4)),
];

export function buildFaceTracks(): Track[] {
  const score = buildScore();
  const notes = buildNotes(score);
  const steps = buildDrums(score);
  const order: TrackType[] = ['lead', 'pluck', 'pad', 'bass', 'fx', 'hihat', 'snare', 'kick'];
  return order.map((id) => ({
    id,
    ...TRACK_META[id],
    volume: FACE_LEVELS[id],
    isCollapsed: id === 'pad',
    isMuted: false,
    isSoloed: false,
    ...(id in notes
      ? { notes: notes[id as keyof typeof notes] }
      : { steps: steps[id as keyof typeof steps] }),
  }));
}

/** The measured chart, for the checks: one root (or two) per bar, 0-based. */
export const faceChart = (): readonly (readonly string[])[] => buildScore().map((b) => b.roots);
