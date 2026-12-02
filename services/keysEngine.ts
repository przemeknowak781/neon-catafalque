import type { AudioEngine, HeldNote } from "./audioEngine";
import {
  LiveHarmonizer,
  bassNote,
  harmonyVoices,
  voiceChord,
  type ChordEvent,
  type Decision,
  type HarmonyConfig,
  type CollectionEstimate,
  type LiveChord,
} from "./liveHarmony";
import { midiToNoteName } from "./earwormAnalysis";
import { MIX_LEVELS } from "../constants";
import type { InstrumentParams, NoteEvent, SequencerStep, TrackType } from "../types";

/**
 * The piano and its band: plays what is pressed, asks the harmonizer for a
 * chord, and plays that chord on a pad and a bass, with harmony voices under
 * the melody and, when the clock runs, a beat.
 *
 * Everything is timed on the audio clock (`ctx.currentTime`), the same clock
 * the harmonizer reasons in, so a note and the chord it causes start on the
 * same sample.
 */

export type BassPattern = 'off' | 'hold' | 'pulse' | 'octave' | 'root5';
export type BeatPattern = 'off' | 'click' | 'motorik';

export interface KeysPatches {
  keys: InstrumentParams;
  pad: InstrumentParams;
  bass: InstrumentParams;
}

export interface KeysOptions {
  /** Harmony voices added under each melody note, 0-2. */
  voices: number;
  /** Add the seventh to the pad. */
  seventh: boolean;
  pad: boolean;
  bass: BassPattern;
  beat: BeatPattern;
  bpm: number;
  levels: { keys: number; pad: number; bass: number; beat: number };
  /** Bass register, in octaves from E1-D♯2. */
  bassOctave: number;
}

export const DEFAULT_KEYS_OPTIONS: KeysOptions = {
  voices: 0,
  seventh: false,
  pad: true,
  bass: 'hold',
  beat: 'off',
  bpm: 109,
  levels: { keys: 1, pad: 1, bass: 1, beat: 1 },
  bassOctave: 0,
};

export interface KeysState {
  chord: LiveChord | null;
  history: readonly ChordEvent[];
  next: { chord: LiveChord; weight: number }[];
  vocabulary: readonly LiveChord[];
  tonic: number;
  mode: string;
  estimate: (CollectionEstimate & { notes: number }) | null;
  pressed: number[];
  sustained: number[];
  pad: number[];
  voices: number[];
  bass: number | null;
  playing: boolean;
  recording: 'off' | 'armed' | 'on';
  /** Recorded length so far, in bars. */
  recordedBars: number;
  /** Changes in the last decision, for the UI to flash. */
  lastKind: ChordEvent['kind'] | null;
}

interface ActiveKey {
  held: HeldNote;
  voices: { midi: number; held: HeldNote }[];
  velocity: number;
  sustained: boolean;
  /** Index into the recording's melody, when recording. */
  rec: number | null;
}

/** The pad's register, MIDI: A2 to A4, pulled under the melody. */
const PAD_FLOOR = 45;
const PAD_CEILING = 69;
/** Bass band starts on E1. */
const BASS_FLOOR = 28;
/** Longest recording, in steps: 64 bars. */
const MAX_RECORD_STEPS = 1024;
const LOOKAHEAD = 0.1;
const TICK_MS = 25;

interface RecordedNote { midi: number; start: number; end: number | null; velocity: number }

export interface Capture {
  bpm: number;
  totalSteps: number;
  notes: Partial<Record<TrackType, NoteEvent[]>>;
  steps: Partial<Record<TrackType, SequencerStep[]>>;
  chords: { step: number; name: string; roman: string }[];
}

export class KeysEngine {
  readonly harmonizer: LiveHarmonizer;
  private options: KeysOptions = { ...DEFAULT_KEYS_OPTIONS, levels: { ...DEFAULT_KEYS_OPTIONS.levels } };
  private active = new Map<number, ActiveKey>();
  private sustain = false;
  private padHeld = new Map<number, HeldNote>();
  private padVoicing: number[] = [];
  private bassHeld: { midi: number; held: HeldNote } | null = null;
  private lastBass: number | null = null;
  /** Length of the last finished recording, in bars. */
  private capturedBars = 0;
  /** Recent melody pitches with their times, for the pad's ceiling. */
  private recent: { midi: number; at: number }[] = [];
  private lastKind: ChordEvent['kind'] | null = null;

