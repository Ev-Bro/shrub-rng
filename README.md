# shrub-rng

Random 303-style basslines and drum patterns for [SHRUB](https://shrub.audio/editor/) on the M-VAVE FM-1, sent straight to the device over Web MIDI SysEx.

Live page: https://ev-bro.github.io/shrub-rng/

**Bass:** open the page, pick which sequences (1–19), a root note, a scale, a genre and 1, 2 or 4 bars (Classic, Chicago, Techno, Hypnotic, Funk, Minimal, or Random per sequence), and press **Generate & send**. Each chosen sequence gets a bassline on lane 1 only, and the FM-1 finishes on SEQ 1.

**Ranges:** every control has a low and a high value, equal by default. Pull them apart and each sequence or pattern picks its own value in between.

**Drums:** pick patterns (D1–D8), a genre (House, Techno, Electro, Breaks, Drum & Bass, Hip-hop, Minimal, or Random per pattern), a length (16/32/64 steps) and the feel. The FM-1 takes all 8 drum patterns in one upload, so patterns you don't choose are cleared, along with drum parameter locks. The kit is not touched.

## Requirements

- Chrome or Edge on desktop (Web MIDI with SysEx). Allow MIDI/SysEx access when the browser asks.
- The FM-1 connected over USB, running SHRUB (tested with V2.18).
- The page must be opened from `https://` or `http://localhost`, as its own tab (not inside a preview or iframe), or the browser blocks MIDI.
- Sequences are saved per preset: put the FM-1 on the preset you want first. Writing a sequence replaces whatever was in it.

## Files

| File | What it is |
|---|---|
| `index.html` | The page, self-contained (the script is built in). |
| `shrub-rnd-drums.js` | Drum patterns on their own: `await shrubRndDrums({ patterns: [0, 1, 2, 3], style: 'random', length: 32 })`. |
| `shrub-rnd-bass.js` | The same script on its own: paste it into the browser console and run `await shrubRndBass({ style: 'random' })`. |
| `shrub_seq.py` | The sequence encoder in Python, with checks against bytes captured from the SHRUB editor. |

## Protocol notes

Worked out by recording the SHRUB editor's MIDI traffic. Not an official spec; it may change with firmware updates.

- Every message: `F0 22 24 35 2F <counter 0-127> … F7`. The FM-1 replies `F0 22 24 35 3F <same counter> 00 … F7` (`00` = OK).
- Select a sequence: `0E <seq 0-18>`.
- Upload a sequence: header `0D 00 <seq> <length, 2×7-bit> <CRC-32, 5×7-bit little-endian>`, then data `0D 01 <offset, 2×7-bit> <bytes, MIDI 8-to-7 packed>`, then commit `0D 02`.
- One bass lane: `01 <bpm> 00 01 00 03 <0x40 | log2(bars)> <note count>`, then per note a varint tick delta (24 ticks per 1/16 step) and a zigzag varint delta of `gate << 8 | 0x80 | midi note` (gate 2 = normal, 4 = slide), then one velocity byte per note (`0x64` normal, `0x7F` accent).

Genre names match the SHRUB editor's RND BASS menu, but this project makes its own basslines; it doesn't use SHRUB's generator (which lives in the editor's compiled shrub.wasm and on the device). See the notes at the top of index.html.

### Drums

- Upload: same framing under subcommand `12` (header `12 00 <len> <crc>`, data `12 01 <offset> …` in chunks of up to 200 bytes, commit `12 02`); no pattern number, as one upload holds all 8 patterns.
- Data: `01 <current pattern> 00 04 02 00`, then for each of the 8 patterns `<length> <count>` and `count` × `<step> <mask lo> <mask hi>`, then `<lock count>` and 4 bytes per parameter lock (`0x80 | pattern << 4 | voice`, step, parameter, value).
- Mask bits 0–11: KICK 1, KICK 2, SNARE 1, CLAP, SNARE 2, LO TOM, CL HAT, HI TOM, COWBELL, FM PERC, OP HAT, RIDE. Bit 12 accents the step.
- A preset's sequences and drums share about 1500 bytes; the page refuses drums over 1200 bytes.
