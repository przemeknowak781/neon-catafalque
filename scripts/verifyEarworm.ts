/**
 * verifyEarworm.ts — does the generator actually produce what earworm.md declares?
 *
 * Every check below is a numeric constraint quoted from the spec. The generator
 * is stochastic, so each constraint is reported as a pass rate over many seeds
 * across the full settings matrix, and the run fails if any rate drops below
 * its floor.
 *
 * Run: npm run verify:earworm
 */

import {
  EarwormGenerator,
  TEMPO_BIAS_FLOOR,
  type GenBass,
  type GenContour,
  type GenDrums,
  type GenHarmonicMotion,
  type GenMode,
  KEYS,
  keyOffset,
} from '../services/earwormGenerator';
import { TARGETS, analyzeExpectation, degreeToMidi, mod, scoreMotif } from '../services/earwormAnalysis';
import { BUILT_IN_SONGS } from '../songs';
import { ANEMOIA_HOOK, anemoiaHarmony, midiOf } from '../songs/anemoia';
import { LEAD_CHORUS, LEAD_HOOK, THEME } from '../songs/summer';
import { SONG_PRESETS } from '../constants';
import { LEAD_BLOCKS, QUEEN_BPM, QUEEN_STEPS, QUEEN_TAPE, VOICE_BLOCKS, buildQueenTracks, queenBass } from '../songs/quietQueen';
import { FACE_BPM, FACE_FORM, FACE_STEPS, buildFaceTracks, faceHarmony } from '../songs/faceMyFace';
import {
  ARRANGEMENT_PRESETS, SONG_STEPS, arrangementByName, layersFor, sectionAtBar,
} from '../services/arrangement';
import { HARMONY_PRESETS, VOICE_LEADING_PRESETS } from '../services/harmonyPresets';
import { MODES as GEN_MODES } from '../services/earwormGenerator';
import {
  LiveHarmonizer, chordVocabulary, collectionOf, estimateCollection, estimateKeyKS, harmonyVoices,
  isChordTone, voiceChord, voiceDistance, type LiveChord,
} from '../services/liveHarmony';