  // clock
  private timer: number | null = null;
  private clockStart = 0;
  private nextTime = 0;
  private step = 0;

  // capture
  private recording: 'off' | 'armed' | 'on' = 'off';
  private recStart = 0;
  private recMelody: RecordedNote[] = [];
  private recVoices: RecordedNote[] = [];
  private recBass: RecordedNote[] = [];
  private recChords: { step: number; voicing: number[]; chord: LiveChord }[] = [];
  private recDrums: Record<'kick' | 'snare' | 'hihat', Set<number>> = { kick: new Set(), snare: new Set(), hihat: new Set() };
  private recVoiceOpen = new Map<HeldNote, number>();
  private recBassOpen: number | null = null;

  constructor(
    private engine: AudioEngine,
    private patches: () => KeysPatches,
    private onState: (state: KeysState) => void,
    config: Partial<HarmonyConfig> = {},
  ) {
    this.harmonizer = new LiveHarmonizer(config);
  }

  get playing(): boolean { return this.timer !== null; }

  private get now(): number { return this.engine.ctx.currentTime; }

  private get secondsPerStep(): number { return 60 / Math.max(20, this.options.bpm) / 4; }

  // --- settings ---

  setHarmony(partial: Partial<HarmonyConfig>) {
    const rhythmChanged = partial.rhythm !== undefined && partial.rhythm !== this.harmonizer.config.rhythm;
    this.harmonizer.setConfig(partial);
    if (rhythmChanged && this.playing) this.anchorHarmonizer(false);
    this.emit();
  }

  setOptions(partial: Partial<KeysOptions>) {
    const bpmChanged = partial.bpm !== undefined && partial.bpm !== this.options.bpm;
    const padOff = partial.pad === false && this.options.pad;
    const seventhChanged = partial.seventh !== undefined && partial.seventh !== this.options.seventh;
    this.options = { ...this.options, ...partial, levels: { ...this.options.levels, ...(partial.levels ?? {}) } };
    if (bpmChanged && this.playing) {
      // Re-anchor so the step count carries on at the new tempo.
      this.clockStart = this.nextTime - this.step * this.secondsPerStep;
      this.anchorHarmonizer(true);
    }
    if (padOff) this.releasePad(this.now);
    if ((seventhChanged || partial.pad === true) && this.harmonizer.current) this.voicePad(this.harmonizer.current, this.now);
    if (partial.bass === 'off' || (partial.bass && partial.bass !== 'hold' && this.playing)) this.releaseBass(this.now);
    if (partial.bass === 'hold' && this.harmonizer.current) this.holdBass(this.harmonizer.current, this.now);
    this.emit();
  }

  private anchorHarmonizer(keepSlot: boolean) {
    if (this.harmonizer.config.rhythm === 'free') this.harmonizer.setClock(null);
    else this.harmonizer.setClock(this.clockStart, this.secondsPerStep, keepSlot);
  }

  // --- the keyboard ---

  noteOn(midi: number, velocity = 0.8) {
    void this.engine.resume();
    const t = this.now;
    if (this.active.has(midi)) this.releaseKey(midi, t);
    const othersDown = [...this.active.values()].filter((k) => !k.sustained).length;
    const decision = this.harmonizer.noteOn(midi, velocity, t);
    this.recent.push({ midi, at: t });
    this.recent = this.recent.filter((r) => t - r.at < 4);
    this.lastKind = decision.changed ? decision.kind : this.lastKind;
    if (decision.changed && decision.chord) this.applyChord(decision.chord, t, midi);

    const { keys } = this.patches();
    const level = this.keysLevel(velocity);
    const held = this.engine.startNote('live-keys', 'pluck', midiToNoteName(midi), t, keys, level, 12);
    // Voices go under a melody, not under chords the player is already
    // playing: with two or more other keys down, the hands are the harmony.
    const voices: ActiveKey['voices'] = [];
    const chord = this.harmonizer.current;
    if (this.options.voices > 0 && chord && othersDown < 2) {
      for (const m of harmonyVoices(midi, chord, this.options.pad ? this.padVoicing : [], this.options.voices)) {
        const v = this.engine.startNote('live-voices', 'pluck', midiToNoteName(m), t, keys, level * 0.6, 8);
        voices.push({ midi: m, held: v });
        this.recordVoiceOn(v, m, t, velocity * 0.6);
      }
    }
    this.active.set(midi, { held, voices, velocity, sustained: false, rec: this.recordNoteOn(midi, t, velocity) });
    this.emit();
  }

