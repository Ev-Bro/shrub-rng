# shrub-rng

Random 303-style basslines for [SHRUB](https://shrub.audio/editor/) on the M-VAVE FM-1, sent straight to the device over Web MIDI SysEx.

Open the page, pick which sequences (1–19), a key, a scale and a genre (Classic, Chicago, Techno, Hypnotic, Funk, Minimal, or Random per sequence), and press **Generate & send**. Each chosen sequence gets a 1-bar bassline on lane 1 only, and the FM-1 finishes on SEQ 1.

## Requirements

- Chrome or Edge on desktop (Web MIDI with SysEx). Allow MIDI/SysEx access when the browser asks.
- The FM-1 connected over USB, running SHRUB (tested with V2.18).
- The page must be opened from `https://` or `http://localhost`, as its own tab (not inside a preview or iframe), or the browser blocks MIDI.
- Sequences are saved per preset: put the FM-1 on the preset you want first. Writing a sequence replaces whatever was in it.

## Files

| File | What it is |
|---|---|
| `index.html` | The page, self-contained (the script is built in). |
| `shrub-rnd-bass.js` | The same script on its own: paste it into the browser console and run `await shrubRndBass({ style: 'random' })`. |
| `shrub_seq.py` | The sequence encoder in Python, with checks against bytes captured from the SHRUB editor. |

## Protocol notes

Worked out by recording the SHRUB editor's MIDI traffic. Not an official spec; it may change with firmware updates.

- Every message: `F0 22 24 35 2F <counter 0-127> … F7`. The FM-1 replies `F0 22 24 35 3F <same counter> 00 … F7` (`00` = OK).
- Select a sequence: `0E <seq 0-18>`.
- Upload a sequence: header `0D 00 <seq> <length, 2×7-bit> <CRC-32, 5×7-bit little-endian>`, then data `0D 01 <offset, 2×7-bit> <bytes, MIDI 8-to-7 packed>`, then commit `0D 02`.
- One bass lane: `01 <bpm> 00 01 00 03 40 <note count>`, then per note a varint tick delta (24 ticks per 1/16 step) and a zigzag varint delta of `gate << 8 | 0x80 | midi note` (gate 2 = normal, 4 = slide), then one velocity byte per note (`0x64` normal, `0x7F` accent).

The genre names come from the SHRUB editor's RND BASS menu; the patterns here are this project's own, not the editor's generator.