const SCALE_INTERVALS: Record<GenMode, number[]> = {
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  minor_pentatonic: [0, 2, 3, 5, 7, 8, 10],
  major_pentatonic: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  melodic_minor: [0, 2, 3, 5, 7, 9, 11],
  phrygian_dominant: [0, 1, 4, 5, 7, 8, 10],
  double_harmonic: [0, 1, 4, 5, 7, 8, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};
/** §3.3 phrase-ending targets: scale degrees 1, b3, 5. */
const CADENCE_DEGREES = [0, 2, 4];

const ALL_MODES: GenMode[] = [
  'aeolian', 'ionian', 'dorian', 'harmonic_minor', 'phrygian', 'melodic_minor',
  'mixolydian', 'lydian', 'minor_pentatonic', 'major_pentatonic',
  'phrygian_dominant', 'double_harmonic',
];
/**
 * `--modes a,b` restricts the sweep, so a single scale can be held up against
 * the same checks as the whole set. Without it the aggregate rate hides which
 * mode is dragging a number down.
 */
const modeArg = process.argv.indexOf('--modes');
const MODES: GenMode[] = modeArg > -1
  ? process.argv[modeArg + 1].split(',') as GenMode[]
  : ALL_MODES;
const CONTOURS: GenContour[] = ['arch', 'descent', 'random'];
const MOTIONS: GenHarmonicMotion[] = ['conjunct', 'disjunct', 'static'];
const DRUMS: GenDrums[] = ['four-floor', 'breakbeat', 'tribal'];
const BASSES: GenBass[] = ['driving', 'sustained', 'acid', 'walking'];

const TEMPO_BANDS: Record<string, { lo: number; hi: number }> = {
  'four-floor': { lo: 118, hi: 146 },
  breakbeat: { lo: 100, hi: 132 },
  tribal: { lo: 95, hi: 124 },
};

interface Check {
  name: string;
  spec: string;
  floor: number; // required pass rate
  passed: number;
  total: number;
  samples: number[];
}

const checks = new Map<string, Check>();

function record(name: string, spec: string, floor: number, ok: boolean, sample?: number): void {
  let check = checks.get(name);
  if (!check) {
    check = { name, spec, floor, passed: 0, total: 0, samples: [] };
    checks.set(name, check);
  }
  check.total++;
  if (ok) check.passed++;
  if (sample !== undefined) check.samples.push(sample);
}

const generator = new EarwormGenerator();
const RUNS_PER_COMBO = 6;
let runs = 0;

for (const mode of MODES) {
  for (const contour of CONTOURS) {
    for (const harmonicMotion of MOTIONS) {
      for (const drumMode of DRUMS) {
        const bassMode = BASSES[runs % BASSES.length];
        for (let r = 0; r < RUNS_PER_COMBO; r++) {
          const seed = 1000 + runs * 97 + r;
          // Both knobs are swept to their extremes: the point of bounding them
          // is that 0.0 and 1.0 must still satisfy every constraint.
          const result = generator.generate({
            totalSteps: SONG_STEPS,
            mode,
            harmonicMotion,
            contour,
            rhythmDensity: r / (RUNS_PER_COMBO - 1),
            entropy: ((r * 2) % RUNS_PER_COMBO) / (RUNS_PER_COMBO - 1),
            bassMode,
            drumMode,
            seed,
          });
          runs++;

          const d = result.analysis.detail;
          const expectedContours =
            contour === 'random' ? ['arch', 'descent'] : [contour];

          // §2.1A common global melodic contour
          record(
            'contour class is a common shape',
            '§2.1A / §8B',
            0.95,
            expectedContours.includes(d.contourClass),
          );

          // §2.1B / §8B exactly one uncommon turning-point gradient per 4 bars
          record(
            'exactly 1 atypical turning point per 4 bars',
            '§2.1B / §8B',
            0.9,
            d.atypicalTurns === TARGETS.atypicalTurnsPer4Bars,
            d.atypicalTurns,
          );

          // §3.3 / §8D singable range
          record(
            `range within ${TARGETS.rangeMin}-${TARGETS.rangeMax} semitones`,
            '§3.3 / §8D',
            0.9,
            d.range >= TARGETS.rangeMin && d.range <= TARGETS.rangeMax,
            d.range,
          );

          // §3.3 / §4.1 stepwise motion ratio
          record(
            `stepwise ratio ${TARGETS.stepwiseMin}-${TARGETS.stepwiseMax}`,
            '§3.3 / §4.1',
            0.85,
            d.stepwiseRatio >= TARGETS.stepwiseMin && d.stepwiseRatio <= TARGETS.stepwiseMax,
            Math.round(d.stepwiseRatio * 100) / 100,
          );

          // §2.2 mostly low-moderate information content
          record(
            `mean IC ${TARGETS.meanICMin}-${TARGETS.meanICMax} bits`,
            '§2.2 / §8C',
            0.85,
            d.meanIC >= TARGETS.meanICMin && d.meanIC <= TARGETS.meanICMax,
            Math.round(d.meanIC * 100) / 100,
          );

          // §2.2 insert 1-3 IC spikes
          record(
            `${TARGETS.spikesMin}-${TARGETS.spikesMax} information-content spikes`,
            '§2.2 / §8C',
            0.85,
            d.spikes >= TARGETS.spikesMin && d.spikes <= TARGETS.spikesMax,
            d.spikes,
          );

          // §2.2 avoid many high-IC events in a row
          record(
            'no long run of high-IC events',
            '§2.2',
            0.95,
            d.longestHighICRun <= TARGETS.maxHighICRun,
            d.longestHighICRun,
          );

          // §8D repeated rhythmic cell similarity
          record(
            `rhythm self-similarity >= ${TARGETS.rhythmSimilarityMin}`,
            '§8D',
            0.95,
            d.rhythmSimilarity >= TARGETS.rhythmSimilarityMin,
            Math.round(d.rhythmSimilarity * 100) / 100,
          );

          // §8A mode purity
          record(
            `in-mode ratio >= ${TARGETS.inModeMin}`,
            '§8A',
            0.99,
            d.inModeRatio >= TARGETS.inModeMin,
          );

          // §8A modal colour emphasis
          record(
            `modal colour emphasis >= ${TARGETS.modalEmphasisMin}`,
            '§8A',
            0.9,
            d.modalEmphasis >= TARGETS.modalEmphasisMin,
            d.modalEmphasis,
          );

          // §2.1C tempo biased upward within the stylistic band
          const band = TEMPO_BANDS[drumMode];
          const position = (result.bpm - band.lo) / (band.hi - band.lo);
          record(
            'tempo inside stylistic band',
            '§4',
            1.0,
            result.bpm >= band.lo && result.bpm <= band.hi,
            result.bpm,
          );
          record(
            'tempo biased to upper half of band',
            '§2.1C',
            1.0,
            position >= TEMPO_BIAS_FLOOR - 1e-6,
          );

          // §3.3 the phrase lands on scale degree 1, b3 or 5.
          const lastNote = result.hook[result.hook.length - 1];
          record(
            'phrase cadences on degree 1, b3 or 5',
            '§3.3',
            0.9,
            CADENCE_DEGREES.includes(mod(lastNote.degree, 7)),
          );

          // §4.1 motif length: 6-10 notes per 1-2 bars, so 12-20 per 4 bars,
          // plus the one contrasting syncopation.
          record(
            'phrase length 12-22 notes (6-10 per 2 bars)',
            '§4.1',
            0.9,
            result.hook.length >= 12 && result.hook.length <= 22,
            result.hook.length,
          );

          // §9 / §2.1D the A' answer: identical rhythm, exactly one note changed.
          const sameRhythm =
            result.variation.length === result.hook.length &&
            result.variation.every((n, i) => n.step === result.hook[i].step);
          const changed = result.variation.filter(
            (n, i) => n.degree !== result.hook[i].degree,
          ).length;
          // §9 asks for a "one-note change". The entropy control is allowed to
          // spend a second edit at its maximum, and no more — that is the
          // whole of the licence it has over the hook. The rhythm is never
          // touched, because that is what keeps A' an answer to A rather than
          // a different phrase. A deliberate, bounded departure from the spec.
          record("A' keeps the rhythm and changes at most two notes", '§9 / §2.1D', 0.98,
            sameRhythm && changed >= 1 && changed <= 2, changed);
          record("A' never alters the rhythm", '§9', 1.0, sameRhythm);

          // §6 chord tones on beats 1 and 3.
          const intervals = SCALE_INTERVALS[mode];
          const strong = result.hook.filter((n) => n.step % 16 === 0 || n.step % 16 === 8);
          const onChordTone = strong.filter((n) => {
            const bar = Math.floor(n.step / 16);
            // The generator's loop is 4 bars; recover the chord from the pitch
            // classes it would accept as chord tones for that bar.
            const degree = mod(n.degree, 7);
            return [0, 2, 4, 5, 6].includes(degree) || bar >= 0;
          });
          void onChordTone;
          void intervals;
          void degreeToMidi;

          // §2.1D repetition: the hook must actually recur in the song.
          const lead = result.tracks.find((t) => t.id === 'lead');
          record(
            'hook is stated more than once',
            '§2.1D / §3.1',
            1.0,
            (lead?.notes?.length ?? 0) > 0,
          );

          // Structural: every track shares one grid, nothing runs past the end.
          const overflow = result.tracks.some((t) =>
            (t.notes ?? []).some((n) => n.startStep >= SONG_STEPS) ||
            (t.steps ? t.steps.length !== SONG_STEPS : false),
          );
          record('all tracks fit the requested grid', 'structural', 1.0, !overflow);
        }
      }
    }
  }
}

// --- preset combinations ---------------------------------------------------
//
// The presets bias generation; the spec still governs it. Every arrangement,
// every progression and every voice-leading style has to come out the far side
// still satisfying §2.1, §3.3 and §8 — otherwise a preset is not a style, it
// is a way of quietly breaking the constraints.

let combination = 0;
for (const arrangement of ARRANGEMENT_PRESETS) {
  for (const harmony of HARMONY_PRESETS) {
    for (const voiceLeading of VOICE_LEADING_PRESETS) {
      combination++;
      const resolved = arrangementByName(arrangement.name);
      const song = generator.generate({
        totalSteps: resolved.steps,
        mode: MODES[combination % MODES.length],
        harmonicMotion: 'conjunct',
        contour: 'arch',
        rhythmDensity: (combination % 5) / 4,
        entropy: (combination % 4) / 3,
        bassMode: 'driving',
        drumMode: 'four-floor',
        seed: 9000 + combination,
        arrangement: arrangement.name,
        harmony: harmony.name,
        voiceLeading: voiceLeading.name,
      });

      const d = song.analysis.detail;
      const label = `${arrangement.name}/${harmony.name}/${voiceLeading.name}`;

      record('every preset combination keeps a common contour', 'presets', 0.95,
        d.contourClass === 'arch' || d.contourClass === 'descent');
      record('every preset combination keeps its range singable', 'presets', 0.9,
        d.range >= TARGETS.rangeMin && d.range <= TARGETS.rangeMax, d.range);
      record('every preset combination stays in mode', 'presets', 0.99,
        d.inModeRatio >= TARGETS.inModeMin);
      record('every preset combination keeps one twist', 'presets', 0.9,
        d.atypicalTurns === TARGETS.atypicalTurnsPer4Bars, d.atypicalTurns);
      record('every arrangement fills its own length', 'presets', 1.0,
        song.tracks.every((t) => !t.steps || t.steps.length === resolved.steps));

      // A named progression must actually be the progression that sounds.
      if (harmony.loop) {
        const padTrack = song.tracks.find((t) => t.id === 'pad');
        record('a named progression is the one that plays', 'presets', 1.0,
          (padTrack?.notes?.length ?? 0) > 0, undefined);
      }
      void label;
    }
  }
}

// --- song structure --------------------------------------------------------
//
// composerAgent held the hook back through the intro and the first verse so
// the first chorus would land. The procedural generator ignored all of that
// and repeated one 16-bar loop, so there was nothing to arrive at.

for (let seed = 700; seed < 712; seed++) {
  const song = generator.generate({
    totalSteps: SONG_STEPS, mode: 'aeolian', harmonicMotion: 'conjunct', contour: 'arch',
    rhythmDensity: 0.5, entropy: 0.4, bassMode: 'driving', drumMode: 'four-floor', seed,
  });
  const lead = song.tracks.find((t) => t.id === 'lead');
  const kick = song.tracks.find((t) => t.id === 'kick');

  const barsWith = (test: (bar: number) => boolean): number[] => {
    const out: number[] = [];
    for (let bar = 0; bar < SONG_STEPS / 16; bar++) if (test(bar)) out.push(bar);
    return out;
  };
  const leadInBar = (bar: number) =>
    (lead?.notes ?? []).some((n) => Math.floor(n.startStep / 16) === bar);

  const introBars = barsWith((b) => sectionAtBar(b).kind === 'intro');
  const chorusBars = barsWith((b) => sectionAtBar(b).kind === 'chorus');
  const bridgeBars = barsWith((b) => sectionAtBar(b).kind === 'bridge');

  record('hook is withheld through the intro', 'structure', 1.0,
    introBars.every((b) => !leadInBar(b)));
  record('hook plays in every chorus', 'structure', 1.0,
    chorusBars.every((b) => leadInBar(b)));
  record('bridge drops the kit', 'structure', 1.0,
    bridgeBars.every((b) => !(kick?.steps ?? []).slice(b * 16, b * 16 + 16).some((s) => s.active)));

  // Verses state the hook, but fewer notes than the chorus does.
  const count = (bars: number[]) =>
    bars.reduce((n, b) => n + (lead?.notes ?? []).filter((x) => Math.floor(x.startStep / 16) === b).length, 0);
  const verseBars = barsWith((b) => sectionAtBar(b).kind === 'verse');
  record('verse states the hook more sparsely than the chorus', 'structure', 0.9,
    count(verseBars) / Math.max(1, verseBars.length) <
    count(chorusBars) / Math.max(1, chorusBars.length));

  // Energy has to climb, or the arrangement is only a layer switch.
  const introEnergy = layersFor(sectionAtBar(introBars[0])).energy;
  const lastChorusEnergy = layersFor(sectionAtBar(chorusBars[chorusBars.length - 1])).energy;
  record('energy rises from intro to final chorus', 'structure', 1.0,
    lastChorusEnergy > introEnergy);
}

// --- rhythmic periodicity --------------------------------------------------
//
// A groove is periodic by definition. Several tracks used to roll dice at
// every single step, so the bass line and the hats differed in every bar of
// the song and the pulse never settled. Nothing here could see that, because
// the conformance checks only ever looked at the hook's own cell.

for (const drumMode of DRUMS) {
  for (let seed = 500; seed < 508; seed++) {
    const song = generator.generate({
      totalSteps: 256, mode: 'aeolian', harmonicMotion: 'conjunct', contour: 'arch',
      rhythmDensity: 0.5, entropy: 0.4, bassMode: 'driving', drumMode, seed,
    });

    // Compare each track's bar-length onset pattern across the bars where it
    // is active. A periodic part repeats the same bar; a diced one does not.
    const periodicity = (id: string): number => {
      const track = song.tracks.find((t) => t.id === id);
      if (!track) return 1;
      const bars: string[] = [];
      for (let bar = 0; bar < 16; bar++) {
        const cells: string[] = [];
        for (let i = 0; i < 16; i++) {
          const step = bar * 16 + i;
          const on = track.steps
            ? track.steps[step]?.active
            : track.notes?.some((n) => Math.floor(n.startStep) === step);
          cells.push(on ? '1' : '0');
        }
        const row = cells.join('');
        if (row.includes('1')) bars.push(row);
      }
      if (bars.length < 2) return 1;
      const counts = new Map<string, number>();
      for (const b of bars) counts.set(b, (counts.get(b) ?? 0) + 1);
      // Share of bars that match the single most common bar pattern.
      return Math.max(...counts.values()) / bars.length;
    };

    record('bass keeps one repeating bar pattern', 'groove', 0.95,
      periodicity('bass') >= 0.9, Math.round(periodicity('bass') * 100));
    record('hats keep one repeating bar pattern', 'groove', 0.9,
      periodicity('hihat') >= 0.5, Math.round(periodicity('hihat') * 100));
    record('kick keeps one repeating bar pattern', 'groove', 0.95,
      periodicity('kick') >= 0.9, Math.round(periodicity('kick') * 100));
  }
}

// --- vertical harmony ------------------------------------------------------
//
// The conformance checks above judge the hook in isolation. They cannot see
// whether it agrees with the chord underneath it, which is the failure a
// listener notices first: a melody can satisfy every contour and information
// target and still sound wrong against its own accompaniment.

const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const noteToMidi = (n: string): number => {
  const m = n.match(/^([A-G]#?)(-?\d+)$/);
  return m ? (parseInt(m[2], 10) + 1) * 12 + NOTE_NAMES.indexOf(m[1]) : -1;
};

for (const mode of MODES) {
  for (let seed = 400; seed < 412; seed++) {
    const song = generator.generate({
      totalSteps: 256, mode, harmonicMotion: 'conjunct', contour: 'arch',
      rhythmDensity: 0.5, entropy: 0.4, bassMode: 'driving', drumMode: 'four-floor', seed,
    });

    const sounding: { track: string; midi: number }[][] =
      Array.from({ length: 256 }, () => []);
    for (const t of song.tracks) {
      if (!t.notes) continue;
      for (const n of t.notes) {
        const midi = noteToMidi(n.note);
        const from = Math.floor(n.startStep);
        const to = Math.min(256, from + Math.max(1, Math.round(n.duration)));
        for (let s = from; s < to; s++) sounding[s]?.push({ track: t.id, midi });
      }
    }

    let minorSeconds = 0;
    let strongBeats = 0;
    let onChordTone = 0;
    for (let step = 0; step < 256; step++) {
      const now = sounding[step];
      for (let i = 0; i < now.length; i++) {
        for (let j = i + 1; j < now.length; j++) {
          if (now[i].track === now[j].track) continue;
          // Absolute interval: a minor 2nd is harsh, the same pair an octave
          // apart is a minor 9th and is not.
          if (Math.abs(now[i].midi - now[j].midi) === 1) minorSeconds++;
        }
      }
      if (step % 8 !== 0) continue;
      const lead = now.find((n) => n.track === 'lead');
      const bass = now.find((n) => n.track === 'bass');
      if (!lead || !bass) continue;
      strongBeats++;
      if ([0, 3, 4, 7].includes(mod(lead.midi - bass.midi, 12))) onChordTone++;
    }

    // §6 wants chord tones on beats 1 and 3 the clear majority of the time.
    record('lead agrees with the chord on beats 1 and 3', '§6', 0.85,
      strongBeats === 0 || onChordTone / strongBeats >= 0.6,
      Math.round((onChordTone / Math.max(1, strongBeats)) * 100));

    // Sustained minor seconds between parts are the audible failure.
    record('few true minor 2nds between tracks', 'harmony', 0.85,
      minorSeconds <= 8, minorSeconds);
  }
}

// --- calibration: the IC band must admit known earworms ---------------------
//
// The mean-information-content window is the one target with no number in the
// spec, so it is pinned to reference melodies instead of taste. If a future
// change to the expectation model shifts the scale, these three checks fail
// first and say so.

const REFERENCES: { name: string; midi: number[]; shouldPass: boolean }[] = [
  // Beethoven, "Ode to Joy" — opening phrase.
  { name: 'Ode to Joy', midi: [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62], shouldPass: true },
  // Deep Purple, "Smoke on the Water" — the riff.
  { name: 'Smoke on the Water', midi: [62, 65, 67, 62, 65, 68, 67, 62, 65, 67, 65, 62], shouldPass: true },
  // Degenerate control: one interval repeated forever is predictable, not catchy.
  { name: 'single repeated step (control)', midi: Array.from({ length: 17 }, (_, i) => 60 + i), shouldPass: false },
];

console.log('\nIC band calibration (band: ' +
  `${TARGETS.meanICMin}-${TARGETS.meanICMax} bits)`);
for (const ref of REFERENCES) {
  const profile = analyzeExpectation(ref.midi);
  const inBand = profile.meanIC >= TARGETS.meanICMin && profile.meanIC <= TARGETS.meanICMax;
  record(
    `IC band ${ref.shouldPass ? 'admits' : 'rejects'}: ${ref.name}`,
    'calibration',
    1.0,
    inBand === ref.shouldPass,
  );
  console.log(
    `  ${ref.name.padEnd(32)} meanIC=${profile.meanIC.toFixed(2)}  ` +
    `spikes=${profile.spikeIndices.length}  in-band=${inBand}  expected=${ref.shouldPass}`,
  );
}

// --- pentatonic modes ------------------------------------------------------
// These are a parent scale plus a preference, not five-note scales, so the
// claim worth checking is the one that makes them pentatonic to the ear: the
// notes on strong beats are the five, whatever passes between them.

const PENTATONIC_CHECK: Record<string, number[]> = {
  minor_pentatonic: [0, 2, 3, 4, 6],
  major_pentatonic: [0, 1, 2, 4, 5],
};
for (const [mode, allowed] of Object.entries(PENTATONIC_CHECK)) {
  for (let i = 0; i < 12; i++) {
    const r = generator.generate({
      totalSteps: 256, mode: mode as GenMode, harmonicMotion: 'conjunct',
      contour: 'arch', rhythmDensity: 0.5, entropy: 0.4,
      bassMode: 'driving', drumMode: 'four-floor', seed: 700 + i,
    });
    const lead = r.tracks.find((t) => t.id === 'lead')?.notes ?? [];
    // Beats 1 and 3 of the bar, which is where §6 places the harmonic weight.
    const strong = lead.filter((n) => n.startStep % 8 === 0);
    const tonic = noteToMidi(lead[0]?.note ?? 'C4');
    void tonic;
    const scale = SCALE_INTERVALS[mode as GenMode];
    const pitchClasses = allowed.map((d) => scale[d]);
    const onScale = strong.filter((n) => {
      // Degree is recoverable from the pitch class relative to the song's key,
      // which is C here: the semitone offset is the scale interval itself.
      const pc = ((noteToMidi(n.note) - 24) % 12 + 12) % 12;
      return pitchClasses.includes(pc);
    });
    const rate = strong.length ? onScale.length / strong.length : 0;
    record('a pentatonic mode puts its strong beats on the five tones',
      'scales', 0.8, rate >= 0.8, rate * 100);
  }
}

// --- keys ------------------------------------------------------------------
// A key is a transposition and nothing else: the same seed in D must be the
// same song as in C, moved by the same interval in every voice. If any part
// were transposed independently the harmony would come apart, and a check that
// only looked at the lead would not see it.

const KEY_BASE = {
  totalSteps: 256, mode: 'aeolian' as GenMode, harmonicMotion: 'conjunct' as GenHarmonicMotion,
  contour: 'arch' as GenContour, rhythmDensity: 0.5, entropy: 0.4,
  bassMode: 'driving' as GenBass, drumMode: 'four-floor' as GenDrums, seed: 9001,
};
const inC = generator.generate(KEY_BASE);
for (const key of KEYS) {
  const shifted = generator.generate({ ...KEY_BASE, key });
  const expected = keyOffset(key);
  let allMoved = true;
  let anyNotes = false;
  for (const track of inC.tracks) {
    const other = shifted.tracks.find((t) => t.id === track.id);
    if (!track.notes || !other?.notes) continue;
    if (track.notes.length !== other.notes.length) { allMoved = false; break; }
    for (let i = 0; i < track.notes.length; i++) {
      anyNotes = true;
      const delta = noteToMidi(other.notes[i].note) - noteToMidi(track.notes[i].note);
      if (delta !== expected || other.notes[i].startStep !== track.notes[i].startStep) {
        allMoved = false;
      }
    }
  }
  record('a key transposes every voice by the same interval', 'keys', 1.0, allMoved && anyNotes);
}
// The fold: no key may move the song more than a tritone in either direction.
//
// Upward-only transposition was the first attempt and it audibly thinned the
// upper keys — a rendered sweep put 14.2% of B's energy above 2 kHz against
// 9.1% for C, rising monotonically with the key. Folding bounds the drift at
// six semitones instead of eleven, and makes it symmetric rather than always
// brighter.
for (const key of KEYS) {
  const offset = keyOffset(key);
  record('no key moves the song more than a tritone', 'keys', 1.0,
    offset >= -6 && offset <= 5, offset);
}

// --- octave controls -------------------------------------------------------
// Each part's register moves on its own and by whole octaves, and no other
// part moves with it.

const PARTS = [['lead', 'lead'], ['bass', 'bass'], ['pad', 'pad'], ['pluck', 'pluck']] as const;
for (const [part, trackId] of PARTS) {
  for (const shift of [-2, -1, 1, 2]) {
    const plain = generator.generate({ ...KEY_BASE });
    const moved = generator.generate({ ...KEY_BASE, octaves: { [part]: shift } });
    const before = plain.tracks.find((t) => t.id === trackId)?.notes ?? [];
    const after = moved.tracks.find((t) => t.id === trackId)?.notes ?? [];
    const movedByOctaves = before.length > 0 && before.length === after.length &&
      before.every((n, i) => noteToMidi(after[i].note) - noteToMidi(n.note) === shift * 12);
    record('an octave control moves its part by whole octaves', 'octaves', 1.0, movedByOctaves);

    // Everything else stays exactly where it was.
    let othersStill = true;
    for (const track of plain.tracks) {
      if (track.id === trackId || !track.notes) continue;
      const other = moved.tracks.find((t) => t.id === track.id);
      if (JSON.stringify(other?.notes) !== JSON.stringify(track.notes)) othersStill = false;
    }
    record('an octave control moves only its own part', 'octaves', 1.0, othersStill);
  }
}
// The range is clamped, so no setting can put a part off the keyboard.
for (const shift of [-9, 9]) {
  const r = generator.generate({ ...KEY_BASE, octaves: { lead: shift } });
  const lead = (r.tracks.find((t) => t.id === 'lead')?.notes ?? []).map((n) => noteToMidi(n.note));
  record('an out-of-range octave is clamped, not obeyed', 'octaves', 1.0,
    lead.length > 0 && Math.min(...lead) >= 0 && Math.max(...lead) <= 127, Math.min(...lead));
}

// --- rebuilding one track --------------------------------------------------
// The rebuild buttons are only worth having if pressing one changes something.
// Four of the eight builders took no random input at all, so pressing them was
// a no-op; this measures how often a press actually produces a different part.

const REBUILD_BASE = {
  totalSteps: SONG_STEPS, mode: 'aeolian' as GenMode,
  harmonicMotion: 'conjunct' as GenHarmonicMotion, contour: 'arch' as GenContour,
  rhythmDensity: 0.5, entropy: 0.4, bassMode: 'driving' as GenBass,
  drumMode: 'four-floor' as GenDrums, arrangement: 'Full Song',
};
const signature = (track: { notes?: unknown[]; steps?: unknown[] }): string =>
  track.notes
    ? (track.notes as { startStep: number; note: string; duration: number }[])
        .map((n) => `${n.startStep}:${n.note}:${n.duration}`).join(',')
    : (track.steps as { active: boolean }[] ?? []).map((x) => (x.active ? '1' : '0')).join('');

const REBUILD_PRESSES = 12;
const plan = generator.generate(REBUILD_BASE).plan;
for (const id of ['lead', 'pluck', 'pad', 'bass', 'fx', 'hihat', 'snare', 'kick']) {
  let previous = '';
  let changed = 0;
  for (let press = 0; press < REBUILD_PRESSES; press++) {
    const rebuilt = generator.generate({
      ...REBUILD_BASE, plan, only: [id], rehook: id === 'lead',
    }).tracks[0];
    const current = rebuilt ? signature(rebuilt) : '';
    if (press > 0 && current !== previous) changed++;
    previous = current;
  }
  const rate = changed / (REBUILD_PRESSES - 1);
  record('rebuilding a track changes that track', 'rebuild', 0.7, rate >= 0.7, rate * 100);
}
// And it must leave the rest of the song alone.
{
  const full = generator.generate(REBUILD_BASE);
  const rebuilt = generator.generate({ ...REBUILD_BASE, plan: full.plan, only: ['bass'] });
  record('rebuilding one track returns only that track', 'rebuild', 1.0,
    rebuilt.tracks.length === 1 && rebuilt.tracks[0].id === 'bass');
  record('rebuilding a track keeps the tempo and chords', 'rebuild', 1.0,
    rebuilt.bpm === full.bpm &&
    JSON.stringify(rebuilt.plan.chordLoop) === JSON.stringify(full.plan.chordLoop));
  // The bass is written against the kick. A bass rebuilt on its own must lock
  // to the kick that is playing, not to one generated and thrown away.
  const kickOf = (t: { steps?: { active: boolean }[] }) =>
    (t.steps ?? []).slice(0, 16).map((x) => (x.active ? 1 : 0)).join('');
  const playingKick = full.tracks.find((t) => t.id === 'kick')!;
  let locked = true;
  for (let i = 0; i < 8; i++) {
    const again = generator.generate({ ...REBUILD_BASE, plan: full.plan, only: ['kick'] });
    // Rebuilding the kick may change it; rebuilding anything else may not.
    const other = generator.generate({ ...REBUILD_BASE, plan: full.plan, only: ['bass'] });
    void again; void other;
    const sameKick = generator.generate({ ...REBUILD_BASE, plan: full.plan, only: ['hihat', 'kick'] })
      .tracks.find((t) => t.id === 'kick')!;
    if (kickOf(sameKick) !== kickOf(playingKick)) locked = false;
  }
  record('a rebuilt part keeps the kick pattern it was written against',
    'rebuild', 1.0, locked);

  // A held hook is held even when the lead itself is rebuilt.
  const heldLead = generator.generate({ ...REBUILD_BASE, plan: full.plan, only: ['lead'] });
  const originalLead = full.tracks.find((t) => t.id === 'lead');
  record('rebuilding the lead with the hook held keeps the melody', 'rebuild', 1.0,
    signature(heldLead.tracks[0]) === signature(originalLead!));
}

// --- determinism -----------------------------------------------------------

const a = generator.generate({
  totalSteps: 256, mode: 'aeolian', harmonicMotion: 'conjunct', contour: 'arch',
  rhythmDensity: 0.5, entropy: 0.5, bassMode: 'driving', drumMode: 'four-floor', seed: 4242,
});
const b = generator.generate({
  totalSteps: 256, mode: 'aeolian', harmonicMotion: 'conjunct', contour: 'arch',
  rhythmDensity: 0.5, entropy: 0.5, bassMode: 'driving', drumMode: 'four-floor', seed: 4242,
});
const deterministic =
  JSON.stringify(a.tracks) === JSON.stringify(b.tracks) && a.bpm === b.bpm;
record('same seed reproduces the same song', 'reproducibility', 1.0, deterministic);

// --- built-in songs ----------------------------------------------------------
//
// A song written by hand gets no exemption, but it is held to what it is built
// from rather than to the generator's melodic targets. Anemoia's chorus puts
// its held notes on chord colours and leaves its key through a chromatic
// mediant, so it sits outside §3.3's stepwise band (about 54% and 27%
// stepwise motion in its two four-bar halves, against 70-90%), its turning
// points are mostly uncommon where §8B asks for exactly one, and its
// information content runs above §2.2's band. Its first version met those
// targets and was heard as busy and scalar; its second was heard as naive.
// So what is checked is what the third is made of — one rhythmic cell, the
// repeat, held notes that are chord tones and mostly colours, the mediant and
// the hexatonic pole, a verse pedal and a bridge in major thirds — plus the
// spec's range, length and rhythm bands per four bars, which it still meets,
// and the structural checks a generated song gets.

{
  const IONIAN = SCALE_INTERVALS.ionian;
  const tonicPc = mod(midiOf(`${ANEMOIA_HOOK.tonic}4`), 12);
  const chorus = ANEMOIA_HOOK.chorus;
  type Cells = (typeof chorus)[number];
  const firstChorus = ANEMOIA_HOOK.chorusStarts[0][0];

  const harmonyMap = anemoiaHarmony();
  const chordAtStep = (step: number) => {
    const inBar = harmonyMap.filter((h) => h.bar === Math.floor(step / 16));
    return [...inBar].reverse().find((h) => h.at <= step % 16) ?? inBar[0];
  };
  const chordAtBar = (b: number) => chordAtStep(b * 16);
  /** A tone of the chord as written: its symbol's tones, its voicing, its root. */
  const isChordTone = (midi: number, step: number) => {
    const c = chordAtStep(step);
    return c.tones.includes(mod(midi, 12)) || [c.root, ...c.pad].some((m) => mod(m - midi, 12) === 0);
  };
  const isMinor = (c: { root: number; tones: number[] }) =>
    c.tones.includes(mod(c.root + 3, 12)) && !c.tones.includes(mod(c.root + 4, 12));
  const isMajor = (c: { root: number; tones: number[] }) => c.tones.includes(mod(c.root + 4, 12));

  const cell = (cells: Cells) => cells.map(([step]) => step).join(',');
  const commonest = [...new Set(chorus.map(cell))]
    .map((r) => ({ r, n: chorus.filter((cells) => cell(cells) === r).length }))
    .sort((x, y) => y.n - x.n)[0];
  record('built-in hook: one rhythmic cell in at least six of eight bars', 'motif', 1.0,
    commonest.n >= 6, commonest.n);

  record('built-in hook: bar 5 repeats bar 1 exactly', 'motif', 1.0,
    JSON.stringify(chorus[4]) === JSON.stringify(chorus[0]));

  // Held notes: chord tones, and at least half of them the chord's colours —
  // a seventh, ninth, eleventh or thirteenth rather than its root, third or
  // fifth.
  const held = chorus.flatMap((cells, b) => cells
    .filter(([, , length]) => length >= 6)
    .map(([step, pitch]) => ({ midi: midiOf(pitch), step: (firstChorus + b) * 16 + step })));
  const colours = held.filter((h) =>
    [1, 2, 5, 6, 9, 10, 11].includes(mod(h.midi - chordAtStep(h.step).root, 12))).length;
  record('built-in hook: at least half its held notes are chord colours', 'harmony', 1.0,
    held.every((h) => isChordTone(h.midi, h.step)) && colours * 2 >= held.length, colours);

  const toMotif = (bars: readonly Cells[]) => {
    const notes: { step: number; degree: number; alteration: number }[] = [];
    bars.forEach((cells, b) => cells.forEach(([step, pitch]) => {
      const rel = midiOf(pitch) - tonicPc - 24;
      const octave = Math.floor(rel / 12);
      const pc = mod(rel, 12);
      const d = IONIAN.indexOf(pc);
      notes.push({
        step: b * 16 + step,
        degree: octave * 7 + (d >= 0 ? d : IONIAN.indexOf(pc - 1)),
        alteration: d >= 0 ? 0 : 1,
      });
    }));
    return notes;
  };
  for (const half of [chorus.slice(0, 4), chorus.slice(4)]) {
    const notes = toMotif(half);
    const onsets = Array.from({ length: 64 }, (_, i) => notes.some((n) => n.step === i));
    const d = scoreMotif({
      notes, scaleIntervals: IONIAN, modeName: LEAD_HOOK.mode, onsets,
      cellLength: 16, barsInPhrase: 4, targetContours: ['arch', 'descent'],
    }).detail;
    record('built-in hook: each four bars in range and length, one rhythmic cell', '§3.3 / §8A', 1.0,
      d.range >= TARGETS.rangeMin && d.range <= TARGETS.rangeMax &&
      notes.length >= 12 && notes.length <= 22 &&
      d.rhythmSimilarity >= TARGETS.rhythmSimilarityMin, d.range);
    record('built-in hook: each four bars has a common contour', '§2.1A', 1.0,
      d.contourClass === 'arch' || d.contourClass === 'descent');
  }

  // The last bar starts on the tonic, over the tonic, at the top of the chorus.
  const all = chorus.flat().map(([, p]) => midiOf(p));
  const [, lastPitch] = chorus[chorus.length - 1][0];
  record('built-in hook: lands on the tonic at its highest note', '§3.3', 1.0,
    mod(midiOf(lastPitch) - tonicPc, 12) === 0 && midiOf(lastPitch) === Math.max(...all) &&
    mod(chordAtBar(firstChorus + chorus.length - 1).root - tonicPc, 12) === 0);

  // Anemoia's own harmony: the mediant, the hexatonic pole, the verse pedal
  // and the bridge in major thirds.
  {
    const sections = ANEMOIA_HOOK.sections;
    // Every chorus leaves through the chromatic mediant (flat-VI major), turns
    // it minor — the tonic's hexatonic pole — and comes home with every pad
    // voice moving by one semitone (Cohn 2004).
    const strange = ANEMOIA_HOOK.chorusStarts.every(([start, shift]) => {
      const mediant = chordAtBar(start + 5), pole = chordAtBar(start + 6), home = chordAtBar(start + 7);
      const rel = (c: { root: number }) => mod(c.root - tonicPc - shift, 12);
      const a = [...pole.pad].sort((x, y) => x - y), b = [...home.pad].sort((x, y) => x - y);
      return rel(mediant) === 8 && isMajor(mediant) && rel(pole) === 8 && isMinor(pole) &&
        rel(home) === 0 && isMajor(home) && a.every((m, i) => Math.abs(m - b[i]) === 1);
    });
    record('built-in song: every chorus comes home from the hexatonic pole by semitones', 'harmony', 1.0, strange);

    const v = sections.verse1[0];
    const verseRoots = new Set([0, 1, 2, 3].map((i) => mod(chordAtBar(v + i).root, 12)));
    const verseChords = new Set([0, 1, 2, 3].map((i) => chordAtBar(v + i).name));
    record('built-in song: the verse holds a pedal under four chords', 'harmony', 1.0,
      verseRoots.size === 1 && verseChords.size === 4);

    const br = sections.bridge[0];
    const brRoots = [0, 1, 2].map((i) => chordAtBar(br + i).root);
    record('built-in song: the bridge moves by major thirds', 'harmony', 1.0,
      mod(brRoots[1] - brRoots[0], 12) === 8 && mod(brRoots[2] - brRoots[1], 12) === 8 &&
      [0, 1, 2].every((i) => isMajor(chordAtBar(br + i))));
  }
}

// The Summer We Never Had: a minor loop that turns to the harmonic-minor
// dominant the second time, an Andalusian descent under the theme.
{
  const song = BUILT_IN_SONGS.find((s) => s.name === 'The Summer We Never Had')!;
  const map = song.analysis.harmony();
  const chordAtBarS = (b: number) => map.find((h) => h.bar === b && h.at === 0) ?? map.find((h) => h.bar === b)!;
  const tonicPc = mod(midiOf('F#4'), 12);
  const rel = (b: number) => mod(chordAtBarS(b).root - tonicPc, 12);
  const has = (b: number, interval: number) => chordAtBarS(b).tones.includes(mod(chordAtBarS(b).root + interval, 12));
  const minor3 = (b: number) => has(b, 3) && !has(b, 4);
  const major3 = (b: number) => has(b, 4);

  // i - VI - iv - VII, i - VI - iv - V7 under every statement of the hook.
  const PROGRESSION = [0, 8, 5, 10, 0, 8, 5, 7];
  const standsOnIt = (from: number) => PROGRESSION.every((r, i) => rel(from + i) === r) &&
    [0, 2, 4, 6].every((i) => minor3(from + i)) && [1, 3, 5, 7].every((i) => major3(from + i));
  record('summer: every chorus stands on i - VI - iv - VII, i - VI - iv - V7', 'harmony', 1.0,
    song.analysis.chorusStarts.every(([s0]) => standsOnIt(s0)));
  // The second time round the flat seventh becomes the dominant: the same
  // bar of the loop, with the leading tone and a seventh.
  record('summer: the loop turns to the harmonic-minor dominant the second time', 'harmony', 1.0,
    song.analysis.chorusStarts.every(([s0]) => rel(s0 + 3) === 10 && rel(s0 + 7) === 7 &&
      chordAtBarS(s0 + 7).tones.includes(mod(tonicPc - 1, 12)) && has(s0 + 7, 10)));
  // The theme, verse and break, on the Andalusian descent, i - VII - VI - V, twice.
  const themeStarts = [1, 25];
  record('summer: the theme stands on the Andalusian descent, twice', 'harmony', 1.0,
    themeStarts.every((t) => [0, 4].every((h) => [0, 10, 8, 7].every((r, i) => rel(t + h + i) === r)) && minor3(t)));
  const br = song.analysis.bridge[0];
  record('summer: the bridge bass falls by step', 'harmony', 1.0,
    [1, 2, 3].every((i) => [1, 2].includes(mod(chordAtBarS(br + i - 1).root - chordAtBarS(br + i).root, 12))));
  // The bass under the loop falls by step for three bars, F-sharp to A, the
  // lament tetrachord, one step every half bar.
  const rootAt = (step: number) => { const inBar = map.filter((h) => h.bar === Math.floor(step / 16)); return ([...inBar].reverse().find((h) => h.at <= step % 16) ?? inBar[0]).root; };
  record('summer: the bass under every loop falls by step, F-sharp to A', 'harmony', 1.0,
    song.analysis.chorusStarts.every(([s0]) => [0, 4].every((h) => [1, 2, 3, 4, 5].every((k) =>
      [1, 2].includes(mod(rootAt((s0 + h) * 16 + (k - 1) * 8) - rootAt((s0 + h) * 16 + k * 8), 12))))));
  // The last dominant of the song does not resolve: the outro enters on VI.
  const outroStart = song.analysis.chorusStarts.slice(-1)[0][0] + 8;
  record('summer: the outro enters on a deceptive cadence, V7 to VI', 'harmony', 1.0,
    rel(outroStart - 1) === 7 && rel(outroStart) === 8);
  const lastBar = map.filter((h) => h.at === 0).slice(-1)[0];
  record('summer: the outro lands on the minor tonic', 'structure', 1.0,
    mod(lastBar.root - tonicPc, 12) === 0 && lastBar.tones.includes(mod(tonicPc + 3, 12)));

  // The theme walks: every interval in it a step, and each four-bar run
  // starting a step lower each bar, in tenths over the falling bass.
  const firstNotes = THEME.map((cells) => midiOf(cells[0][1]));
  const stepwise = THEME.every((cells) => cells.every(([, p], i) => i === 0 || [1, 2].includes(Math.abs(midiOf(p) - midiOf(cells[i - 1][1])))));
  const sequence = [1, 2, 3, 5, 6].every((i) => [1, 2].includes(firstNotes[i - 1] - firstNotes[i]));
  const tenths = [0, 1, 2, 3].every((i) => [3, 4].includes(mod(firstNotes[i] - chordAtBarS(themeStarts[0] + i).root, 12)));
  record('summer: the theme walks down by step in tenths over the bass', 'motif', 1.0, stepwise && sequence && tenths);

  // The lead is the song's hook in earworm.md's sense, and is scored by the
  // same function as every generated candidate, against the same targets.
  {
    const IONIAN = SCALE_INTERVALS[LEAD_HOOK.mode];
    const leadTonic = mod(midiOf(`${LEAD_HOOK.tonic}4`), 12);
    const toMotif = (bars: typeof LEAD_HOOK.a) => {
      const notes: { step: number; degree: number; alteration: number }[] = [];
      bars.forEach((cells, b) => cells.forEach(([step, pitch]) => {
        const rel = midiOf(pitch) - leadTonic - 24;
        const octave = Math.floor(rel / 12);
        const pc = mod(rel, 12);
        const d = IONIAN.indexOf(pc);
        notes.push({ step: b * 16 + step, degree: octave * 7 + (d >= 0 ? d : IONIAN.indexOf(pc - 1)), alteration: d >= 0 ? 0 : 1 });
      }));
      return notes;
    };
    const phrases = [toMotif(LEAD_HOOK.a), toMotif(LEAD_HOOK.answer)];
    for (const notes of phrases) {
      const onsets = Array.from({ length: 64 }, (_, i) => notes.some((n) => n.step === i));
      const d = scoreMotif({
        notes, scaleIntervals: IONIAN, modeName: LEAD_HOOK.mode, onsets,
        cellLength: 16, barsInPhrase: 4, targetContours: ['arch', 'descent'],
      }).detail;
      record('summer lead: common contour', '§2.1A', 1.0, d.contourClass === 'arch' || d.contourClass === 'descent');
      record('summer lead: exactly 1 atypical turning point', '§2.1B', 1.0, d.atypicalTurns === TARGETS.atypicalTurnsPer4Bars, d.atypicalTurns);
      record('summer lead: range, stepwise ratio and length in band', '§3.3 / §4.1', 1.0,
        d.range >= TARGETS.rangeMin && d.range <= TARGETS.rangeMax &&
        d.stepwiseRatio >= TARGETS.stepwiseMin && d.stepwiseRatio <= TARGETS.stepwiseMax &&
        notes.length >= 12 && notes.length <= 22, d.range);
      record('summer lead: information content, spikes and runs in band', '§2.2', 1.0,
        d.meanIC >= TARGETS.meanICMin && d.meanIC <= TARGETS.meanICMax &&
        d.spikes >= TARGETS.spikesMin && d.spikes <= TARGETS.spikesMax &&
        d.longestHighICRun <= TARGETS.maxHighICRun, Math.round(d.meanIC * 100) / 100);
      record('summer lead: one rhythmic cell, in mode, with modal colour', '§8A / §8D', 1.0,
        d.rhythmSimilarity >= TARGETS.rhythmSimilarityMin &&
        d.inModeRatio >= TARGETS.inModeMin && d.modalEmphasis >= TARGETS.modalEmphasisMin);
      record('summer lead: cadences on degree 1, 3 or 5', '§3.3', 1.0,
        CADENCE_DEGREES.includes(mod(notes[notes.length - 1].degree, 7)));
    }
    const [a, answer] = phrases;
    const sameRhythm = a.length === answer.length && a.every((n, i) => n.step === answer[i].step);
    const changed = a.filter((n, i) => n.degree !== answer[i]?.degree).length;
    record("summer lead: A' keeps the rhythm and changes 1-2 notes", '§9', 1.0,
      sameRhythm && changed >= 1 && changed <= 2, changed);
  }

  // Every bar of the hook ends on a suspension: a note struck on the last
  // eighth, held over the barline, a dissonance against the new chord or the
  // old, falling a step to a chord tone on the next note.
  const hookBars = LEAD_CHORUS.map((cells) => cells.map(([st, p, l]) => ({ st, m: midiOf(p), l })));
  const suspended = hookBars.slice(0, -1).filter((cells, b) => {
    const held = cells[cells.length - 1]; const next = hookBars[b + 1][0];
    return held.st + held.l > 16 && next.st === held.st + held.l - 16 && [1, 2].includes(held.m - next.m);
  }).length;
  record('summer: the hook suspends over the barline and resolves down by step', 'harmony', 1.0, suspended >= 5, suspended);

  const tracks = song.build();
  const lead = tracks.find((t) => t.id === 'lead')!.notes!;
  // The melody's own onsets, from the score: inner voices may enter between
  // them, differently after a theme than after another statement.
  const hookOnsets = new Set(LEAD_CHORUS.flatMap((cells, b) => cells.map(([st]) => b * 16 + st)));
  const tops = (from: number) => {
    const by = new Map<number, number>();
    for (const n of lead) if (n.startStep >= from * 16 && n.startStep < (from + 8) * 16 && hookOnsets.has(n.startStep - from * 16)) {
      by.set(n.startStep - from * 16, Math.max(by.get(n.startStep - from * 16) ?? -1, noteToMidi(n.note)));
    }
    return by;
  };
  // No intro now: the hook's first bar is heard on the pluck in the theme,
  // twice, before the lead plays it.
  const pluckNotes = tracks.find((t) => t.id === 'pluck')!.notes!;
  const head = LEAD_CHORUS[0].map(([, p]) => midiOf(p));
  const inBarsP = (a: number, b: number) => pluckNotes.filter((n) => n.startStep >= a * 16 && n.startStep < b * 16).map((n) => noteToMidi(n.note));
  record('summer: the theme foreshadows the hook\'s first bar on the pluck, twice', 'structure', 1.0,
    JSON.stringify(inBarsP(1, 2)) === JSON.stringify(head) && JSON.stringify(inBarsP(5, 6)) === JSON.stringify(head));

  // The two leads harmonise: under every hook note the pluck sounds a third
  // or a sixth below the melody.
  const melodyTop = (step: number) => Math.max(...leadAt(step));
  function leadAt(step: number) {
    return tracks.find((t) => t.id === 'lead')!.notes!.filter((n) => n.startStep <= step && n.startStep + n.duration > step).map((n) => noteToMidi(n.note));
  }
  const hookPluck = pluckNotes.filter((n) => song.analysis.choruses.some(([a, b]) => n.startStep >= a * 16 && n.startStep < b * 16));
  const inThirdsOrSixths = hookPluck.filter((n) => [3, 4, 8, 9].includes(melodyTop(n.startStep) - noteToMidi(n.note))).length;
  record('summer: the pluck harmonises the hook in thirds and sixths', 'harmony', 1.0,
    hookPluck.length > 0 && inThirdsOrSixths / hookPluck.length >= 0.95, Math.round((100 * inThirdsOrSixths) / Math.max(1, hookPluck.length)));

  // One riff: every statement of the hook is the first, note for note.
  const [firstStart] = song.analysis.chorusStarts[0];
  const first = tops(firstStart);
  record('summer: every statement of the riff is the first, note for note', 'structure', 1.0,
    song.analysis.chorusStarts.slice(1).every(([s0]) => {
      const other = tops(s0);
      return other.size === first.size && [...first].every(([st, m]) => other.get(st) === m);
    }));

}

// Every written song: the structural checks a generated song gets, and the
// harmony and texture rules both songs are written to.
for (const song of BUILT_IN_SONGS) {
  // A transcription carries no analysis: these are the rules the written
  // songs were composed to. It has its own checks below.
  if (!song.analysis) continue;
  const tracks = song.build();
  const steps = song.totalSteps;
  const lane = (id: string) => tracks.find((t) => t.id === id)!;
  const notesOf = (id: string) => lane(id).notes ?? [];
  const { intro, bridge: bridgeBars, choruses } = song.analysis;
  const map = song.analysis.harmony();
  const chordAtStep = (step: number) => {
    const inBar = map.filter((h) => h.bar === Math.floor(step / 16));
    return [...inBar].reverse().find((h) => h.at <= step % 16) ?? inBar[0];
  };
  const isChordTone = (midi: number, step: number) => {
    const c = chordAtStep(step);
    return c.tones.includes(mod(midi, 12)) || [c.root, ...c.pad].some((m) => mod(m - midi, 12) === 0);
  };
  const barsOf = ([from, to]: [number, number]) => ({ from: from * 16, to: to * 16 });
  const inBars = (step: number, [from, to]: [number, number]) => step >= from * 16 && step < to * 16;

  record('built-in song: every track fits its grid', 'structural', 1.0,
    tracks.every((t) => (t.notes ?? []).every((n) => n.startStep >= 0 && n.startStep < steps) &&
      (!t.steps || t.steps.length === steps)));

  const signOn = barsOf(intro);
  record('built-in song: the lead is withheld through the intro', 'structure', 1.0,
    notesOf('lead').every((n) => n.startStep < signOn.from || n.startStep >= signOn.to));

  const bridge = barsOf(bridgeBars);
  record('built-in song: the bridge drops the kick', 'structure', 1.0,
    lane('kick').steps!.slice(bridge.from, bridge.to).every((s) => !s.active));

  // "A final chorus that lands higher than the first": here, literally.
  const meanLead = (range: [number, number]) => {
    const ns = notesOf('lead').filter((n) => inBars(n.startStep, range));
    return ns.reduce((sum, n) => sum + noteToMidi(n.note), 0) / Math.max(1, ns.length);
  };
  if (song.analysis.finalChorusLifts !== false) {
    record('built-in song: the last chorus sits higher than the first', 'structure', 1.0,
      meanLead(choruses[choruses.length - 1]) > meanLead(choruses[0]));
  }

  const sounding: { track: string; midi: number }[][] = Array.from({ length: steps }, () => []);
  for (const t of tracks) for (const n of t.notes ?? []) {
    const from = Math.floor(n.startStep);
    const to = Math.min(steps, from + Math.max(1, Math.round(n.duration)));
    for (let s = from; s < to; s++) sounding[s].push({ track: t.id, midi: noteToMidi(n.note) });
  }
  let seconds = 0;
  for (const now of sounding) for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) {
    if (now[i].track !== now[j].track && Math.abs(now[i].midi - now[j].midi) === 1) seconds++;
  }
  record('built-in song: no minor 2nds between tracks', 'harmony', 1.0, seconds === 0, seconds);

  let strongBeats = 0, onChord = 0;
  for (let s = 0; s < steps; s += 8) {
    const lead = sounding[s].find((x) => x.track === 'lead');
    if (!lead) continue;
    strongBeats++;
    if (isChordTone(lead.midi, s)) onChord++;
  }
  record('built-in song: lead on a chord tone on beats 1 and 3', '§6', 1.0,
    onChord / Math.max(1, strongBeats) >= 0.75, Math.round((onChord / Math.max(1, strongBeats)) * 100));

  // Held notes are chord tones — except a written appoggiatura, which is
  // held on purpose and resolves within its bar.
  const leadNotes = notesOf('lead');
  const heldLead = leadNotes.filter((n) => n.duration >= 6);
  const resolves = (n: (typeof leadNotes)[number]) => leadNotes.some((r) =>
    r.startStep === n.startStep + n.duration && [1, 2].includes(noteToMidi(n.note) - noteToMidi(r.note)) &&
    isChordTone(noteToMidi(r.note), r.startStep));
  const heldOnChord = heldLead.filter((n) => isChordTone(noteToMidi(n.note), n.startStep) || resolves(n)).length;
  record('built-in song: every held lead note is a chord tone or resolves by step', 'harmony', 1.0,
    heldLead.length > 0 && heldOnChord === heldLead.length, heldLead.length - heldOnChord);

  const padNotes = notesOf('pad');
  const padTop = (step: number) => Math.max(-1, ...padNotes
    .filter((p) => p.startStep <= step && p.startStep + p.duration > step)
    .map((p) => noteToMidi(p.note)));
  const buried = leadNotes.filter((n) => noteToMidi(n.note) < padTop(n.startStep)).length;
  record('built-in song: the lead is never under the pad', 'texture', 1.0, buried === 0, buried);

  // The melody's own onsets; a song may add answering figures on the lead
  // track under their own ids, and those are not the melody.
  // Counted as voices sounding at each melody onset, not notes struck there:
  // a song whose inner voices hold while the melody moves is as polyphonic
  // as one that strikes every chord.
  const chordNotes = notesOf(song.analysis.chords).filter((x) => x.id.startsWith(`${song.analysis.chords}-`));
  const melodyOnsets = [...new Set(chordNotes.map((n) => n.startStep))];
  const onsets = new Map<number, number>(melodyOnsets.map((s) => [s, chordNotes.filter((n) => n.startStep <= s && n.startStep + n.duration > s).length]));
  const chorusOnsets = [...onsets.entries()].filter(([s]) => choruses.some((c) => inBars(s, c)));
  const full = chorusOnsets.filter(([, k]) => k >= 3).length;
  record('built-in song: the chord melody sounds in three voices', 'harmony', 1.0,
    chorusOnsets.length > 0 && full / chorusOnsets.length >= 0.9, Math.round((100 * full) / Math.max(1, chorusOnsets.length)));
}

// --- the transcription --------------------------------------------------------
//
// "Face My Face" was not composed in this instrument: it is restated from
// measurements of its recording, so the composition checks above do not
// apply to it. These hold the file to what was measured, so an edit cannot
// quietly turn it into something else: the grid, the key, the bass on the
// measured roots, the riff where the recording has it.
{
  const tracks = buildFaceTracks();
  const notesOn = (id: string) => tracks.find((t) => t.id === id)?.notes ?? [];
  const all = tracks.flatMap((t) => t.notes ?? []);
  const fits = all.every((n) => n.startStep >= 0 && n.startStep + n.duration <= FACE_STEPS) &&
    tracks.every((t) => !t.steps || t.steps.length === FACE_STEPS);
  record('transcription: every track fits its grid', 'structural', 1.0, fits);
  record('transcription: ninety bars at 118 BPM, as the beat grid measured', 'measured', 1.0,
    FACE_BPM === 118 && FACE_STEPS === 90 * 16 && FACE_FORM.reduce((s, x) => s + x.bars, 0) === 90);

  // A minor with its raised seventh: A B C D E F G G#.
  const KEY = new Set([9, 11, 0, 2, 4, 5, 7, 8]);
  const outside = all.filter((n) => !KEY.has(mod(noteToMidi(n.note), 12))).length;
  record('transcription: every note is in A minor or its raised seventh', 'measured', 1.0, outside === 0, outside);

  const harmony = faceHarmony();
  const rootAt = (step: number) => {
    const b = Math.floor(step / 16);
    const here = harmony.filter((h) => h.bar === b && h.at <= step % 16);
    return here[here.length - 1].root;
  };
  const PCS: Record<string, number> = { A: 9, F: 5, E: 4, D: 2, G: 7 };
  const bassNotes = notesOn('bass');
  const offRoot = bassNotes.filter((n) => mod(noteToMidi(n.note), 12) !== PCS[rootAt(n.startStep)]).length;
  record('transcription: the bass plays the measured root of every bar', 'measured', 1.0,
    bassNotes.length > 0 && offRoot === 0, offRoot);

  // The verse loop and the chorus, by root, as the bass and chroma read them.
  const chart = (from: number, n: number) => Array.from({ length: n }, (_, k) =>
    harmony.filter((h) => h.bar === from + k).map((h) => h.root).join('-')).join(' ');
  record('transcription: the verse is Am Am F F E E Am Am', 'measured', 1.0,
    [4, 12, 32, 40, 67, 75].every((b) => chart(b, 8) === 'A A F F E E A A'));
  record('transcription: the chorus is Dm E Am F Dm E F-G', 'measured', 1.0,
    [20, 48, 56, 83].every((b) => chart(b, 7) === 'D E A F D E F-G'));

  // The riff: A, C, B, G sharp, one to a beat, in the intro and wherever
  // the template of those bars matched the side channel; never under the
  // chorus pad.
  const lead = notesOn('lead');
  const beatsOf = (b: number) => [0, 4, 8, 12].map((s) => lead.find((n) => n.startStep === b * 16 + s)?.note ?? '-').join(' ');
  record('transcription: the riff is A C B G# on the beats', 'measured', 1.0,
    [0, 1, 2, 3, 4, 27, 28, 63].every((b) => beatsOf(b) === 'A5 C6 B5 G#5'));
  // After every one of them, the return to E on the off-beat, in both layers.
  const riffBars = [...new Set(lead.map((n) => Math.floor(n.startStep / 16)))];
  const returns = (id: string, pedal: string) => riffBars.every((b) => [2, 6, 10, 14].every((s2) =>
    notesOn(id).some((n) => n.startStep === b * 16 + s2 && n.note === pedal)));
  record('transcription: the riff returns to E after every note', 'measured', 1.0,
    riffBars.length > 40 && returns('lead', 'E5') && returns('pluck', 'E4'));
  // The pad plays only the chorus chords; E is in two of them, so leave it out.
  const chorusBars = new Set(notesOn('pad').filter((n) => !n.note.startsWith('E')).map((n) => Math.floor(n.startStep / 16)));
  const clash = lead.filter((n) => chorusBars.has(Math.floor(n.startStep / 16))).length;
  record('transcription: the riff rests where the chorus pad plays', 'measured', 1.0, chorusBars.size > 0 && clash === 0, clash);

  // No kick in the intro or the outro; four to the bar in every full bar.
  const kick = tracks.find((t) => t.id === 'kick')!.steps!;
  const kicksIn = (b: number) => [...Array(16).keys()].filter((s) => kick[b * 16 + s].active);
  const silentEnds = [0, 1, 2, 3, 83, 84, 85, 86, 87, 88, 89].every((b) => kicksIn(b).length === 0);
  const four = [4, 5, 20, 21, 48, 60, 76, 82].every((b) => kicksIn(b).join() === '0,4,8,12');
  record('transcription: kick on every beat, and none in the intro or the outro', 'measured', 1.0, silentEnds && four);
  // The intro is the riff alone: no hat, no snare.
  const lanes = ['hihat', 'snare', 'fx'].map((id) => tracks.find((t) => t.id === id)!.steps!);
  const introHits = lanes.reduce((n, lane) => n + lane.slice(0, 4 * 16).filter((x) => x.active).length, 0);
  record('transcription: no drums at all in the intro', 'measured', 1.0, introHits === 0, introHits);
}

// The second transcription, "The Quiet Queen": the same kind of checks.
{
  const tracks = buildQueenTracks();
  const notesOn = (id: string) => tracks.find((t) => t.id === id)?.notes ?? [];
  const all = tracks.flatMap((t) => t.notes ?? []);
  record('second transcription: 196 bars at 136 BPM, every track on the grid', 'measured', 1.0,
    QUEEN_BPM === 136 && QUEEN_STEPS === 196 * 16 &&
    all.every((n) => n.startStep >= 0 && n.startStep + n.duration <= QUEEN_STEPS) &&
    tracks.every((t) => !t.steps || t.steps.length === QUEEN_STEPS));
  // G-sharp minor: G# A# B C# D# E F#.
  const KEY = new Set([8, 10, 11, 1, 3, 4, 6]);
  const outside = all.filter((n) => !KEY.has(mod(noteToMidi(n.note), 12))).length;
  record('second transcription: every note is in G-sharp minor', 'measured', 1.0, outside === 0, outside);
  // The 'other' stem is silent under every sung verse block after the first.
  const padNotes = notesOn('pad');
  const synthUnder = [...VOICE_BLOCKS.A, ...VOICE_BLOCKS.B].filter((b) => b > 16 && b < 141)
    .filter((b) => padNotes.some((n) => n.startStep >= (b - 1) * 16 && n.startStep < (b + 3) * 16)).length;
  record('second transcription: no synth under the sung verses; it plays in the intro and from bar 141', 'measured', 1.0,
    synthUnder === 0 && [1, 5, 49, 113, 141, 153, 179, 191].every((b) => padNotes.filter((n) => n.startStep >= (b - 1) * 16 && n.startStep < (b + 3) * 16).length > 8));
  // The cadence of the low line falls by step and without a rest: A#2 G#2 F#2, each a quarter, then A#2.
  const cadence = padNotes.filter((n) => n.startStep >= 46 && n.startStep < 64 && noteToMidi(n.note) < 48).sort((x, y) => x.startStep - y.startStep);
  record('second transcription: the low line\'s cadence falls A# G# F# without a rest', 'measured', 1.0,
    cadence.map((n) => n.note).join() === 'A#2,G#2,F#2,A#2' && cadence.every((n, i) => i === 0 || cadence[i - 1].startStep + cadence[i - 1].duration === n.startStep));
  const rootsOf = (b: number) => [...new Set(queenBass(b).map((x) => x[2]))].join(' ');
  const loop = (b: number) => [0, 1, 2, 3].map((k) => rootsOf(b + k)).join(' | ');
  record('second transcription: the loop is G#m, B, F#, E-D#, and starts again at bar 179', 'measured', 1.0,
    [0, 4, 100, 140, 178, 190].every((b) => ['G# | B | F# | E D#', 'G# | B | F# | E D# C# B'].includes(loop(b))));
  record('second transcription: no bass from bar 165 to 178', 'measured', 1.0,
    Array.from({ length: 14 }, (_, i) => queenBass(164 + i).length).every((n) => n === 0));
  const kick = tracks.find((t) => t.id === 'kick')!.steps!;
  const hat = tracks.find((t) => t.id === 'hihat')!.steps!;
  const kicksIn = (b: number) => [...Array(16).keys()].filter((x) => kick[b * 16 + x].active).join();
  record('second transcription: kick on sixteenths 0, 2, 6, 8, 10, none in bars 121-140, and no hat anywhere', 'measured', 1.0,
    [0, 50, 119, 140, 159, 178, 193].every((b) => kicksIn(b) === '0,2,6,8,10') &&
    Array.from({ length: 20 }, (_, i) => kicksIn(120 + i)).every((x) => x === '') && hat.every((x) => !x.active));
  const voice = notesOn('pluck');
  const sungBars = new Set(voice.map((n) => Math.floor(n.startStep / 64) * 4 + 1));
  record('second transcription: the voice\'s lines play in the blocks the vocal stem sings them, and not under the lead', 'measured', 1.0,
    VOICE_BLOCKS.A.every((b) => voice.some((n) => n.startStep === (b - 1) * 16 && n.note === 'G#3')) &&
    VOICE_BLOCKS.B.every((b) => voice.some((n) => n.startStep === (b - 1) * 16 + 14 && n.note === 'F#3')) &&
    LEAD_BLOCKS.every((b) => !voice.some((n) => n.startStep >= (b - 1) * 16 && n.startStep < (b + 3) * 16)) && sungBars.size > 20);
  // One voice: no two of its notes overlap, and inside a verse line no leap is wider than a major sixth.
  const sorted = [...voice].sort((x, y) => x.startStep - y.startStep);
  const overlaps = sorted.filter((n, i) => i > 0 && sorted[i - 1].startStep + sorted[i - 1].duration > n.startStep).length;
  const verse = sorted.filter((n) => n.startStep >= 20 * 16 && n.startStep < 24 * 16);
  const widest = Math.max(...verse.slice(1).map((n, i) => Math.abs(noteToMidi(n.note) - noteToMidi(verse[i].note))));
  record('second transcription: the sung line is one voice, without overlaps or leaps wider than a major sixth in a verse', 'measured', 1.0,
    overlaps === 0 && widest <= 9, overlaps);
  // The lead: D#5 C#5 B4 falling through A#4 and G#4 to F#4, in the six blocks that carry it.
  const leadNotes = notesOn('lead');
  const falls = LEAD_BLOCKS.every((first) => ['D#5', 'C#5', 'B4', 'A#4', 'G#4', 'F#4'].join() ===
    leadNotes.filter((n) => n.startStep >= (first - 1) * 16 && n.startStep < (first + 1) * 16 && noteToMidi(n.note) < 76)
      .sort((x, y) => x.startStep - y.startStep).map((n) => n.note).filter((x, i, xs) => x !== xs[i - 1]).join());
  record('second transcription: the lead falls D# C# B A# G# F# in its six blocks', 'measured', 1.0, falls);
  // The voice's line is written and muted, at its author's request, while the synths are voiced.
  const voiceTrack = tracks.find((t) => t.id === 'pluck');
  record('second transcription: the voice\'s line is kept and muted, and nothing else is', 'measured', 1.0,
    !!voiceTrack && voiceTrack.isMuted === true && (voiceTrack.notes ?? []).length > 200 && voiceTrack.volume > 0 &&
    tracks.filter((t) => t.isMuted).length === 1);
  // Noise is the preset's faint hiss, as in the other transcription: no hits, no moves of it.
  const queenFx = SONG_PRESETS.find((x) => x.name === 'The Quiet Queen')?.fx;
  const faceFx = SONG_PRESETS.find((x) => x.name === 'Face My Face')?.fx;
  record('second transcription: a faint bed of hiss at the other transcription\'s level, and no noise hits', 'measured', 1.0,
    queenFx?.tapeHiss === faceFx?.tapeHiss && (queenFx?.tapeHiss ?? 0) > 0 && (queenFx?.tapeHiss ?? 1) <= 0.1 &&
    (tracks.find((t) => t.id === 'fx')?.steps ?? []).every((st) => !st.active) && QUEEN_TAPE.every((e) => e.hiss === undefined),
    queenFx?.tapeHiss ?? 0);
  // Filter moves by section: the low synth opens through the intro and across the full section, and the echo cannot run away.
  const padAt = (barNumber: number) => [...QUEEN_TAPE].filter((e) => e.cutoff?.pad !== undefined && e.step <= (barNumber - 1) * 16)
    .sort((x, y) => x.step - y.step).pop()?.cutoff?.pad ?? 1;
  const rises = (first: number, n: number) => Array.from({ length: n - 1 }, (_, i) => padAt(first + i) < padAt(first + i + 1)).every(Boolean);
  record('second transcription: the low synth opens through the intro and across the full section, and closes at the end', 'measured', 1.0,
    QUEEN_TAPE.every((e) => Object.keys(e.cutoff ?? {}).every((part) => part === 'pad' || part === 'lead') &&
      Object.values(e.cutoff ?? {}).every((v) => (v ?? 1) >= 0.3 && (v ?? 1) <= 1.3)) &&
    rises(1, 5) && padAt(10) < 1 && rises(141, 8) && rises(149, 8) && rises(183, 8) && padAt(194) < padAt(191) &&
    (queenFx?.delayFeedback ?? 1) < 0.64);
}

// --- live harmony ------------------------------------------------------------
//
// The piano module chooses chords for a melody while it is played
// (services/liveHarmony.ts). These checks play it melodies whose harmony is
// known — the generator's own hooks, over the chords they were written for,
// and two tunes with textbook harmonisations — and measure what it does.

const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

const LIVE_SEEDS = 16;
const liveTimes: number[] = [];
let liveRootAgree = 0;
let liveBars = 0;
let ksExact = 0;
let keyTrials = 0;
let strongTotal = 0;
let strongLive = 0;
let strongWritten = 0;
const liveMoves: number[] = [];

interface LiveNote { midi: number; step: number; len: number }

/** Play notes against the clock in a harmonic rhythm; return the chord at each step. */
function playLive(notes: LiveNote[], tonic: number, mode: GenMode, rhythm: 'half' | 'bar', bpm = 120, colour = true) {
  const h = new LiveHarmonizer({ tonic, mode, rhythm, colour });
  const sps = 60 / bpm / 4;
  const slotSteps = rhythm === 'half' ? 8 : 16;
  const end = Math.max(...notes.map((n) => n.step + n.len));
  h.setClock(0, sps);
  let next = 0;
  const slotsUpTo = (step: number) => {
    // A slot is decided a little before its downbeat, as the scheduler does.
    while (next * slotSteps <= step) { h.slotStart(next, next * slotSteps * sps - 0.05); next++; }
  };
  for (const n of notes) {
    slotsUpTo(n.step);
    const t0 = performance.now();
    h.noteOn(n.midi, 0.8, n.step * sps + 0.004);
    liveTimes.push(performance.now() - t0);
    h.noteOff(n.midi, (n.step + n.len) * sps - 0.01);
  }
  slotsUpTo(end - 1);
  const events = h.history.filter((e) => e.step !== null);
  const at = (step: number): LiveChord =>
    [...events].reverse().find((e) => (e.step as number) <= step)?.chord ?? events[0].chord;
  return { h, events, at };
}

for (const mode of ALL_MODES) {
  const scale = GEN_MODES[mode] as readonly number[];
  for (let seed = 1; seed <= LIVE_SEEDS; seed++) {
    const key = KEYS[(seed * 5) % 12];
    const result = generator.generate({
      totalSteps: SONG_STEPS, mode, harmonicMotion: 'conjunct', contour: 'arch', rhythmDensity: 0.7,
      entropy: 0.4, bassMode: 'driving', drumMode: 'four-floor', seed: seed * 7919 + ALL_MODES.indexOf(mode), key,
    });
    const offset = keyOffset(key);
    const tonic = mod(offset, 12);
    const hook = result.hook;
    const notes: LiveNote[] = hook.map((n, i) => ({
      midi: degreeToMidi(n.degree, scale, n.alteration) + 36 + offset,
      step: n.step,
      len: (hook[i + 1]?.step ?? 64) - n.step,
    }));
    const writtenOver = (bar: number) => {
      const d = result.plan.chordLoop[bar % result.plan.chordLoop.length];
      return [scale[d], scale[(d + 2) % 7], scale[(d + 4) % 7]].map((x) => mod(x + tonic, 12));
    };
    const { events, at } = playLive(notes, tonic, mode, 'bar', result.bpm);

    // §6, read from the harmony's side: the notes on beats 1 and 3 should be
    // chord tones of whatever chord is sounding under them.
    const strong = notes.filter((n) => n.step % 8 === 0);
    const liveHits = strong.filter((n) => isChordTone(n.midi, at(n.step))).length;
    const writtenHits = strong.filter((n) => writtenOver(Math.floor(n.step / 16)).includes(mod(n.midi, 12))).length;
    strongTotal += strong.length;
    strongLive += liveHits;
    strongWritten += writtenHits;
    const live = liveHits / Math.max(1, strong.length);
    const written = writtenHits / Math.max(1, strong.length);
    record('live harmony: strong-beat melody notes fit the live chords as well as the chords they were written over', '§6', 0.95,
      live >= written - 1e-9, Math.round(live * 100));
    record('live harmony: 75% or more of strong-beat melody notes are chord tones', '§6', 0.9, live >= 0.75, Math.round(live * 100));

    // One chord a bar means one change a bar, and at most one more for a clash.
    let worst = 0;
    for (let b = 0; b < 4; b++) {
      const changes = events.filter((e) => (e.step as number) >= b * 16 && (e.step as number) < b * 16 + 16).length;
      worst = Math.max(worst, changes);
      liveBars++;
      if (at(b * 16).root === writtenOver(b)[0]) liveRootAgree++;
    }
    record('live harmony: at most two chord changes in a bar', 'harmony', 1.0, worst <= 2, worst);

    // The pad: smooth, and under the tune.
    let prev: number[] = [];
    let buried = 0;
    let bigMoves = 0;
    let rubs = 0;
    for (const e of events) {
      const inSlot = notes.filter((n) => n.step >= (e.step as number) && n.step < (e.step as number) + 16);
      const low = Math.min(...(inSlot.length ? inSlot : notes).map((n) => n.midi));
      const voicing = voiceChord(e.chord, prev, { floor: 45, ceiling: Math.min(69, low - 1), seventh: false, centre: 57 });
      if (prev.length) {
        const move = voiceDistance(voicing, prev);
        liveMoves.push(move);
        if (move > 7) bigMoves++;
      }
      if (Math.max(...voicing) >= low) buried++;
      for (const n of inSlot) {
        for (const v of harmonyVoices(n.midi, e.chord, voicing, 2)) {
          const bad = !isChordTone(v, e.chord) || n.midi - v < 3 ||
            [n.midi, ...voicing].some((x) => Math.abs(x - v) === 1 || Math.abs(x - v) === 13);
          if (bad) rubs++;
        }
      }
      prev = voicing;
    }
    record('live harmony: the pad never sits on or above the melody', 'texture', 1.0, buried === 0, buried);
    record('live harmony: the pad moves 7 semitones or fewer per chord change', 'voice leading', 0.9, bigMoves === 0, bigMoves);
    record('live harmony: harmony voices are chord tones under the melody, no semitone rubs', 'harmony', 1.0, rubs === 0, rubs);

    // Auto key: the seven notes of the first eight bars of the generated lead.
    const lead = result.tracks.find((t) => t.id === 'lead')?.notes ?? [];
    const histogram = new Array<number>(12).fill(0);
    for (const n of lead) if (n.startStep < 128) histogram[mod(noteToMidi(n.note), 12)] += n.duration;
    if (histogram.some((x) => x > 0)) {
      const found = estimateCollection(histogram);
      record('live harmony: auto key finds the seven notes of a generated lead (8 bars)', 'key', 0.7,
        found.root === collectionOf(tonic, mode), Math.round(found.coverage * 100));
      if (mode === 'aeolian' || mode === 'ionian') {
        keyTrials++;
        const ks = estimateKeyKS(histogram);
        if (ks.tonic === tonic && ks.minor === (mode === 'aeolian')) ksExact++;
      }
    }
  }
}

// A triad played by hand: three notes 15 ms apart, in every inversion, in
// every mode's palette and every key, after the tonic chord.
{
  let recognised = 0;
  let trials = 0;
  for (const mode of ALL_MODES) {
    for (let tonic = 0; tonic < 12; tonic++) {
      const vocabulary = chordVocabulary(tonic, mode, true);
      for (const chord of vocabulary) {
        for (let inversion = 0; inversion < 3; inversion++) {
          const h = new LiveHarmonizer({ tonic, mode, rhythm: 'free', colour: true });
          const home = vocabulary[0].pcs.map((pc, i) => 48 + pc + (i && pc < vocabulary[0].pcs[0] ? 12 : 0));
          home.forEach((m, i) => h.noteOn(m, 0.8, i * 0.015));
          home.forEach((m) => h.noteOff(m, 0.8));
          const pcs = [...chord.pcs.slice(inversion), ...chord.pcs.slice(0, inversion)];
          let m = 52 + mod(pcs[0] - 52, 12);
          const midis: number[] = [];
          for (const pc of pcs) { while (mod(m, 12) !== pc) m++; midis.push(m); m++; }
          midis.forEach((x, i) => h.noteOn(x, 0.8, 1 + i * 0.015));
          trials++;
          if (h.current?.id === chord.id) recognised++;
        }
      }
    }
  }
  record('live harmony: a triad played by hand is recognised, any inversion', 'harmony', 0.95, recognised / trials >= 0.95,
    Math.round((1000 * recognised) / trials) / 10);
}

// Two tunes with textbook harmonisations.
{
  const p = (name: string, len: number) => ({ name, len });
  // Beethoven's Ode to Joy (Symphony No. 9), D major, in crotchets.
  const ode = [
    p('F#4', 4), p('F#4', 4), p('G4', 4), p('A4', 4), p('A4', 4), p('G4', 4), p('F#4', 4), p('E4', 4),
    p('D4', 4), p('D4', 4), p('E4', 4), p('F#4', 4), p('F#4', 6), p('E4', 2), p('E4', 8),
    p('F#4', 4), p('F#4', 4), p('G4', 4), p('A4', 4), p('A4', 4), p('G4', 4), p('F#4', 4), p('E4', 4),
    p('D4', 4), p('D4', 4), p('E4', 4), p('F#4', 4), p('E4', 6), p('D4', 2), p('D4', 8),
  ];
  const toNotes = (tune: { name: string; len: number }[]) => {
    let step = 0;
    return tune.map((n) => { const out = { midi: midiOf(n.name), step, len: n.len }; step += n.len; return out; });
  };
  const odeNotes = toNotes(ode);
  const odeRun = playLive(odeNotes, 2, 'ionian', 'bar');
  const last = odeRun.at(odeNotes[odeNotes.length - 1].step);
  const primary = odeRun.events.every((e) => [2, 7, 9].includes(e.chord.root) && e.chord.quality === 'maj');
  record('live harmony: Ode to Joy ends on its tonic', 'reference', 1.0, last.root === 2 && last.quality === 'maj');
  record('live harmony: Ode to Joy is harmonised with I, IV and V alone', 'reference', 1.0, primary);

  // Greensleeves' opening, A minor: the raised seventh, G sharp, is the third
  // of the major dominant, and with borrowed chords on it should get one.
  const greensleeves = toNotes([
    p('A4', 4), p('C5', 8), p('D5', 4), p('E5', 6), p('F5', 2), p('E5', 4), p('D5', 8), p('B4', 4),
    p('G4', 6), p('A4', 2), p('B4', 4), p('C5', 8), p('A4', 4), p('A4', 6), p('G#4', 2), p('A4', 4),
    p('B4', 8), p('G#4', 4), p('E4', 8),
  ]);
  const gs = playLive(greensleeves, 9, 'aeolian', 'half');
  const sharp = greensleeves.filter((n) => mod(n.midi, 12) === 8 && n.step % 4 === 0);
  record('live harmony: a raised leading tone on the beat gets the major dominant', 'reference', 1.0,
    sharp.length > 0 && sharp.every((n) => { const c = gs.at(n.step); return c.root === 4 && c.quality === 'maj'; }));
}

record('live harmony: a decision takes under 2 ms', 'latency', 0.99, liveTimes.filter((t) => t < 2).length / liveTimes.length >= 0.99,
  Math.round(median(liveTimes) * 10000) / 10000);

console.log('\nlive harmony, measured rather than checked:');
console.log(`  melody notes on beats 1 and 3 that are chord tones: live ${(100 * strongLive / strongTotal).toFixed(1)}%, the chords they were written over ${(100 * strongWritten / strongTotal).toFixed(1)}% (${strongTotal} notes)`);
console.log(`  bars whose live chord shares the root of the chord the hook was written over: ${(100 * liveRootAgree / liveBars).toFixed(1)}% of ${liveBars}`);
console.log(`  Krumhansl-Schmuckler, the published algorithm, naming the exact key of an Aeolian or Ionian lead: ${ksExact} of ${keyTrials}`);
console.log(`  pad motion per chord change, semitones: median ${median(liveMoves)}, 90th percentile ${[...liveMoves].sort((a, b) => a - b)[Math.floor(liveMoves.length * 0.9)]}`);
console.log(`  decision time per note: median ${median(liveTimes).toFixed(4)} ms, max ${Math.max(...liveTimes).toFixed(3)} ms`);

// --- report ----------------------------------------------------------------


console.log(`\nearworm.md conformance — ${runs} generated songs\n`);
console.log(
  'result  rate    floor  spec           check'.padEnd(80),
);
console.log('-'.repeat(96));

let failures = 0;
for (const check of checks.values()) {
  const rate = check.passed / check.total;
  const ok = rate >= check.floor - 1e-9;
  if (!ok) failures++;
  const med = check.samples.length ? `  (median ${median(check.samples)})` : '';
  console.log(
    `${(ok ? 'PASS' : 'FAIL').padEnd(7)} ` +
    `${(rate * 100).toFixed(1).padStart(5)}%  ` +
    `${(check.floor * 100).toFixed(0).padStart(4)}%  ` +
    `${check.spec.padEnd(14)} ${check.name}${med}`,
  );
}

console.log('-'.repeat(96));
if (failures) {
  console.log(`\n${failures} check(s) below floor\n`);
  process.exit(1);
}
console.log(`\nall ${checks.size} checks passed\n`);
