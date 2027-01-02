# Sound effects, ambience and music

All files below are original work made for HOLLOWBOUND. Every sound is synthesised from noise, resonators and
wavetables by the scripts in `tools/audio/`, and every melody was written for this game. No recordings, sample
libraries, impulse responses, loops, soundfonts, MIDI files or existing tunes were used. The rooms' reverberation is
calculated in the browser by `src/audio/rooms.ts`.

| Output in `public/assets/audio/` | Source |
| --- | --- |
| `sfx_foley.mp3`, `sfx_combat.mp3`, `sfx_world.mp3`, `sfx_moves.mp3`, `sfx_ui.mp3` | `sfx_world.py` |
| `sfx_life.mp3`, `sfx_goblin.mp3`, `sfx_orc.mp3`, `sfx_warden.mp3` | `sfx_life.py` |
| `sfx_bouts.mp3` | `sfx_bouts.py` |
| `sfx_spoils.mp3` | `sfx_spoils.py` |
| `sfx_stones.mp3` | `sfx_world.py` (the pilgrims' stones and their echoes) |
| `sfx_air.mp3`, `loops.mp3`, `water.mp3`, `bed_*.mp3` | `sfx_air.py` |
| `mus_*.mp3`, `stg_*.mp3` | `score.py`, played by `instruments.py` |
| `manifest.json` | written by `build.py` |

Shared by all of them: `dsp.py` (signal tools) and `bank.py` (the table of one-shots with their levels and ranges).

Tools (not redistributed): Python (PSF licence), NumPy and SciPy (BSD 3-Clause), FFmpeg with LAME for MP3 encoding
(LGPL/GPL; only its output is shipped), Matplotlib for the spectrograms in `measure.py`, Playwright (Apache 2.0) for
the browser test.

## Rebuild

    pip install numpy scipy matplotlib             # ffmpeg with libmp3lame must be on PATH
    python tools/audio/build.py all                # renders, encodes, writes the manifest; about five minutes
    python tools/audio/build.py loops              # only the loops that sound from a place (water, fires, the Warden's core)
    python tools/audio/build.py sheet bouts        # only one sheet of one-shots
    python tools/audio/build.py render music menu  # or one piece at a time, then: build.py pack
    python tools/audio/measure.py --img out        # levels, seams, edges and tuning of the encoded files
    npx tsx tools/audio/check.ts                   # every sound the game can ask for exists; size budget
    npx vite --port 5191 --strictPort              # then /tools/audio/audition.html to listen, or:
    node tools/audio/browser.cjs                   # the engine in headless Chromium (needs Playwright)

Everything is seeded, so the same versions of the tools give the same audio. Changing only a level or a range in the
tables needs `build.py pack`, not a new render. Renders are cached in `$AUDIO_WORK` (default: the system's temporary
folder).

## Manifest

Times are seconds. `sfx`: `v` lists the cuts `[start, length]` in sheet `f`; `g` is gain, `ref`/`far` the distances of
full level and silence, `prio`, `cd` (shortest repeat) and `poly` limit voices, `vp`/`vg` vary pitch and level.
Loops and beds repeat between `s` and `e`; the audio beyond those points continues the loop, so a decoder that adds a
short delay does no harm. Files with `mark` open with a pulse at 0.05 s, from which the engine works out that delay.
Loop lengths are whole multiples of 10 ms and so stay whole samples at 32, 44.1, 48 and 96 kHz.
