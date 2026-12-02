
import { audioEngine } from "./audioEngine";
// Fix: InstrumentParams is the correct type exported from types.ts
import { InstrumentParams } from "../types";

/** A part of the app that wants the keyboard: the piano module, while it is open. */
export interface MIDINoteListener {
  noteOn: (midi: number, velocity: number) => void;
  noteOff: (midi: number) => void;
  sustain: (down: boolean) => void;
}

export class MIDIService {
  access: MIDIAccess | null = null;
  inputs: MIDIInput[] = [];
  onActivity: (() => void) | null = null;
  /**
   * When set, notes go here instead of to the lead synth, with their note-offs
   * and the sustain pedal (CC 64), which the lead preview never needed.
   */
  listener: MIDINoteListener | null = null;
  // Fix: use InstrumentParams instead of non-existent SynthParams
  synthParams: InstrumentParams | null = null;

  async init() {
    if (!navigator.requestMIDIAccess) {
      console.warn("Web MIDI API not supported");
      return;
    }

    try {
      this.access = await navigator.requestMIDIAccess();
      this.updateInputs();
      this.access.onstatechange = () => this.updateInputs();
    } catch (e) {
      console.error("MIDI Access Failed", e);
    }
  }

  updateInputs() {
    if (!this.access) return;
    this.inputs = Array.from(this.access.inputs.values());
    this.inputs.forEach(input => {
      input.onmidimessage = (msg) => this.handleMIDIMessage(msg);
    });
  }

  // Fix: use InstrumentParams instead of non-existent SynthParams
  setParams(params: InstrumentParams) {
    this.synthParams = params;
  }

  handleMIDIMessage(msg: MIDIMessageEvent) {
    const data = msg.data;
    if (!data) return;
    
    const [status, data1, data2] = data;
    const command = status & 0xf0;

    if (this.listener) {
      // A note-on at velocity 0 is a note-off: the MIDI 1.0 specification allows
      // it so a sender can stay in running status.
      if (command === 0x90 && data2 > 0) {
        this.onActivity?.();
        this.listener.noteOn(data1, data2 / 127);
      } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
        this.listener.noteOff(data1);
      } else if (command === 0xb0 && data1 === 64) {
        this.listener.sustain(data2 >= 64);
      }
      return;
    }

    // Note On
    if (command === 0x90 && data2 > 0) {
      this.onActivity?.();
      const note = this.midiToNoteName(data1);
      if (this.synthParams) {
        // Trigger lead synth with standard MIDI-mapped velocity
        const velocity = data2 / 127;
        // Fix: playLead does not exist on AudioEngine. Use playInstrument('lead', ...)
        audioEngine.playInstrument('lead', note, audioEngine.ctx.currentTime, 0.4, this.synthParams, velocity);
      }
    }
  }

  midiToNoteName(midi: number): string {
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midi / 12) - 1;
    const note = notes[midi % 12];
    return `${note}${octave}`;
  }
}

export const midiService = new MIDIService();
