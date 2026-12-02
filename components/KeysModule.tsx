import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Piano } from './Piano';
import { Knob } from './Knob';
import { audioEngine } from '../services/audioEngine';
import { midiService } from '../services/midiService';
import { KEYS, MODES, type GenKey, type GenMode } from '../services/earwormGenerator';
import { HARMONY_PRESETS, harmonyByName } from '../services/harmonyPresets';
import { pcName, prefersFlats, type HarmonicRhythm, type LiveChord } from '../services/liveHarmony';
import {
  DEFAULT_KEYS_OPTIONS, KeysEngine,
  type BassPattern, type BeatPattern, type Capture, type KeysPatches, type KeysState,
} from '../services/keysEngine';
import { INSTRUMENT_PRESETS } from '../constants';
import type { InstrumentParams } from '../types';

/**
 * The piano module: a keyboard to play, and a band that harmonises it as it
 * is played. The chord, the key and the progression so far are on screen;
 * the next chords the model favours can be tapped to steer it.
 */

type ModeGroup = { label: string; modes: { value: GenMode; label: string; note: string }[] };

export interface KeysModuleProps {
  visible: boolean;
  genKey: GenKey;
  onKeyChange: (key: GenKey) => void;
  mode: GenMode;
  onModeChange: (mode: GenMode) => void;
  harmony: string;
  onHarmonyChange: (name: string) => void;
  bpm: number;
  modeGroups: ModeGroup[];
  /** The song's current patches, for the 'current' choices. */
  instrumentParams: Record<string, InstrumentParams>;
  sequencerPlaying: boolean;
  /** The module's clock is starting: the sequencer should stop. */
  onClockStart: () => void;
  onSend: (capture: Capture, patches: KeysPatches) => void;
}

/**
 * Computer keyboard, by physical key (KeyboardEvent.code, so it is the same
 * keys on any layout): the home row is the white keys and the row above it
 * the black ones, the layout Ableton Live's computer MIDI keyboard uses.
 * Z and X move the octave, C and V the velocity.
 */
const CODE_TO_OFFSET: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8,
  KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
};
const OFFSET_LETTER: Record<number, string> = {
  0: 'A', 1: 'W', 2: 'S', 3: 'E', 4: 'D', 5: 'F', 6: 'T', 7: 'G', 8: 'Y', 9: 'H', 10: 'U', 11: 'J',
  12: 'K', 13: 'O', 14: 'L', 15: 'P', 16: ';', 17: "'",
};

const RHYTHMS: { value: HarmonicRhythm; label: string; hint: string }[] = [
  { value: 'free', label: 'Free', hint: 'A chord changes when a note asks for it, with or without the clock' },
  { value: 'half', label: '½ bar', hint: 'A chord every half bar while the clock runs' },
  { value: 'bar', label: '1 bar', hint: 'A chord a bar while the clock runs; mid-bar only for a clash' },
  { value: 'twoBars', label: '2 bars', hint: 'A chord every two bars while the clock runs' },
];

const BASS_PATTERNS: { value: BassPattern; label: string }[] = [
  { value: 'off', label: 'Off' }, { value: 'hold', label: 'Hold' }, { value: 'pulse', label: '8ths' },
  { value: 'octave', label: 'Oct' }, { value: 'root5', label: 'R–5' },
];
const BEATS: { value: BeatPattern; label: string }[] = [
  { value: 'off', label: 'Off' }, { value: 'click', label: 'Click' }, { value: 'motorik', label: 'Motorik' },
];

const KIND_LABEL: Record<string, string> = {
  start: 'start', slot: 'new bar', grace: 'corrected', mid: 'clash', free: 'melody', key: 'key', manual: 'chosen',
};

const MINOR_MODES = new Set(['aeolian', 'dorian', 'phrygian', 'harmonic_minor', 'melodic_minor', 'minor_pentatonic']);