  noteOff(midi: number) {
    const t = this.now;
    this.harmonizer.noteOff(midi, t);
    const key = this.active.get(midi);
    if (!key) return;
    if (this.sustain) {
      key.sustained = true;
      this.emit();
      return;
    }
    this.releaseKey(midi, t);
    this.emit();
  }

  setSustain(down: boolean) {
    this.sustain = down;
    if (!down) {
      const t = this.now;
      for (const [midi, key] of [...this.active]) if (key.sustained) this.releaseKey(midi, t);
    }
    this.emit();
  }

  private releaseKey(midi: number, t: number) {
    const key = this.active.get(midi);
    if (!key) return;
    key.held.release(t);
    for (const v of key.voices) { v.held.release(t); this.recordVoiceOff(v.held, t); }
    this.recordNoteOff(key.rec, t);
    this.active.delete(midi);
  }

  /** Play a chord from the palette: it sounds now and the harmony carries on from it. */
  forceChord(chord: LiveChord) {
    void this.engine.resume();
    const t = this.now;
    const decision = this.harmonizer.force(chord, t);
    this.lastKind = 'manual';
    this.applyChord(decision.chord!, t, null);
    this.emit();
  }

  /** Release everything that is sounding and forget the progression. */
  panic() {
    const t = this.now;
    for (const midi of [...this.active.keys()]) this.releaseKey(midi, t);
    this.releasePad(t);
    this.releaseBass(t);
    this.harmonizer.reset();
    if (this.playing) this.anchorHarmonizer(false);
    this.lastKind = null;
    this.emit();
  }

  // --- the band ---

  private applyChord(chord: LiveChord, at: number, melody: number | null) {
    const t = Math.max(at, this.now);
    if (this.options.pad) this.voicePad(chord, t, melody);
    if (this.options.bass === 'hold' || (!this.playing && this.options.bass !== 'off')) this.holdBass(chord, t);
    // Voices under a held melody note follow the chord, so a voice that was
    // a chord tone of the old chord does not clash with the new one.
    if (this.options.voices > 0) {
      const { keys } = this.patches();
      for (const [midi, key] of this.active) {
        if (key.sustained || !key.voices.length) continue;
        const next = harmonyVoices(midi, chord, this.options.pad ? this.padVoicing : [], this.options.voices);
        const same = next.length === key.voices.length && next.every((m, i) => m === key.voices[i].midi);
        if (same) continue;
        for (const v of key.voices) { v.held.release(t); this.recordVoiceOff(v.held, t); }
        key.voices = next.map((m) => {
          const held = this.engine.startNote('live-voices', 'pluck', midiToNoteName(m), t, keys,
            this.keysLevel(key.velocity) * 0.6, 8);
          this.recordVoiceOn(held, m, t, key.velocity * 0.6);
          return { midi: m, held };
        });
      }
    }
    this.recordChord(chord, t);
  }

  /**
   * The pad moves only the voices that change: common tones are held across
   * the change rather than struck again, as songs/score.ts's buildPad does.
   */
  private voicePad(chord: LiveChord, t: number, melody: number | null = null) {
    const top = melody ?? this.topMelody();
    const low = this.recent.length ? Math.min(...this.recent.map((r) => r.midi)) : null;
    // Under the melody, and further under it when harmony voices need the
    // room between the two: about a fourth per voice.
    const ceiling = low === null ? PAD_CEILING : Math.min(PAD_CEILING, low - 1 - 5 * this.options.voices);
    const next = voiceChord(chord, this.padVoicing, {
      floor: PAD_FLOOR, ceiling, seventh: this.options.seventh, centre: 57,
    }, top);
    const { pad } = this.patches();
    for (const [m, held] of [...this.padHeld]) {
      if (!next.includes(m)) { held.release(t); this.padHeld.delete(m); }
    }
    for (const m of next) {
      if (!this.padHeld.has(m)) {
        this.padHeld.set(m, this.engine.startNote('live-pad', 'pad', midiToNoteName(m), t, pad, MIX_LEVELS.pad * this.options.levels.pad * 0.9, 10));
      }
    }
    this.padVoicing = next;
  }

  private releasePad(t: number) {
    for (const held of this.padHeld.values()) held.release(t);
    this.padHeld.clear();
    this.padVoicing = [];
  }

  private bassFloor(): number { return BASS_FLOOR + 12 * this.options.bassOctave; }

