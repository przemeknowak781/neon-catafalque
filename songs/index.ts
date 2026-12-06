import type { TapeAutomation, Track } from "../types";
import { ANEMOIA_BPM, ANEMOIA_HOOK, ANEMOIA_STEPS, ANEMOIA_TAPE, anemoiaHarmony, buildAnemoiaTracks } from "./anemoia";
import { QUEEN_BPM, QUEEN_STEPS, QUEEN_TAPE, buildQueenTracks } from "./quietQueen";
import { FACE_BPM, FACE_STEPS, FACE_TAPE, buildFaceTracks } from "./faceMyFace";
import {
  SUMMER_BPM, SUMMER_CHORUS_STARTS, SUMMER_SECTIONS, SUMMER_STEPS, SUMMER_TAPE, buildSummerTracks, summerHarmony,
} from "./summer";

/** What the checks in verifyEarworm need to know about a song's shape and harmony. */
export interface SongAnalysis {
  /** Bars [from, to) of the intro, the bridge and every chorus, in order. */
  intro: [number, number];
  bridge: [number, number];
  choruses: [number, number][];
  /** First bar of each chorus and its transposition in semitones. */
  chorusStarts: [number, number][];
  harmony: () => { bar: number; at: number; name: string; root: number; tones: number[]; pad: number[] }[];
  /** The track that plays the chord melody in block chords. */
  chords: 'lead' | 'pad';
  /** False for a song whose last chorus is, by design, the first again rather than higher. */
  finalChorusLifts?: boolean;
}

/**
 * Songs that ship with the app, written by hand rather than generated.
 *
 * A song is notes plus the decisions that make them sound as intended: a
 * tempo, a form for the grid to draw, the sound preset it was voiced for, and
 * what the tape does as it plays. It carries no generator plan, so the
 * rebuild buttons stay off for it — rebuilding one part of a written song
 * against a generated plan would produce a different song in that lane.
 */
export interface BuiltInSong {
  name: string;
  /** What it is, honestly, for the tooltip. */
  note: string;
  bpm: number;
  totalSteps: number;
  /** Form name in ARRANGEMENT_PRESETS, so the grid labels its sections. */
  arrangement: string;
  /** The SONG_PRESETS entry it was voiced for. */
  soundPreset: string;
  /** The tape's moves through the song. */
  automation: readonly TapeAutomation[];
  /** Built fresh on every load, so an edit in the grid never alters the original. */
  build: () => Track[];
  /** Where the generator is pointed when the song loads. */
  generator: { key: string; mode: string; harmony: string };
  /**
   * The shape and harmony the composition checks in verifyEarworm hold a
   * written song to. Absent for a transcription: those checks are the rules
   * the songs written in this instrument were composed to, and a song
   * transcribed from a record was not.
   */
  analysis?: SongAnalysis;
}

export const BUILT_IN_SONGS: readonly BuiltInSong[] = [
  {
    name: 'Anemoia',
    note: 'Written by hand, in E-flat with a last chorus in F, 112 BPM. A chorus that opens on IVmaj9 - III7b9 - vi9 - v9 I9 and comes home from the hexatonic pole, B minor, every voice moving a semitone; a verse on a C pedal; a bridge in major thirds; and a tape that is clearest in the choruses and dissolves at the end.',
    bpm: ANEMOIA_BPM,
    totalSteps: ANEMOIA_STEPS,
    arrangement: 'Anemoia',
    soundPreset: 'Anemoia',
    automation: ANEMOIA_TAPE,
    build: buildAnemoiaTracks,
    generator: { key: 'D#', mode: 'ionian', harmony: 'Royal Road' },
    analysis: {
      intro: ANEMOIA_HOOK.sections.signOn,
      bridge: ANEMOIA_HOOK.sections.bridge,
      choruses: [ANEMOIA_HOOK.sections.chorus1, ANEMOIA_HOOK.sections.chorus2, ANEMOIA_HOOK.sections.chorus3],
      chorusStarts: ANEMOIA_HOOK.chorusStarts,
      harmony: anemoiaHarmony,
      chords: 'lead',
    },
  },
  {
    name: 'The Summer We Never Had',
    note: 'Written by hand, in F-sharp minor, 108 BPM, voiced as an eighties darkwave record (brass lead, string machine, sequenced eighth-note bass, motorik drum machine with a gated snare), one bar rising from silence, then a loop of i - VI - iv - VII, i - VI - iv - V7 over a bass falling by half bars, a dark hook of suspensions held over every barline, written to earworm.md, played with two independent inner voices and the pluck a third or a sixth under it, a plain stepwise theme in tenths over an Andalusian descent, and a deceptive cadence before the last bar.',
    bpm: SUMMER_BPM,
    totalSteps: SUMMER_STEPS,
    arrangement: 'The Summer We Never Had',
    soundPreset: 'The Summer We Never Had',
    automation: SUMMER_TAPE,
    build: buildSummerTracks,
    generator: { key: 'F#', mode: 'aeolian', harmony: 'Auto' },
    analysis: {
      intro: SUMMER_SECTIONS.intro,
      bridge: SUMMER_SECTIONS.bridge,
      choruses: [SUMMER_SECTIONS.riff1, SUMMER_SECTIONS.riff2],
      chorusStarts: SUMMER_CHORUS_STARTS,
      harmony: summerHarmony,
      chords: 'lead',
      finalChorusLifts: false,
    },
  },
  {
    name: 'Face My Face',
    note: 'Copperboots\' "Face My Face", transcribed from its recording rather than written in this instrument. 118 BPM, A minor, ninety bars. The riff with its return to E, the chorus pad, the bass and the drum machine are restated; the vocal is not.',
    bpm: FACE_BPM,
    totalSteps: FACE_STEPS,
    arrangement: 'Face My Face',
    soundPreset: 'Face My Face',
    automation: FACE_TAPE,
    build: buildFaceTracks,
    generator: { key: 'A', mode: 'harmonic_minor', harmony: 'Auto' },
  },
  {
    name: 'The Quiet Queen',
    note: 'Copperboots\' "The Quiet Queen", transcribed from its recording. 136 BPM, G-sharp minor, 196 bars on one four-bar loop. The bass, the kit and the pad are restated, and the voice\'s line where it sings alone (bars 165-172), on a synth. The rest of the vocal is not.',
    bpm: QUEEN_BPM,
    totalSteps: QUEEN_STEPS,
    arrangement: 'The Quiet Queen',
    soundPreset: 'The Quiet Queen',
    automation: QUEEN_TAPE,
    build: buildQueenTracks,
    generator: { key: 'G#', mode: 'aeolian', harmony: 'Auto' },
  },
];

export const builtInSongByName = (name?: string): BuiltInSong | undefined =>
  BUILT_IN_SONGS.find((song) => song.name === name);
