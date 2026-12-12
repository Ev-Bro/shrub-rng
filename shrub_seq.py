"""SHRUB (M-VAVE FM-1) sequence protocol: encode a 303-style bass lane and wrap it in SysEx.

Reverse-engineered from the SHRUB web editor's MIDI traffic (firmware V2.18):
  every message:  F0 22 24 35 <cmd> <counter 0-127> ... F7     reply: F0 22 24 35 3F <counter> 00 ... F7 (00 = OK)
  select seq:     2F n 0E <seq 0-18>
  upload seq:     2F n 0D 00 <seq> <len lo7> <len hi7> <crc32 as 5x7-bit LE>
                  2F n 0D 01 <offset lo7> <offset hi7> <data, MIDI 8-to-7 packed, LSB-first msb byte>
                  2F n 0D 02                                    (commit)
  data (one bass lane):
      01 <bpm> 00 01 00 03 40 <count varint> { <dt varint> <zigzag(dvalue) varint> } * count  <velocity> * count
      ticks: 24 per 1/16 step, 384 per bar; value = (gate << 8) | 0x80 | midi_note
      gate 2 = normal note, gate 4 = long / slide into the next; velocity 0x64 normal, 0x7F accent
"""
import random
import zlib

STEP = 24
NORMAL, SLIDE = 2, 4
SCALES = {
    'minor': [0, 2, 3, 5, 7, 8, 10],
    'minor_pent': [0, 3, 5, 7, 10],
    'phrygian': [0, 1, 3, 5, 7, 8, 10],
    'dorian': [0, 2, 3, 5, 7, 9, 10],
    'major': [0, 2, 4, 5, 7, 9, 11],
}


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def zigzag(n):
    return (n << 1) if n >= 0 else ((-n << 1) - 1)


def encode_lane(notes, bpm=105):
    """notes: list of (step 0-15, midi_note, slide bool, accent bool), any order."""
    notes = sorted(notes)
    out = bytearray([0x01, bpm & 0x7F, 0x00, 0x01, 0x00, 0x03, 0x40])
    out += varint(len(notes))
    tick = value = 0
    for step, note, slide, _ in notes:
        v = ((SLIDE if slide else NORMAL) << 8) | 0x80 | note
        out += varint(step * STEP - tick) + varint(zigzag(v - value))
        tick, value = step * STEP, v
    out += bytes(0x7F if acc else 0x64 for *_, acc in notes)
    return bytes(out)


def pack7(data):
    out = bytearray()
    for i in range(0, len(data), 7):
        g = data[i:i + 7]
        out.append(sum(1 << j for j, b in enumerate(g) if b & 0x80))
        out += bytes(b & 0x7F for b in g)
    return bytes(out)


def to7(n, count):
    return bytes((n >> (7 * i)) & 0x7F for i in range(count))


class Counter:
    def __init__(self, start=0x40):
        self.n = start

    def __call__(self):
        self.n = (self.n + 1) & 0x7F
        return self.n


def sx(counter, *body):
    return bytes([0xF0, 0x22, 0x24, 0x35, 0x2F, counter()]) + bytes(body) + b'\xF7'


def select_msg(counter, seq):
    return sx(counter, 0x0E, seq)


def upload_msgs(counter, seq, data):
    return [
        sx(counter, 0x0D, 0x00, seq, *to7(len(data), 2), *to7(zlib.crc32(data), 5)),
        sx(counter, 0x0D, 0x01, 0x00, 0x00, *pack7(data)),
        sx(counter, 0x0D, 0x02),
    ]


def random_bassline(rng, root=41, scale='minor', density=0.75, accent=0.25, slide=0.2, octave=0.2):
    """A 1-bar TB-303 style line: root-heavy, octave jumps, accents and slides."""
    degrees = SCALES[scale]
    notes = []
    for step in range(16):
        on_beat = step % 4 == 0
        if step and rng.random() > (density + (0.15 if on_beat else -0.1)):
            continue
        if rng.random() < 0.45:
            pitch = root
        else:
            pitch = root + rng.choice(degrees)
        if rng.random() < octave:
            pitch += 12 if rng.random() < 0.7 else -12
        notes.append([step, max(0, min(127, pitch)), rng.random() < slide, rng.random() < accent])
    for i, n in enumerate(notes):           # a slide needs a following note to glide into
        if n[2] and (i + 1 == len(notes) or notes[i + 1][0] != n[0] + 1):
            n[2] = False
    return [tuple(n) for n in notes]


if __name__ == '__main__':
    # round-trip checks against the three uploads captured from the editor
    captured = {
        'seq1': ('01 69 00 01 00 03 40 07 00 d2 0a 30 04 30 8a 08 18 e7 07 48 25 30 04 30 12 64 64 7f 64 64 64 64', 0xDD6CC176),
        'seq3': ('01 69 00 01 00 03 40 07 00 d2 0a 48 e8 07 18 e7 07 30 18 48 17 60 80 08 18 e7 07 64 64 64 7f 64 7f 7f', 0x32D537F2),
    }
    # notes worked out from those bytes (seq3 also matches what the editor showed)
    seq3 = [(0, 41, False, False), (3, 29, True, False), (4, 41, False, False), (6, 53, False, True),
            (9, 41, False, False), (13, 41, True, True), (14, 53, False, True)]
    got = encode_lane(seq3)
    want = bytes.fromhex(captured['seq3'][0])
    assert got == want, (got.hex(' '), want.hex(' '))
    assert zlib.crc32(got) == captured['seq3'][1]
    # the full SysEx for the captured seq3 data message, minus the counter byte
    hdr, data_msg, _ = upload_msgs(Counter(0x33), 2, got)
    cap = bytes.fromhex('f0 22 24 35 2f 35 0d 01 00 00 00 01 69 00 01 00 03 40 24 07 00 52 0a 48 68 07 02 18 67 07 30 18 48 17 12 60 00 08 18 67 07 64 00 64 64 7f 64 7f 7f f7')
    assert data_msg == cap, (data_msg.hex(' '), cap.hex(' '))
    assert hdr == bytes.fromhex('f0 22 24 35 2f 34 0d 00 02 22 00 72 6f 54 16 03 f7'), hdr.hex(' ')
    print('encoder matches the captured upload byte for byte')