  private holdBass(chord: LiveChord, t: number) {
    const m = bassNote(chord, this.lastBass, this.bassFloor());
    if (this.bassHeld && this.bassHeld.midi === m) return;
    this.releaseBass(t);
    const { bass } = this.patches();
    this.bassHeld = { midi: m, held: this.engine.startNote('live-bass', 'bass', midiToNoteName(m), t, bass, MIX_LEVELS.bass * this.options.levels.bass, 2) };
    this.lastBass = m;
    this.recordBassOn(m, t);
  }

  private releaseBass(t: number) {
    if (this.bassHeld) { this.bassHeld.held.release(t); this.bassHeld = null; }
    this.recordBassOff(t);
  }

  /** The keys sit a little above the sequencer's lead: here they are the soloist. */
  private keysLevel(velocity: number): number {
    return MIX_LEVELS.lead * 1.2 * this.options.levels.keys * (0.35 + 0.65 * velocity);
  }

  private topMelody(): number | null {
    const down = [...this.active.keys()];
    return down.length ? Math.max(...down) : null;
  }

  // --- the clock ---

  start() {
    if (this.playing) return;
    void this.engine.resume();
    this.clockStart = this.now + 0.06;
    this.nextTime = this.clockStart;
    this.step = 0;
    this.anchorHarmonizer(false);
    // Rhythmic bass replaces the held one while the clock runs.
    if (this.options.bass !== 'hold' && this.options.bass !== 'off') this.releaseBass(this.now);
    const tick = () => {
      while (this.nextTime < this.now + LOOKAHEAD) {
        this.scheduleStep(this.step, this.nextTime);
        this.nextTime += this.secondsPerStep;
        this.step++;
      }
      this.timer = window.setTimeout(tick, TICK_MS);
    };
    this.timer = 0;
    tick();
    this.emit();
  }

  stop() {
    if (this.recording !== 'off') this.stopRecording();
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.harmonizer.setClock(null);
    const chord = this.harmonizer.current;
    if (chord && this.options.bass !== 'off') this.holdBass(chord, this.now);
    this.emit();
  }

  /** Where the transport is now, in steps, for the UI's beat display. */
  position(): number | null {
    if (!this.playing) return null;
    return Math.max(0, (this.now - this.clockStart) / this.secondsPerStep);
  }

  private scheduleStep(step: number, time: number) {
    if (this.recording === 'armed' && step % 16 === 0) {
      this.recording = 'on';
      this.recStart = step;
    }
    if (this.recording === 'on' && step - this.recStart >= MAX_RECORD_STEPS) this.recording = 'off';

    const rhythm = this.harmonizer.config.rhythm;
    if (rhythm !== 'free') {
      const slotSteps = rhythm === 'half' ? 8 : rhythm === 'twoBars' ? 32 : 16;
      if (step % slotSteps === 0) {
        const decision: Decision = this.harmonizer.slotStart(step / slotSteps, time);
        if (decision.changed && decision.chord) {
          this.lastKind = decision.kind;
          this.applyChord(decision.chord, time, null);
        }
      }
    }
    const chord = this.harmonizer.current;
    if (this.recording === 'on' && step === this.recStart && chord) {
      // The first bar of a take starts with whatever is already sounding.
      if (!this.recChords.length) this.recChords.push({ step: 0, chord, voicing: [...this.padVoicing] });
      if (this.bassHeld && this.recBassOpen === null) {
        this.recBass.push({ midi: this.bassHeld.midi, start: 0, end: null, velocity: 0.9 });
        this.recBassOpen = this.recBass.length - 1;
      }
    }
    if (chord) this.scheduleBass(step, time, chord);
    this.scheduleBeat(step, time);
    if (step % 4 === 0) this.emit();
  }

  private scheduleBass(step: number, time: number, chord: LiveChord) {
    const pattern = this.options.bass;
    if (pattern === 'off' || pattern === 'hold') return;
    const sps = this.secondsPerStep;
    const root = bassNote(chord, this.lastBass, this.bassFloor());
    let midi: number | null = null;
    let length = 0;
    if (pattern === 'pulse' && step % 2 === 0) { midi = root; length = 1.6; }
    if (pattern === 'octave' && step % 2 === 0) { midi = step % 4 === 0 ? root : root + 12; length = 1.6; }
    if (pattern === 'root5' && step % 4 === 0) {
      midi = step % 8 === 0 ? root : root + 7 - (root + 7 > this.bassFloor() + 14 ? 12 : 0);
      length = 3.5;
    }
    if (midi === null) return;
    this.lastBass = root;
    const accent = step % 16 === 0 ? 1 : step % 4 === 0 ? 0.92 : 0.82;
    const { bass } = this.patches();
    this.engine.playLive('live-bass', 'bass', midiToNoteName(midi), time, length * sps, bass,
      MIX_LEVELS.bass * this.options.levels.bass * accent, 1);
    if (this.recording === 'on') {
      this.recBass.push({ midi, start: step - this.recStart, end: step - this.recStart + Math.max(1, Math.round(length)), velocity: accent });
    }
  }

