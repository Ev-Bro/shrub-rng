// SHRUB (M-VAVE FM-1): put a random 303-style bassline on lane 1 of SHRUB sequences, straight over Web MIDI SysEx.
// Paste into the console of a page that may use MIDI (localhost or https), or load it with <script src>, then:
//   await shrubRndBass()                                      // all 19 sequences, Classic style
//   await shrubRndBass({ style: 'random' })                   // a random style for each sequence
//   await shrubRndBass({ seqs: [16], style: 'techno', root: 36, scale: 'phrygian' })
// Each sequence is replaced by a single 1-bar BASS lane (lane 1 only). Finishes with SEQ 1 selected.
// Styles mirror the names in the SHRUB editor's RND BASS menu; the patterns are this script's own take on them.
window.SHRUB_STYLES = ['classic', 'chicago', 'techno', 'hypnotic', 'funk', 'minimal'];
// each genre's default feel (0-1): how busy, how often accents, slides and octave jumps
window.SHRUB_FEELS = {
  classic: { density: 0.75, accent: 0.25, slide: 0.2, octave: 0.2 },
  chicago: { density: 0.85, accent: 0.3, slide: 0.3, octave: 0.35 },
  techno: { density: 0.9, accent: 0.3, slide: 0.08, octave: 0.3 },
  hypnotic: { density: 0.7, accent: 0.2, slide: 0.15, octave: 0.25 },
  funk: { density: 0.65, accent: 0.35, slide: 0.25, octave: 0.25 },
  minimal: { density: 0.4, accent: 0.15, slide: 0.05, octave: 0.1 },
};

