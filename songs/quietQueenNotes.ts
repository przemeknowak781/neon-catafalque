/**
 * The Quiet Queen's chords under the lead, in the full section and after the
 * return, as Basic Pitch transcribed them from the 'other' stem: voted over
 * the blocks that repeat (a cell is kept when at least half of them sound
 * it), what the bass already plays taken out, and joined into held notes
 * (--legato), because the model splits what is held. Written by
 * scripts/recording/consensus.py --ts; do not edit by hand.
 * [step within the block, pitch, length in sixteenths, velocity].
 */
export const SYNTH_UNDER_LEAD: readonly (readonly [number, string, number, number])[] = [
  [0, 'D#3', 7, 0.90], [0, 'G#3', 15, 0.97], [1, 'B3', 7, 0.77], [5, 'D#4', 2, 0.83], [13, 'B3', 2, 0.75], [15, 'F#3', 32, 0.94],
  [16, 'F#3', 31, 0.95], [18, 'B2', 12, 0.85], [24, 'B3', 2, 0.79], [28, 'D#4', 3, 1.00], [30, 'C#3', 16, 0.89], [31, 'C#4', 7, 0.89],
  [32, 'C#3', 14, 0.87], [32, 'F#3', 15, 0.97], [32, 'C#4', 6, 0.90], [41, 'C#4', 6, 0.94], [44, 'B3', 9, 0.81], [48, 'B3', 5, 0.83],
  [54, 'B2', 3, 0.81], [54, 'F#3', 9, 0.85], [60, 'D#4', 3, 0.81],
];
export const SYNTH_FULL: readonly (readonly [number, string, number, number])[] = [
  [0, 'G#3', 15, 0.86], [0, 'B3', 2, 0.75], [11, 'B3', 9, 0.79], [14, 'F#3', 33, 0.97], [16, 'F#3', 31, 0.99], [16, 'B3', 4, 0.75],
  [18, 'B2', 14, 0.96], [23, 'F#4', 2, 0.75], [25, 'B3', 3, 0.79], [29, 'F#4', 2, 0.75], [32, 'F#3', 15, 0.97], [34, 'C#4', 11, 0.76],
  [36, 'C#3', 11, 0.81], [47, 'E3', 8, 0.91], [47, 'B3', 4, 0.75], [48, 'E3', 7, 0.91], [48, 'B3', 3, 0.75], [50, 'E4', 3, 0.79],
  [58, 'B2', 2, 0.75], [58, 'D#3', 2, 0.75], [61, 'F#3', 3, 0.75],
];
export const SYNTH_RETURN: readonly (readonly [number, string, number, number])[] = [
  [0, 'D#3', 2, 0.75], [0, 'G#3', 15, 0.93], [17, 'F#3', 31, 0.88], [17, 'F#4', 2, 0.75], [19, 'B2', 12, 0.86], [24, 'B3', 5, 0.82],
  [24, 'B4', 2, 0.75], [27, 'D#4', 2, 0.75], [29, 'F#4', 14, 0.78], [32, 'F#3', 16, 0.92], [32, 'F#4', 11, 0.77], [33, 'C#3', 14, 0.84],
  [34, 'C#4', 5, 0.78], [42, 'C#4', 4, 0.78], [49, 'E3', 5, 0.85], [53, 'F#3', 11, 0.78], [54, 'B3', 4, 0.75], [55, 'B2', 2, 0.75],
  [55, 'B4', 9, 0.78], [60, 'G#3', 2, 0.75],
];