  private scheduleBeat(step: number, time: number) {
    const beat = this.options.beat;
    if (beat === 'off') return;
    const level = this.options.levels.beat;
    const hit = (type: 'kick' | 'snare' | 'hihat', volume: number) => {
      this.engine.playDrum(type, time, volume * level);
      if (type === 'kick') this.engine.duck(time);
      if (this.recording === 'on') this.recDrums[type].add(step - this.recStart);
    };
    if (beat === 'click') {
      if (step % 4 === 0) hit('hihat', step % 16 === 0 ? 0.95 : 0.5);
      return;
    }
    // Motorik: the kick on every beat, closed hats on every eighth, the snare
    // on two and four — the same bar over and over, the Summer song's beat.
    if (step % 4 === 0) hit('kick', MIX_LEVELS.kick);
    if (step % 2 === 0) hit('hihat', MIX_LEVELS.hihat * (step % 4 === 2 ? 0.9 : 0.55));
    if (step % 16 === 4 || step % 16 === 12) hit('snare', MIX_LEVELS.snare);
  }

  // --- capture ---

  /**
   * Arm a recording. It starts on the next bar line; if the clock is not
   * running it is started, so the first bar is the first bar.
   */
  record() {
    this.recMelody = [];
    this.recVoices = [];
    this.recBass = [];
    this.recChords = [];
    this.recDrums = { kick: new Set(), snare: new Set(), hihat: new Set() };
    this.recVoiceOpen.clear();
    this.recBassOpen = null;
    this.capturedBars = 0;
    this.recording = 'armed';
    if (!this.playing) this.start();
    this.emit();
  }

  stopRecording() {
    if (this.recording === 'on') {
      const t = this.now;
      for (const key of this.active.values()) this.recordNoteOff(key.rec, t);
      this.recordBassOff(t);
    }
    this.recording = 'off';
    this.capturedBars = Math.ceil((this.capture()?.totalSteps ?? 0) / 16);
    this.emit();
  }

  private recStep(t: number): number | null {
    if (this.recording !== 'on') return null;
    const step = this.harmonizer.stepAt(t) ?? (t - this.clockStart) / this.secondsPerStep;
    return Math.round(step) - this.recStart;
  }

  private recordNoteOn(midi: number, t: number, velocity: number): number | null {
    const s = this.recStep(t);
    if (s === null || s < 0) return null;
    this.recMelody.push({ midi, start: s, end: null, velocity });
    return this.recMelody.length - 1;
  }

  private recordNoteOff(index: number | null, t: number) {
    if (index === null) return;
    const s = this.recStep(t) ?? Math.round((t - this.clockStart) / this.secondsPerStep) - this.recStart;
    const n = this.recMelody[index];
    if (n && n.end === null) n.end = Math.max(n.start + 1, s);
  }

  private recordVoiceOn(held: HeldNote, midi: number, t: number, velocity: number) {
    const s = this.recStep(t);
    if (s === null || s < 0) return;
    this.recVoices.push({ midi, start: s, end: null, velocity });
    this.recVoiceOpen.set(held, this.recVoices.length - 1);
  }

  private recordVoiceOff(held: HeldNote, t: number) {
    const i = this.recVoiceOpen.get(held);
    if (i === undefined) return;
    this.recVoiceOpen.delete(held);
    const s = this.recStep(t) ?? this.recVoices[i].start + 1;
    this.recVoices[i].end = Math.max(this.recVoices[i].start + 1, s);
  }

  private recordBassOn(midi: number, t: number) {
    const s = this.recStep(t);
    if (s === null || s < 0) return;
    this.recBass.push({ midi, start: s, end: null, velocity: 0.9 });
    this.recBassOpen = this.recBass.length - 1;
  }