window.shrubRndBass = async function ({
  seqs = [...Array(19).keys()],     // 0-based: 0 = SEQ 1 ... 18 = SEQ 19
  style = 'classic',                // classic, chicago, techno, hypnotic, funk, minimal, or 'random' (per sequence)
  root = 41,                        // MIDI note of the key (41 = F1 in SHRUB's naming)
  scale = 'minor',                  // minor, minor_pent, phrygian, dorian, major
  density, accent, slide, octave,   // 0-1, or a [low, high] range picked from per sequence; leave out to use the style's own feel
  bars = 1,                         // 1, 2 or 4, or a [low, high] range: each sequence gets 1, 2 or 4 bars within it
  bpm = 105,                        // byte the editor writes in every sequence; 105 = the FM-1's tempo when captured
  port = /FM-1/,
} = {}) {
  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10], minor_pent: [0, 3, 5, 7, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11],
  };
  const rnd = Math.random, chance = (p) => rnd() < p, pick = (a) => a[Math.floor(rnd() * a.length)];
  const deg = SCALES[scale];
  if (!deg) throw new Error(`unknown scale ${scale}`);

  // a pitch from the scale, leaning on the root; octave jumps mostly upward
  const pitch = (f, rootBias = 0.45, pool = deg) => {
    let p = chance(rootBias) ? root : root + pick(pool);
    if (chance(f.octave)) p += chance(0.7) ? 12 : -12;
    return p;
  };
  const fifthish = deg.filter((d) => d === 7 || d === 0).concat(deg.includes(7) ? [] : [deg[deg.length - 1]]);

  // each style: its default feel, and how it lays notes onto the 16 steps
  const STYLES = {
    classic: {
      feel: window.SHRUB_FEELS.classic,
      gen: (f) => steps((s) => !s || chance(f.density + (s % 4 === 0 ? 0.15 : -0.1)), () => pitch(f), (s) => chance(f.accent)),
    },
    chicago: {   // acid house: busy 16ths, root-heavy, lots of octave jumps and slides
      feel: window.SHRUB_FEELS.chicago,
      gen: (f) => steps((s) => !s || chance(f.density), () => pitch(f, 0.55), (s) => chance(s % 2 ? f.accent * 1.4 : f.accent * 0.6)),
    },
    techno: {    // driving, almost all root, accents on the off-beats, few slides
      feel: window.SHRUB_FEELS.techno,
      gen: (f) => steps((s) => !s || chance(f.density), () => pitch(f, 0.75, fifthish), (s) => s % 4 === 2 ? chance(Math.min(1, f.accent * 2.5)) : chance(f.accent * 0.3)),
    },
    hypnotic: {  // a short motif repeated across the bar (3-8 steps long, so it can roll against the beat)
      feel: window.SHRUB_FEELS.hypnotic,
      gen: (f) => {
        const len = pick([3, 4, 5, 6, 8]);
        const motif = Array.from({ length: len }, (_, i) => (!i || chance(f.density)) ? { note: pitch(f, 0.5), acc: chance(f.accent) } : null);
        return Array.from({ length: 16 }, (_, s) => motif[s % len] && { step: s, ...motif[s % len], slide: chance(f.slide) }).filter(Boolean);
      },
    },
    funk: {      // syncopated: weight on the "e" and "a" 16ths, more movement through the scale
      feel: window.SHRUB_FEELS.funk,
      gen: (f) => {
        const hot = new Set([0, 3, 6, 7, 10, 11, 14]);
        return steps((s) => !s || chance(hot.has(s) ? Math.min(1, f.density + 0.25) : f.density - 0.3), () => pitch(f, 0.3), (s) => chance(hot.has(s) ? f.accent : f.accent * 0.4));
      },
    },
    minimal: {   // sparse root and fifth, off-beat leaning, hardly any slides
      feel: window.SHRUB_FEELS.minimal,
      gen: (f) => steps((s) => !s || chance(s % 4 === 2 ? f.density + 0.3 : f.density - 0.1), () => pitch(f, 0.65, fifthish), () => chance(f.accent)),
    },
  };
  let feel;   // the current style's feel, set per sequence below
  const steps = (on, note, acc) => {
    const out = [];
    for (let s = 0; s < 16; s++) if (on(s)) out.push({ step: s, note: note(), acc: acc(s), slide: chance(feel.slide) });
    return out;
  };

  const bassline = (name, nb = 1) => {
    const st = STYLES[name];
    if (!st) throw new Error(`unknown style ${name}`);
    feel = { ...st.feel };
    for (const [k, v] of Object.entries({ density, accent, slide, octave })) {
      if (Array.isArray(v)) feel[k] = Math.min(v[0], v[1]) + rnd() * Math.abs(v[1] - v[0]);   // a range: pick within it
      else if (v != null) feel[k] = v;
    }
    // bar 1 is the phrase; later bars repeat it, or answer it with a new second half,
    // and the last bar of a longer line may turn around in its final beat
    const base = st.gen(feel), notes = [];
    for (let b = 0; b < nb; b++) {
      let bar = base.map((n) => ({ ...n }));
      if (b && chance(0.45)) bar = [...bar.filter((n) => n.step < 8), ...st.gen(feel).filter((n) => n.step >= 8)];
      if (b === nb - 1 && nb > 1 && chance(0.5)) bar = [...bar.filter((n) => n.step < 12), ...st.gen(feel).filter((n) => n.step >= 12)];
      notes.push(...bar.map((n) => ({ ...n, step: n.step + 16 * b })));
    }
    for (const n of notes) n.note = Math.max(0, Math.min(127, n.note));
    notes.forEach((n, i) => { if (n.slide && notes[i + 1]?.step !== n.step + 1) n.slide = false; });   // a slide needs a next note
    return notes;
  };

  // ---- the FM-1's sequence format and SysEx protocol (see the notes in shrub_seq.py) ----
  const STEP = 24, NORMAL = 2, SLIDE = 4;
  const SEQ_BUDGET = 1300;   // the FM-1 showed 1459 bytes for a preset's sequences and drums together
  const varint = (n) => { const o = []; do { let b = n & 0x7f; n >>>= 7; o.push(n ? b | 0x80 : b); } while (n); return o; };
  const zigzag = (n) => (n >= 0 ? n * 2 : -n * 2 - 1);
  const to7 = (n, c) => Array.from({ length: c }, (_, i) => Math.floor(n / 2 ** (7 * i)) & 0x7f);
  const crc32 = (d) => {
    let c = ~0;
    for (const b of d) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (~c) >>> 0;
  };
  const pack7 = (d) => {
    const o = [];
    for (let i = 0; i < d.length; i += 7) {
      const g = d.slice(i, i + 7);
      o.push(g.reduce((m, b, j) => m | ((b & 0x80) ? 1 << j : 0), 0), ...g.map((b) => b & 0x7f));
    }
    return o;
  };
  const encode = (notes, nb = 1) => {
    const out = [0x01, bpm & 0x7f, 0x00, 0x01, 0x00, 0x03, 0x40 | Math.log2(nb), ...varint(notes.length)];   // 0x40 | log2(bars)
    let tick = 0, value = 0;
    for (const n of notes) {
      const v = ((n.slide ? SLIDE : NORMAL) << 8) | 0x80 | n.note;
      out.push(...varint(n.step * STEP - tick), ...varint(zigzag(v - value)));
      tick = n.step * STEP; value = v;
    }
    out.push(...notes.map((n) => (n.acc ? 0x7f : 0x64)));
    return out;
  };
  const barChoices = Array.isArray(bars)
    ? [1, 2, 4].filter((b) => b >= Math.min(...bars) && b <= Math.max(...bars))
    : [1, 2, 4].filter((b) => b === bars);
  if (!barChoices.length) throw new Error('bars must be 1, 2 or 4, or a range that includes one of them');
  window.__shrubTest = { bassline, encode, crc32, pack7 };   // for checking without a device
  if (seqs.length === 0) return 'no sequences chosen';

  const access = await navigator.requestMIDIAccess({ sysex: true });
  const out = [...access.outputs.values()].find((o) => port.test(o.name));
  const inp = [...access.inputs.values()].find((i) => port.test(i.name));
  if (!out || !inp) throw new Error('FM-1 MIDI ports not found');

  let counter = 0x50;
  const pending = new Map();
  const onMsg = (e) => {
    const d = e.data;
    if (d[0] === 0xf0 && d[1] === 0x22 && d[2] === 0x24 && d[3] === 0x35 && d[4] === 0x3f && pending.has(d[5])) {
      pending.get(d[5])(d[6]); pending.delete(d[5]);
    }
  };
  inp.addEventListener('midimessage', onMsg);
  const send = (...body) => new Promise((resolve, reject) => {
    counter = (counter + 1) & 0x7f;
    const n = counter, timer = setTimeout(() => { pending.delete(n); reject(new Error(`no reply to message ${n}`)); }, 1500);
    pending.set(n, (status) => { clearTimeout(timer); status === 0 ? resolve() : reject(new Error(`the FM-1 refused SEQ ${current + 1} (status ${status}); it may be out of memory, so try fewer bars or sequences`)); });
    out.send([0xf0, 0x22, 0x24, 0x35, 0x2f, n, ...body, 0xf7]);
  });

  // build every line first, so nothing is sent if the set won't fit the preset's memory
  const lines = seqs.map((seq) => {
    const name = style === 'random' ? pick(window.SHRUB_STYLES) : style;
    const nb = pick(barChoices), notes = bassline(name, nb);
    return { seq, name, nb, notes, data: encode(notes, nb), density: feel.density };
  });
  const need = lines.reduce((a, l) => a + l.data.length, 0);
  if (need > SEQ_BUDGET) {
    inp.removeEventListener('midimessage', onMsg);
    throw new Error(`these basslines need ${need} bytes; a preset holds about ${SEQ_BUDGET} for sequences (less when it also has drums). Choose fewer sequences or bars: 1 bar ≈ 45 bytes, 2 bars ≈ 90, 4 bars ≈ 180 per sequence.`);
  }
  const report = [];
  let current = 0, total = 0;
  try {
    for (const { seq, name, nb, notes, data, density: dens } of lines) {
      current = seq;
      await send(0x0e, seq);
      await send(0x0d, 0x00, seq, ...to7(data.length, 2), ...to7(crc32(data), 5));
      for (let off = 0; off < data.length; off += 200) await send(0x0d, 0x01, ...to7(off, 2), ...pack7(data.slice(off, off + 200)));
      await send(0x0d, 0x02);
      total += data.length;
      report.push(`SEQ ${seq + 1}: ${name[0].toUpperCase() + name.slice(1)}, ${nb} bar${nb > 1 ? 's' : ''}, ${notes.length} notes, density ${Math.round(dens * 100)}%`);
    }
    await send(0x0e, 0);            // finish on SEQ 1
    report.push(`Selected SEQ 1 · ${total} bytes of sequence data`);
  } finally {
    inp.removeEventListener('midimessage', onMsg);
  }
  return report.join('\n');
};
