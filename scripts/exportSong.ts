/**
 * Write a built-in song out as the two files the app loads back: a MIDI file
 * (the notes) and a preset file (the sounds, effects, mixer and filter moves).
 *
 *   npm run export:song -- "Face My Face" exports/face-my-face
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { builtInSongByName } from '../songs';
import { INSTRUMENT_PRESETS, SONG_PRESETS, DEFAULT_GLOBAL_FX } from '../constants';
import { buildPresetFile, exportMidi } from '../services/songExport';

const [name, dir] = [process.argv[2], process.argv[3] ?? '.'];
const song = builtInSongByName(name);
if (!song) { console.error(`No built-in song called ${name}`); process.exit(1); }
const sound = SONG_PRESETS.find((p) => p.name === song.soundPreset);
if (!sound) { console.error(`No sound preset called ${song.soundPreset}`); process.exit(1); }
const tracks = song.build();
const slug = song.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
mkdirSync(dir, { recursive: true });

const midi = exportMidi(tracks, song.bpm, song.totalSteps);
midi.arrayBuffer().then((buffer) => {
  writeFileSync(`${dir}/${slug}.mid`, Buffer.from(buffer));
  const patch = (track: 'lead' | 'bass' | 'pad' | 'pluck', patchName: string) => INSTRUMENT_PRESETS[track]![patchName];
  const preset = buildPresetFile({
    theme: song.name,
    bpm: song.bpm,
    masterVolume: 0.6,
    instrumentParams: {
      lead: patch('lead', sound.lead), bass: patch('bass', sound.bass),
      pad: patch('pad', sound.pad), pluck: patch('pluck', sound.pluck),
    },
    globalFX: { ...DEFAULT_GLOBAL_FX, ...sound.fx },
    mixer: Object.fromEntries(tracks.map((t) => [t.id, t.volume])),
    automation: song.automation,
    generator: { ...song.generator, arrangement: song.arrangement },
  });
  writeFileSync(`${dir}/${slug}.preset.json`, JSON.stringify(preset, null, 2));
  const notes = tracks.reduce((n, t) => n + (t.notes?.length ?? 0) + (t.steps?.filter((x) => x.active).length ?? 0), 0);
  console.log(`${dir}/${slug}.mid  ${buffer.byteLength} bytes, ${notes} notes and hits, ${song.totalSteps / 16} bars at ${song.bpm} BPM`);
  console.log(`${dir}/${slug}.preset.json  ${song.automation.length} moves, mixer for ${tracks.length} tracks`);
});