  private recordBassOff(t: number) {
    if (this.recBassOpen === null) return;
    const n = this.recBass[this.recBassOpen];
    const s = this.recStep(t) ?? n.start + 16;
    n.end = Math.max(n.start + 1, s);
    this.recBassOpen = null;
  }

  private recordChord(chord: LiveChord, t: number) {
    const s = this.recStep(t);
    if (s === null) return;
    const step = Math.max(0, s);
    const last = this.recChords[this.recChords.length - 1];
    // A correction at the same step replaces the chord it corrects.
    if (last && last.step === step) this.recChords.pop();
    this.recChords.push({ step, chord, voicing: [...this.padVoicing] });
  }

  /** What was recorded, as sequencer tracks: the melody, the voices, the pad, the bass, the beat. */
  capture(): Capture | null {
    const melody = this.recMelody.filter((n) => n.end !== null);
    if (!melody.length && !this.recChords.length) return null;
    const lastStep = Math.max(
      16,
      ...melody.map((n) => n.end!),
      ...this.recBass.map((n) => n.end ?? n.start + 1),
      ...this.recChords.map((c) => c.step + 1),
    );
    const totalSteps = Math.min(MAX_RECORD_STEPS, Math.ceil(lastStep / 16) * 16);
    const toEvents = (id: string, notes: RecordedNote[]): NoteEvent[] => notes
      .filter((n) => n.start < totalSteps)
      .map((n, i) => ({
        id: `${id}-${i}`,
        note: midiToNoteName(n.midi),
        startStep: n.start,
        duration: Math.max(1, Math.min(totalSteps, n.end ?? n.start + 1) - n.start),
        velocity: Math.round(Math.max(0.2, Math.min(1, n.velocity)) * 1000) / 1000,
      }));

    // The pad, with common tones tied across chord changes.
    const pad: NoteEvent[] = [];
    const chords = this.recChords.filter((c) => c.step < totalSteps);
    if (this.options.pad) {
      const open = new Map<number, number>();
      chords.forEach((c, i) => {
        const end = i + 1 < chords.length ? chords[i + 1].step : totalSteps;
        for (const m of c.voicing) if (!open.has(m)) open.set(m, c.step);
        const next = chords[i + 1];
        for (const [m, from] of [...open]) {
          if (!next || !next.voicing.includes(m)) {
            pad.push({ id: `pad-${pad.length}`, note: midiToNoteName(m), startStep: from, duration: Math.max(1, end - from), velocity: 0.8 });
            open.delete(m);
          }
        }
      });
    }

    const drumSteps = (hits: Set<number>, velocity: number): SequencerStep[] =>
      Array.from({ length: totalSteps }, (_, i) => ({ active: hits.has(i), velocity }));

    return {
      bpm: this.options.bpm,
      totalSteps,
      notes: {
        lead: toEvents('lead', melody),
        pluck: toEvents('pluck', this.recVoices.filter((n) => n.end !== null)),
        pad,
        bass: toEvents('bass', this.recBass),
      },
      steps: {
        kick: drumSteps(this.recDrums.kick, 1.0),
        snare: drumSteps(this.recDrums.snare, 0.9),
        hihat: drumSteps(this.recDrums.hihat, 0.7),
        fx: drumSteps(new Set(), 0.7),
      },
      chords: chords.map((c) => ({ step: c.step, name: c.chord.name, roman: c.chord.roman })),
    };
  }

  // --- state ---

  private emit() {
    const h = this.harmonizer;
    const voices: number[] = [];
    for (const k of this.active.values()) for (const v of k.voices) voices.push(v.midi);
    this.onState({
      chord: h.current,
      history: h.history.slice(-12),
      next: h.likelyNext(3),
      vocabulary: h.chords,
      tonic: h.tonic,
      mode: h.mode,
      estimate: h.config.autoKey ? h.keyEstimate() : null,
      pressed: [...this.active.entries()].filter(([, k]) => !k.sustained).map(([m]) => m),
      sustained: [...this.active.entries()].filter(([, k]) => k.sustained).map(([m]) => m),
      pad: [...this.padVoicing],
      voices,
      bass: this.bassHeld?.midi ?? (this.playing && this.options.bass !== 'off' ? this.lastBass : null),
      playing: this.playing,
      recording: this.recording,
      recordedBars: this.recording === 'on'
        ? Math.floor(Math.max(0, this.step - this.recStart) / 16)
        : this.capturedBars,
      lastKind: this.lastKind,
    });
  }
}

