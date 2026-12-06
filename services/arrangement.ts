/**
 * The song's shape, in one place.
 *
 * composerAgent.ts already knew this arrangement, but only the AI path used
 * it: the procedural generator produced its own 16-bar mini-song and the
 * sequencer grid drew a third guess at the section boundaries. Three
 * definitions of the same structure is two too many.
 *
 * Proportions follow composerAgent's 416-step layout, which lines up exactly
 * with the 4-bar hook phrase from earworm.md §3.1: a verse or a chorus is one
 * statement of the phrase.
 */

export type SectionKind = 'intro' | 'verse' | 'chorus' | 'bridge' | 'outro';

export interface Section {
  kind: SectionKind;
  label: string;
  bars: number;
  /** 0-based index among sections of the same kind, for escalating variation. */
  repeat: number;
}

export const STEPS_PER_BAR = 16;
export const BARS_PER_PHRASE = 4;

/**
 * Form templates. §3.1 lists three by name; the others are composerAgent's
 * full song and two genre-convention shapes, each labelled as such.
 */
export interface Arrangement {
  name: string;
  note: string;
  sections: readonly Section[];
}

export const ARRANGEMENT_PRESETS: readonly Arrangement[] = [
  {
    name: 'Full Song',
    note: "composerAgent's arrangement: the hook is withheld through the intro and the first verse so the first chorus lands.",
    sections: [
      { kind: 'intro',  label: 'INTRO',    bars: 2, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 1',  bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 1', bars: 4, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 2',  bars: 4, repeat: 1 },
      { kind: 'chorus', label: 'CHORUS 2', bars: 4, repeat: 1 },
      { kind: 'bridge', label: 'BRIDGE',   bars: 2, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 3', bars: 4, repeat: 2 },
      { kind: 'outro',  label: 'OUTRO',    bars: 2, repeat: 0 },
    ],
  },
  {
    name: 'Mini-Song',
    note: '§3.1 "Mini-song (16 bars): Intro (4) -> Verse groove (4) -> Hook/Chorus (4) -> Hook variation (4)".',
    sections: [
      { kind: 'intro',  label: 'INTRO',    bars: 4, repeat: 0 },
      { kind: 'verse',  label: 'VERSE',    bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS',   bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'HOOK VAR', bars: 4, repeat: 1 },
    ],
  },
  {
    name: 'Hook Phrase',
    note: "§3.1 \"Hook Phrase (4 bars): A (2 bars) + A' (2 bars) with a cadence-like landing\". The hook alone, looped.",
    sections: [
      { kind: 'chorus', label: 'A',  bars: 4, repeat: 0 },
      { kind: 'chorus', label: "A'", bars: 4, repeat: 1 },
    ],
  },
  {
    name: 'Long Form',
    note: 'The full song with verses and choruses doubled — the same shape given room to breathe.',
    sections: [
      { kind: 'intro',  label: 'INTRO',    bars: 4, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 1',  bars: 8, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 1', bars: 8, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 2',  bars: 8, repeat: 1 },
      { kind: 'chorus', label: 'CHORUS 2', bars: 8, repeat: 1 },
      { kind: 'bridge', label: 'BRIDGE',   bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 3', bars: 8, repeat: 2 },
      { kind: 'outro',  label: 'OUTRO',    bars: 4, repeat: 0 },
    ],
  },
  {
    name: 'Club Edit',
    note: 'Genre convention rather than a spec template: long drum-led intro and outro for mixing.',
    sections: [
      { kind: 'intro',  label: 'INTRO',    bars: 8, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 1',  bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 1', bars: 8, repeat: 0 },
      { kind: 'bridge', label: 'BREAK',    bars: 4, repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 2', bars: 8, repeat: 1 },
      { kind: 'outro',  label: 'OUTRO',    bars: 8, repeat: 0 },
    ],
  },
  {
    name: 'Anemoia',
    note: 'The form of the built-in song: a long sign-on, a four-bar breath after the first chorus, and a twelve-bar last chorus with a tag.',
    sections: [
      { kind: 'intro',  label: 'SIGN-ON',   bars: 8,  repeat: 0 },
      { kind: 'verse',  label: 'VERSE 1',   bars: 8,  repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 1',  bars: 8,  repeat: 0 },
      { kind: 'verse',  label: 'AFTERGLOW', bars: 4,  repeat: 0 },
      { kind: 'verse',  label: 'VERSE 2',   bars: 8,  repeat: 1 },
      { kind: 'chorus', label: 'CHORUS 2',  bars: 8,  repeat: 1 },
      { kind: 'bridge', label: 'BRIDGE',    bars: 8,  repeat: 0 },
      { kind: 'chorus', label: 'CHORUS 3',  bars: 12, repeat: 2 },
      { kind: 'outro',  label: 'SIGN-OFF',  bars: 8,  repeat: 0 },
    ],
  },
  {
    name: 'The Quiet Queen',
    note: 'The form of the second transcribed song, as the level of each band per four bars divides it: one loop for 196 bars, the kit out at 121, the voice alone at 165, six bars of silence.',
    sections: [
      { kind: 'intro', label: 'INTRO', bars: 8, repeat: 0 },
      { kind: 'verse', label: 'VERSE 1', bars: 40, repeat: 0 },
      { kind: 'bridge', label: 'STRIPPED', bars: 8, repeat: 0 },
      { kind: 'verse', label: 'VERSE 2', bars: 56, repeat: 1 },
      { kind: 'bridge', label: 'STRIPPED', bars: 8, repeat: 1 },
      { kind: 'bridge', label: 'NO KIT', bars: 20, repeat: 2 },
      { kind: 'chorus', label: 'FULL', bars: 20, repeat: 0 },
      { kind: 'bridge', label: 'BASS ALONE', bars: 4, repeat: 3 },
      { kind: 'bridge', label: 'VOICE ALONE', bars: 8, repeat: 4 },
      { kind: 'bridge', label: 'SILENCE', bars: 6, repeat: 5 },
      { kind: 'chorus', label: 'RETURN', bars: 16, repeat: 1 },
      { kind: 'outro', label: 'END', bars: 2, repeat: 0 },
    ],
  },
  {
    name: 'Face My Face',
    note: 'The form of the transcribed song, as its level curve and harmony divide it: ninety bars, breaks on the eighth bar of most sections.',
    sections: [
      { kind: 'intro',  label: 'INTRO',    bars: 4, repeat: 0 },
      { kind: 'verse',  label: 'GROOVE',   bars: 8, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 1',  bars: 8, repeat: 1 },
      { kind: 'chorus', label: 'CHORUS 1', bars: 8, repeat: 0 },
      { kind: 'bridge', label: 'RIFF',     bars: 4, repeat: 0 },
      { kind: 'verse',  label: 'VERSE 2',  bars: 8, repeat: 2 },
      { kind: 'verse',  label: 'VERSE 2B', bars: 8, repeat: 3 },
      { kind: 'chorus', label: 'CHORUS 2', bars: 8, repeat: 1 },
      { kind: 'chorus', label: 'CHORUS 3', bars: 8, repeat: 2 },
      { kind: 'bridge', label: 'RIFF',     bars: 3, repeat: 1 },
      { kind: 'verse',  label: 'VERSE 3',  bars: 8, repeat: 4 },
      { kind: 'verse',  label: 'VERSE 3B', bars: 8, repeat: 5 },
      { kind: 'outro',  label: 'OUTRO',    bars: 7, repeat: 0 },
    ],
  },
  {
    name: 'The Summer We Never Had',
    note: 'The form of the second built-in song: one loop, one riff, a theme for a break, nothing else.',
    sections: [
      { kind: 'intro',  label: 'RISE',    bars: 1,  repeat: 0 },
      { kind: 'verse',  label: 'THEME 1', bars: 8,  repeat: 0 },
      { kind: 'chorus', label: 'RIFF',    bars: 16, repeat: 0 },
      { kind: 'bridge', label: 'THEME 2', bars: 8,  repeat: 0 },
      { kind: 'chorus', label: 'RIFF',    bars: 16, repeat: 1 },
      { kind: 'outro',  label: 'OUTRO',   bars: 8,  repeat: 0 },
    ],
  },
];

export const DEFAULT_ARRANGEMENT = ARRANGEMENT_PRESETS[0];

export interface PlacedSection extends Section {
  startBar: number;
  /** Which bar within this section, 0-based. */
  barInSection: number;
}

/** An arrangement resolved to a per-bar lookup. */
export interface ResolvedArrangement {
  name: string;
  bars: number;
  steps: number;
  sectionAtBar(bar: number): PlacedSection;
  sectionAtStep(step: number): PlacedSection;
}

const resolvedCache = new Map<string, ResolvedArrangement>();

export function resolveArrangement(arrangement: Arrangement): ResolvedArrangement {
  const cached = resolvedCache.get(arrangement.name);
  if (cached) return cached;

  const placed: PlacedSection[] = [];
  let bar = 0;
  for (const section of arrangement.sections) {
    for (let i = 0; i < section.bars; i++) {
      placed.push({ ...section, startBar: bar, barInSection: i });
    }
    bar += section.bars;
  }

  const bars = placed.length;
  const sectionAtBar = (b: number) => placed[((b % bars) + bars) % bars];
  const resolved: ResolvedArrangement = {
    name: arrangement.name,
    bars,
    steps: bars * STEPS_PER_BAR,
    sectionAtBar,
    sectionAtStep: (step: number) => sectionAtBar(Math.floor(step / STEPS_PER_BAR)),
  };
  resolvedCache.set(arrangement.name, resolved);
  return resolved;
}

export function arrangementByName(name?: string): ResolvedArrangement {
  return resolveArrangement(
    ARRANGEMENT_PRESETS.find((a) => a.name === name) ?? DEFAULT_ARRANGEMENT,
  );
}

/** Defaults, for callers that do not choose a shape. */
export const SONG_BARS = resolveArrangement(DEFAULT_ARRANGEMENT).bars;
export const SONG_STEPS = resolveArrangement(DEFAULT_ARRANGEMENT).steps;
export const sectionAtBar = (bar: number): PlacedSection =>
  resolveArrangement(DEFAULT_ARRANGEMENT).sectionAtBar(bar);
export const sectionAtStep = (step: number): PlacedSection =>
  resolveArrangement(DEFAULT_ARRANGEMENT).sectionAtStep(step);

/**
 * Which layers play, per section — composerAgent's variation rules, which it
 * introduced with "Variation prevents habituation". Holding the hook back
 * through the intro and the first verse is what makes the first chorus land.
 */
export interface SectionLayers {
  lead: boolean;
  pluck: boolean;
  pad: boolean;
  bass: boolean;
  drums: boolean;
  /** Play the A' variation of the hook rather than A. */
  useVariation: boolean;
  /** Scales note velocity, so energy climbs across the song. */
  energy: number;
  /** Verse states the hook thinned out; chorus states it whole. */
  sparseLead: boolean;
}

export function layersFor(section: PlacedSection): SectionLayers {
  switch (section.kind) {
    case 'intro':
      return { lead: false, pluck: false, pad: true, bass: true, drums: true,
               useVariation: false, energy: 0.6, sparseLead: false };
    case 'verse':
      return { lead: true, pluck: section.repeat > 0, pad: section.repeat > 0,
               bass: true, drums: true, useVariation: section.repeat > 0,
               energy: 0.72 + section.repeat * 0.04, sparseLead: true };
    case 'chorus':
      return { lead: true, pluck: true, pad: true, bass: true, drums: true,
               useVariation: section.repeat > 0,
               energy: 0.92 + section.repeat * 0.03, sparseLead: false };
    case 'bridge':
      // Drop the kit: the silence is what makes the last chorus arrive.
      return { lead: true, pluck: false, pad: true, bass: false, drums: false,
               useVariation: true, energy: 0.65, sparseLead: true };
    case 'outro':
      return { lead: false, pluck: false, pad: true, bass: true, drums: false,
               useVariation: false, energy: 0.5, sparseLead: false };
  }
}

/** True in the last bar of a section, where a transition fill belongs. */
export const isSectionTail = (section: PlacedSection): boolean =>
  section.barInSection === section.bars - 1;
