import React, { useCallback, useRef } from 'react';

/**
 * An on-screen keyboard that can be played: several fingers at once, a
 * glissando by dragging across the keys, and velocity from where a key is
 * struck — nearer the front is louder, as on a real keyboard where the
 * finger has further to fall.
 *
 * It only reports notes; what they sound like is someone else's business.
 */

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export interface PianoProps {
  /** Lowest key, MIDI; should be a C. */
  low: number;
  /** How many white keys to draw: whatever fits, not only whole octaves. */
  whites: number;
  pressed: readonly number[];
  sustained: readonly number[];
  /** Pitch classes of the chord sounding, root first. */
  chord: readonly number[];
  /** Pitch classes of the key in force. */
  scale: readonly number[];
  /** Harmony voices sounding, MIDI. */
  voices: readonly number[];
  /** Pad notes sounding, MIDI. */
  pad: readonly number[];
  bass: number | null;
  /** Computer-keyboard letters to print on the keys, by MIDI. */
  letters?: Record<number, string>;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}

export const Piano: React.FC<PianoProps> = ({
  low, whites, pressed, sustained, chord, scale, voices, pad, bass, letters, onNoteOn, onNoteOff,
}) => {
  const pointers = useRef(new Map<number, number>());
  const root = chord[0];
  const whiteCount = Math.max(1, whites);
  const keys: { midi: number; black: boolean; index: number }[] = [];
  let whiteIndex = 0;
  for (let midi = low; whiteIndex < whiteCount && midi < 128; midi++) {
    const pc = midi % 12;
    if (WHITE_PCS.includes(pc)) keys.push({ midi, black: false, index: whiteIndex++ });
    else if (whiteIndex < whiteCount) keys.push({ midi, black: true, index: whiteIndex - 1 });
  }
  // A black key after the last white key would hang off the edge.
  while (keys.length && keys[keys.length - 1].black) keys.pop();

  const keyAt = (x: number, y: number): { midi: number; velocity: number } | null => {
    const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('[data-midi]') as HTMLElement | null;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const depth = Math.max(0, Math.min(1, (y - rect.top) / Math.max(1, rect.height)));
    return { midi: Number(el.dataset.midi), velocity: 0.4 + 0.6 * depth };
  };

  const down = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const hit = keyAt(e.clientX, e.clientY);
    if (!hit) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    pointers.current.set(e.pointerId, hit.midi);
    onNoteOn(hit.midi, hit.velocity);
  }, [onNoteOn]);

  const move = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const current = pointers.current.get(e.pointerId);
    if (current === undefined) return;
    const hit = keyAt(e.clientX, e.clientY);
    if (!hit || hit.midi === current) return;
    onNoteOff(current);
    pointers.current.set(e.pointerId, hit.midi);
    onNoteOn(hit.midi, hit.velocity);
  }, [onNoteOn, onNoteOff]);

  const up = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const current = pointers.current.get(e.pointerId);
    if (current === undefined) return;
    pointers.current.delete(e.pointerId);
    onNoteOff(current);
  }, [onNoteOff]);

  const whiteWidth = 100 / whiteCount;
  const blackWidth = whiteWidth * 0.62;

  const marks = (midi: number, black: boolean) => {
    const pc = midi % 12;
    const isPressed = pressed.includes(midi);
    const isHeld = sustained.includes(midi);
    const isVoice = voices.includes(midi);
    const inChord = chord.includes(pc);
    const inScale = scale.includes(pc);
    let fill = black ? 'bg-zinc-900' : inScale ? 'bg-zinc-200' : 'bg-zinc-400';
    if (isVoice) fill = black ? 'bg-neon-pink/80' : 'bg-neon-pink/70';
    if (isHeld) fill = black ? 'bg-neon-cyan/50' : 'bg-neon-cyan/40';
    if (isPressed) fill = 'bg-neon-cyan';
    return { fill, inChord, isRoot: pc === root, onPad: pad.includes(midi), onBass: bass === midi };
  };

  return (
    <div
      className="relative h-full w-full touch-none select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      role="group"
      aria-label="Piano keyboard"
    >
      {keys.filter((k) => !k.black).map((k) => {
        const m = marks(k.midi, false);
        return (
          <div
            key={k.midi}
            data-midi={k.midi}
            className={`absolute top-0 h-full rounded-b border border-zinc-950 ${m.fill} transition-colors duration-75`}
            style={{ left: `${k.index * whiteWidth}%`, width: `${whiteWidth}%` }}
            title={`${NAMES[k.midi % 12]}${Math.floor(k.midi / 12) - 1}`}
          >
            {m.inChord && (
              <div className={`pointer-events-none absolute inset-x-[12%] bottom-[22%] h-1.5 rounded-full ${m.isRoot ? 'bg-neon-purple shadow-[0_0_8px_#b026ff]' : 'bg-neon-purple/45'}`} />
            )}
            {m.onPad && <div className="pointer-events-none absolute bottom-[30%] left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-neon-purple" />}
            {m.onBass && <div className="pointer-events-none absolute bottom-[30%] left-1/2 h-1.5 w-3 -translate-x-1/2 rounded-sm bg-indigo-500" />}
            <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center gap-0.5 font-mono text-[8px] leading-none text-zinc-600">
              {letters?.[k.midi] && <span className="rounded bg-zinc-900/10 px-0.5 text-zinc-500">{letters[k.midi]}</span>}
              {k.midi % 12 === 0 && <span>C{Math.floor(k.midi / 12) - 1}</span>}
            </div>
          </div>
        );
      })}
      {keys.filter((k) => k.black).map((k) => {
        const m = marks(k.midi, true);
        return (
          <div
            key={k.midi}
            data-midi={k.midi}
            className={`absolute top-0 z-10 h-[60%] rounded-b border border-black ${m.fill} shadow-[0_2px_4px_#0008] transition-colors duration-75`}
            style={{ left: `${(k.index + 1) * whiteWidth - blackWidth / 2}%`, width: `${blackWidth}%` }}
            title={`${NAMES[k.midi % 12]}${Math.floor(k.midi / 12) - 1}`}
          >
            {m.inChord && (
              <div className={`pointer-events-none absolute inset-x-[18%] bottom-[12%] h-1 rounded-full ${m.isRoot ? 'bg-neon-purple shadow-[0_0_6px_#b026ff]' : 'bg-neon-purple/60'}`} />
            )}
            {m.onPad && <div className="pointer-events-none absolute bottom-[24%] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-neon-purple" />}
            {letters?.[k.midi] && (
              <span className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-mono text-[7px] leading-none text-zinc-500">{letters[k.midi]}</span>
            )}
          </div>
        );
      })}
    </div>
  );
};