function patchFor(choice: string, current: Record<string, InstrumentParams>, fallbackRole: string): InstrumentParams {
  const [group, name] = choice.split(':');
  if (group === 'current') return current[name] ?? current[fallbackRole];
  const preset = (INSTRUMENT_PRESETS as Record<string, Record<string, InstrumentParams>>)[group]?.[name];
  return preset ?? current[fallbackRole];
}

const segment = (active: boolean) =>
  `rounded border px-1.5 py-1 font-mono text-[9px] uppercase tracking-wider transition-colors lg:py-0.5 lg:text-[8px] ${
    active ? 'border-neon-cyan/60 bg-neon-cyan/15 text-neon-cyan' : 'border-zinc-800 bg-zinc-900/40 text-zinc-500 hover:text-zinc-200'}`;

const selectClass = "w-full bg-zinc-900 border border-zinc-800 text-neon-cyan text-[10px] lg:text-[9px] font-mono py-1 px-1 rounded focus:outline-none focus:border-neon-cyan uppercase appearance-none cursor-pointer hover:bg-zinc-800";

export const KeysModule: React.FC<KeysModuleProps> = ({
  visible, genKey, onKeyChange, mode, onModeChange, harmony, onHarmonyChange, bpm, modeGroups,
  instrumentParams, sequencerPlaying, onClockStart, onSend,
}) => {
  const [rhythm, setRhythm] = useState<HarmonicRhythm>('bar');
  const [follow, setFollow] = useState(2);
  const [colour, setColour] = useState(true);
  const [autoKey, setAutoKey] = useState(false);
  const [voices, setVoices] = useState(0);
  const [seventh, setSeventh] = useState(false);
  const [padOn, setPadOn] = useState(true);
  const [bass, setBass] = useState<BassPattern>('hold');
  const [beat, setBeat] = useState<BeatPattern>('off');
  const [bassOctave, setBassOctave] = useState(0);
  const [levels, setLevels] = useState({ ...DEFAULT_KEYS_OPTIONS.levels });
  const [keysPatch, setKeysPatch] = useState('pluck:Neon Keys');
  const [padPatch, setPadPatch] = useState('current:pad');
  const [bassPatch, setBassPatch] = useState('current:bass');
  const [sustainLatch, setSustainLatch] = useState(false);
  const [octave, setOctave] = useState(3);
  const [velocity, setVelocity] = useState(0.8);
  const [whites, setWhites] = useState(22);
  const [touch, setTouch] = useState(false);
  const [showSound, setShowSound] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [state, setState] = useState<KeysState | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const pianoBox = useRef<HTMLDivElement>(null);
  const sustainLatchRef = useRef(sustainLatch);
  useEffect(() => { sustainLatchRef.current = sustainLatch; }, [sustainLatch]);
  const velocityRef = useRef(velocity);
  useEffect(() => { velocityRef.current = velocity; }, [velocity]);

  const patchesRef = useRef<KeysPatches>({
    keys: patchFor('pluck:Neon Keys', instrumentParams, 'pluck'),
    pad: instrumentParams.pad,
    bass: instrumentParams.bass,
  });
  useEffect(() => {
    patchesRef.current = {
      keys: patchFor(keysPatch, instrumentParams, 'pluck'),
      pad: patchFor(padPatch, instrumentParams, 'pad'),
      bass: patchFor(bassPatch, instrumentParams, 'bass'),
    };
  }, [keysPatch, padPatch, bassPatch, instrumentParams]);

  const tonic = Math.max(0, KEYS.indexOf(genKey));
  const loop = harmonyByName(harmony).loop;

  const engineRef = useRef<KeysEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new KeysEngine(audioEngine, () => patchesRef.current, setState, {
      tonic, mode, loop, rhythm, follow, colour, autoKey,
    });
  }
  const engine = engineRef.current;

  useEffect(() => { engine.setHarmony({ tonic, mode, loop, rhythm, follow, colour, autoKey }); },
    [engine, tonic, mode, loop, rhythm, follow, colour, autoKey]);
  useEffect(() => { engine.setOptions({ voices, seventh, pad: padOn, bass, beat, bpm, levels, bassOctave }); },
    [engine, voices, seventh, padOn, bass, beat, bpm, levels, bassOctave]);
  useEffect(() => { engine.setSustain(sustainLatch); }, [engine, sustainLatch]);

  // One clock at a time: the sequencer starting stops this one.
  useEffect(() => { if (sequencerPlaying && engine.playing) engine.stop(); }, [sequencerPlaying, engine]);

  // Hidden means silent and not listening.
  useEffect(() => {
    if (!visible) {
      engine.stop();
      engine.panic();
      return;
    }
    midiService.listener = {
      noteOn: (m, v) => engine.noteOn(m, v),
      noteOff: (m) => engine.noteOff(m),
      sustain: (d) => engine.setSustain(d || sustainLatchRef.current),
    };
    return () => { midiService.listener = null; };
  }, [visible, engine]);

  // How many keys fit: a white key needs about 30 px under a finger, 24
  // under a mouse; at most four octaves and a top C.
  useEffect(() => {
    const el = pianoBox.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      setTouch(coarse);
      setWhites(Math.max(8, Math.min(29, Math.floor(w / (coarse ? 30 : 24)))));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible]);

  // The beat display, read off the audio clock while the clock runs.
  useEffect(() => {
    if (!state?.playing) { setPosition(null); return; }
    let raf = 0;
    const frame = () => { setPosition(engine.position()); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [state?.playing, engine]);

  const low = Math.max(12, Math.min(96, octave * 12 + 12));
  const kbBase = whites >= 15 ? low + 12 : low;

  // Computer keyboard, while the module is on screen.
  const downCodes = useRef(new Map<string, number>());
  useEffect(() => {
    if (!visible) return;
    const isTyping = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (e.code === 'KeyZ') { if (!e.repeat) setOctave((o) => Math.max(1, o - 1)); e.preventDefault(); return; }
      if (e.code === 'KeyX') { if (!e.repeat) setOctave((o) => Math.min(6, o + 1)); e.preventDefault(); return; }
      if (e.code === 'KeyC') { setVelocity((v) => Math.max(0.2, Math.round((v - 0.1) * 10) / 10)); e.preventDefault(); return; }
      if (e.code === 'KeyV') { setVelocity((v) => Math.min(1, Math.round((v + 0.1) * 10) / 10)); e.preventDefault(); return; }
      const offset = CODE_TO_OFFSET[e.code];
      if (offset === undefined) return;
      e.preventDefault();
      if (e.repeat || downCodes.current.has(e.code)) return;
      const midi = kbBase + offset;
      downCodes.current.set(e.code, midi);
      engine.noteOn(midi, velocityRef.current);
    };
    const onUp = (e: KeyboardEvent) => {
      const midi = downCodes.current.get(e.code);
      if (midi === undefined) return;
      downCodes.current.delete(e.code);
      engine.noteOff(midi);
    };
    const onBlur = () => {
      for (const midi of downCodes.current.values()) engine.noteOff(midi);
      downCodes.current.clear();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      onBlur();
    };
  }, [visible, engine, kbBase]);

  const letters = useMemo(() => {
    const out: Record<number, string> = {};
    for (const [offset, letter] of Object.entries(OFFSET_LETTER)) out[kbBase + Number(offset)] = letter;
    return out;
  }, [kbBase]);

  const onNoteOn = useCallback((m: number, v: number) => engine.noteOn(m, v), [engine]);
  const onNoteOff = useCallback((m: number) => engine.noteOff(m), [engine]);

  const togglePlay = () => {
    if (engine.playing) engine.stop();
    else { onClockStart(); engine.start(); }
  };
  const toggleRecord = () => {
    if (state?.recording && state.recording !== 'off') engine.stopRecording();
    else { onClockStart(); engine.record(); }
  };
  const send = () => {
    const capture = engine.capture();
    if (capture) onSend(capture, patchesRef.current);
  };

  const keyTonic = state?.tonic ?? tonic;
  const keyMode = (state?.mode ?? mode) as GenMode;
  const flats = prefersFlats(keyTonic, keyMode);
  const scalePcs = (MODES[keyMode] as readonly number[]).map((i) => (i + keyTonic) % 12);
  const chord = state?.chord ?? null;
  const history = state?.history ?? [];
  const modeLabel = modeGroups.flatMap((g) => g.modes).find((m) => m.value === keyMode)?.label ?? keyMode;
  const autoMoved = autoKey && state && (state.tonic !== tonic || state.mode !== mode);
  const estimate = state?.estimate;
  const bar = position === null ? null : Math.floor(position / 16) + 1;
  const beatInBar = position === null ? null : Math.floor((position % 16) / 4) + 1;

  const chordButton = (c: LiveChord, extra = '') => {
    const isNow = chord?.id === c.id;
    return (
      <button
        key={c.id + extra}
        onClick={() => engine.forceChord(c)}
        title={`Play ${c.name} now; the harmony carries on from it`}
        className={`flex min-w-[3rem] flex-col items-center rounded border px-1.5 py-1 font-mono transition-colors ${
          isNow
            ? 'border-neon-purple bg-neon-purple/20 text-white shadow-[0_0_10px_#b026ff50]'
            : c.colour
              ? 'border-neon-pink/30 bg-zinc-900/60 text-neon-pink/80 hover:border-neon-pink/70'
              : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-neon-purple/60'}`}
      >
        <span className="text-[12px] font-bold leading-none lg:text-[11px]">{c.name}</span>
        <span className="mt-0.5 text-[8px] leading-none text-zinc-500">{c.roman}</span>
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-950">
      {/* CONTROLS — on a phone only the first row shows until "More" opens the rest */}
      <div className="shrink-0 space-y-1.5 border-b border-zinc-800 p-2">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1.5">
          <div className="w-16 space-y-0.5">
            <label className="text-[8px] uppercase text-zinc-600">Key</label>
            <select value={genKey} onChange={(e) => onKeyChange(e.target.value as GenKey)} className={selectClass} aria-label="Key">
              {KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <div className="w-32 space-y-0.5">
            <label className="text-[8px] uppercase text-zinc-600">Scale</label>
            <select value={mode} onChange={(e) => onModeChange(e.target.value as GenMode)} className={selectClass} aria-label="Scale">
              {modeGroups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.modes.map((m) => <option key={m.value} value={m.value} title={m.note}>{m.label}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex gap-1">
            <button onClick={togglePlay}
              className={`h-8 rounded border-2 px-3 font-mono text-[10px] font-bold tracking-[0.15em] lg:h-7 ${state?.playing ? 'border-neon-pink bg-neon-pink/10 text-neon-pink' : 'border-zinc-700 text-zinc-400 hover:text-white'}`}>
              {state?.playing ? '■ STOP' : '▶ PLAY'}
            </button>
            <button onClick={toggleRecord}
              title="Record from the next bar line: the melody, the chords, the bass and the beat"
              className={`h-8 rounded border-2 px-2 font-mono text-[10px] font-bold tracking-[0.12em] lg:h-7 ${
                state?.recording === 'on' ? 'animate-pulse border-red-500 bg-red-500/15 text-red-400'
                  : state?.recording === 'armed' ? 'border-red-500/60 text-red-400' : 'border-zinc-700 text-zinc-400 hover:text-white'}`}>
              ● {state?.recording === 'on' ? `REC ${state.recordedBars + 1}` : state?.recording === 'armed' ? 'ARMED' : 'REC'}
            </button>
            <button onClick={send} disabled={!state || state.recording !== 'off' || state.recordedBars === 0}
              title="Put the recording into the sequencer as lead, pluck, pad, bass and drums, with these sounds"
              className="h-8 rounded border-2 border-neon-purple/60 px-2 font-mono text-[10px] font-bold tracking-[0.12em] text-neon-purple disabled:border-zinc-800 disabled:text-zinc-700 lg:h-7">
              → SEQ{state && state.recording === 'off' && state.recordedBars > 0 ? ` (${state.recordedBars})` : ''}
            </button>
          </div>
          <button onClick={() => setShowMore((v) => !v)} className={`${segment(showMore)} h-8 lg:hidden`} aria-expanded={showMore}>
            {showMore ? 'Less' : 'More'}
          </button>
        </div>

        <div className={`${showMore ? 'flex' : 'hidden'} flex-wrap items-end gap-x-3 gap-y-1.5 lg:flex`}>
          <button onClick={() => setAutoKey((v) => !v)} className={segment(autoKey)}
            title="Follow the seven notes you play in; which of them is home stays the Scale setting">
            Auto key
          </button>
          <div className="space-y-0.5">
            <label className="block text-[8px] uppercase text-zinc-600">Chord change</label>
            <div className="flex gap-0.5">
              {RHYTHMS.map((r) => (
                <button key={r.value} onClick={() => setRhythm(r.value)} className={segment(rhythm === r.value)} title={r.hint}>{r.label}</button>
              ))}
            </div>
          </div>
          <div className="w-28 space-y-0.5">
            <label className="flex justify-between text-[8px] uppercase text-zinc-600">
              <span>Style</span><span className="normal-case text-zinc-500">{harmonyByName(harmony).figures}</span>
            </label>
            <select value={harmony} onChange={(e) => onHarmonyChange(e.target.value)} className={selectClass}
              title={harmonyByName(harmony).note} aria-label="Progression style">
              {HARMONY_PRESETS.map((h) => <option key={h.name} value={h.name}>{h.name === 'Auto' ? 'Free' : h.name}</option>)}
            </select>
          </div>
          <button onClick={() => setColour((v) => !v)} className={segment(colour)}
            title="Borrowed chords: the major V in minor; ♭VII, iv and the secondary dominants in major">
            Colour
          </button>
          <div className="-my-1" title="How closely the chords follow your notes, against how much they follow a progression (MySong's 'jazz factor')">
            <Knob size="sm" label="Melody" value={follow} min={0.5} max={4} step={0.1} onChange={setFollow} color="text-neon-pink" />
          </div>
        </div>

        <div className={`${showMore ? 'flex' : 'hidden'} flex-wrap items-center gap-x-3 gap-y-1.5 lg:flex`}>
          <div className="flex items-center gap-0.5">
            <span className="mr-0.5 text-[8px] uppercase text-zinc-600">Beat</span>
            {BEATS.map((b) => <button key={b.value} onClick={() => setBeat(b.value)} className={segment(beat === b.value)}>{b.label}</button>)}
          </div>
          <div className="flex items-center gap-0.5">
            <span className="mr-0.5 text-[8px] uppercase text-zinc-600">Bass</span>
            {BASS_PATTERNS.map((b) => <button key={b.value} onClick={() => setBass(b.value)} className={segment(bass === b.value)}>{b.label}</button>)}
          </div>
          <div className="flex items-center gap-0.5">
            <span className="mr-0.5 text-[8px] uppercase text-zinc-600" title="Harmony voices under each melody note">Voices</span>
            {[0, 1, 2].map((n) => <button key={n} onClick={() => setVoices(n)} className={segment(voices === n)}>{n}</button>)}
          </div>
          <div className="flex items-center gap-0.5">
            <button onClick={() => setPadOn((v) => !v)} className={segment(padOn)}>Pad</button>
            <button onClick={() => setSeventh((v) => !v)} className={segment(seventh)} title="Add the chord's seventh to the pad">7th</button>
            <button onClick={() => setSustainLatch((v) => !v)} className={segment(sustainLatch)} title="Sustain pedal, latched (a MIDI pedal works too)">Sustain</button>
            <button onClick={() => setShowSound((v) => !v)} className={segment(showSound)}>Sounds</button>
            <button onClick={() => engine.panic()} className={segment(false)} title="Silence everything and start the progression again">Reset</button>
          </div>
        </div>

        {showSound && (
          <div className="flex flex-wrap items-end gap-x-3 gap-y-1.5 border-t border-zinc-900 pt-1.5">
            <div className="w-36 space-y-0.5">
              <label className="text-[8px] uppercase text-zinc-600">Keys</label>
              <select value={keysPatch} onChange={(e) => setKeysPatch(e.target.value)} className={selectClass}>
                <option value="current:pluck">Song pluck</option>
                <option value="current:lead">Song lead</option>
                {(['pluck', 'lead'] as const).map((group) => (
                  <optgroup key={group} label={group}>
                    {Object.keys(INSTRUMENT_PRESETS[group] ?? {}).map((n) => <option key={n} value={`${group}:${n}`}>{n}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="w-36 space-y-0.5">
              <label className="text-[8px] uppercase text-zinc-600">Pad</label>
              <select value={padPatch} onChange={(e) => setPadPatch(e.target.value)} className={selectClass}>
                <option value="current:pad">Song pad</option>
                {Object.keys(INSTRUMENT_PRESETS.pad ?? {}).map((n) => <option key={n} value={`pad:${n}`}>{n}</option>)}
              </select>
            </div>
            <div className="w-36 space-y-0.5">
              <label className="text-[8px] uppercase text-zinc-600">Bass</label>
              <select value={bassPatch} onChange={(e) => setBassPatch(e.target.value)} className={selectClass}>
                <option value="current:bass">Song bass</option>
                {Object.keys(INSTRUMENT_PRESETS.bass ?? {}).map((n) => <option key={n} value={`bass:${n}`}>{n}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-0.5">
              <span className="mr-0.5 text-[8px] uppercase text-zinc-600">Bass oct</span>
              {[-1, 0, 1].map((n) => <button key={n} onClick={() => setBassOctave(n)} className={segment(bassOctave === n)}>{n > 0 ? `+${n}` : n}</button>)}
            </div>
            <div className="-my-1 flex">
              {(['keys', 'pad', 'bass', 'beat'] as const).map((k) => (
                <Knob key={k} size="sm" label={k} value={levels[k]} min={0} max={1.6} onChange={(v) => setLevels((l) => ({ ...l, [k]: v }))} color="text-white" />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* HARMONY */}
      <div className="min-h-0 shrink overflow-y-auto custom-scrollbar p-2">
        <div className="grid gap-2 lg:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-3 rounded border border-zinc-800 bg-black/40 px-3 py-2">
            <div className="min-w-[5.5rem] text-center">
              <div className={`font-mono text-4xl font-bold leading-none ${chord ? 'text-white drop-shadow-[0_0_12px_#b026ff]' : 'text-zinc-700'}`}>
                {chord?.name ?? '—'}
              </div>
              <div className="mt-1 font-mono text-[11px] text-neon-purple">{chord?.roman ?? 'play a note'}</div>
              {state?.lastKind && chord && (
                <div className="mt-0.5 font-mono text-[8px] uppercase tracking-widest text-zinc-600">{KIND_LABEL[state.lastKind]}</div>
              )}
            </div>
            <div className="space-y-1 border-l border-zinc-800 pl-3">
              <div className="text-[8px] uppercase tracking-widest text-zinc-600">Likely next</div>
              <div className="flex gap-1">
                {(state?.next ?? []).map(({ chord: c, weight }) => (
                  <div key={c.id} className="flex flex-col items-stretch gap-0.5">
                    {chordButton(c, 'next')}
                    <div className="h-0.5 rounded bg-zinc-800"><div className="h-full rounded bg-neon-cyan/70" style={{ width: `${Math.round(weight * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 rounded border border-zinc-800 bg-black/40 px-2 py-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-[9px]">
              <span className="uppercase tracking-widest text-zinc-600">
                Key <span className="text-neon-cyan">{pcName(keyTonic, flats)} {modeLabel}</span>
                {autoMoved && <span className="ml-1 text-neon-pink">(heard)</span>}
              </span>
              {estimate && estimate.notes > 0 && (
                <span className="text-zinc-600" title="The seven notes that hold most of what you have played, and how much of it they hold. Which of them is home is the Scale setting.">
                  notes of {pcName(estimate.root, prefersFlats(estimate.root, 'ionian'))} major · {Math.round(estimate.coverage * 100)}%
                </span>
              )}
              {bar !== null && <span className="text-neon-pink">bar {bar} · beat {beatInBar}</span>}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-0.5" aria-label="Progression so far">
              {history.length === 0 && <span className="font-mono text-[9px] text-zinc-700">The progression appears here as you play.</span>}
              {history.slice(-10).map((e, i, all) => (
                <React.Fragment key={`${e.at}-${i}`}>
                  <div className={`flex shrink-0 flex-col items-center rounded px-1.5 py-0.5 font-mono ${i === all.length - 1 ? 'bg-neon-purple/20 text-white' : 'text-zinc-400'}`}>
                    <span className="text-[11px] font-bold leading-none">{e.chord.name}</span>
                    <span className="text-[8px] leading-none text-zinc-500">{e.chord.roman}</span>
                  </div>
                  {i < all.length - 1 && <span className="text-[9px] text-zinc-700">→</span>}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2 rounded border border-zinc-800 bg-black/40 p-1.5">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-[8px] uppercase tracking-widest text-zinc-600">Chords in the key — tap to play</span>
            <span className="font-mono text-[8px] text-zinc-600">{MINOR_MODES.has(keyMode) ? 'minor' : 'major'} side · pink = borrowed</span>
          </div>
          <div className="flex flex-wrap gap-1">{(state?.vocabulary ?? []).map((c) => chordButton(c))}</div>
        </div>
      </div>

      {/* KEYBOARD — takes whatever height is left, within reason */}
      <div className="flex min-h-[9.5rem] flex-1 flex-col border-t border-zinc-800 bg-black px-1 pb-1 pt-1">
        <div className="mb-1 flex items-center justify-between gap-2 px-1 font-mono text-[8px] text-zinc-600">
          <div className="flex items-center gap-1">
            <button onClick={() => setOctave((o) => Math.max(1, o - 1))} className="h-8 w-8 rounded border border-zinc-800 text-sm text-zinc-400 lg:h-5 lg:w-6 lg:text-[10px]" aria-label="Octave down">‹</button>
            <span className="w-8 text-center text-zinc-400">C{octave}</span>
            <button onClick={() => setOctave((o) => Math.min(6, o + 1))} className="h-8 w-8 rounded border border-zinc-800 text-sm text-zinc-400 lg:h-5 lg:w-6 lg:text-[10px]" aria-label="Octave up">›</button>
          </div>
          <span className="hidden truncate lg:inline">A W S E D F T G Y H U J K · Z/X octave · C/V velocity {Math.round(velocity * 100)}% · MIDI keyboards and a sustain pedal work</span>
          <span className="lg:hidden">strike lower on a key for louder</span>
        </div>
        <div ref={pianoBox} className="min-h-[7.5rem] flex-1 lg:max-h-72">
          <Piano
            low={low}
            whites={whites}
            pressed={state?.pressed ?? []}
            sustained={state?.sustained ?? []}
            chord={chord ? [...chord.pcs] : []}
            scale={scalePcs}
            voices={state?.voices ?? []}
            pad={state?.pad ?? []}
            bass={state?.bass ?? null}
            letters={touch ? undefined : letters}
            onNoteOn={onNoteOn}
            onNoteOff={onNoteOff}
          />
        </div>
      </div>
    </div>
  );
};
