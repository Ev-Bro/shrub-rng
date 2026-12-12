// SHRUB (M-VAVE FM-1): random drum patterns D1-D8, straight over Web MIDI SysEx.
//   await shrubRndDrums()                                        // D1-D8, House, 16 steps
//   await shrubRndDrums({ patterns: [0, 1, 2, 3], style: 'random', length: 32 })
// The FM-1 takes all 8 drum patterns in one upload, so patterns you don't choose are CLEARED,
// and any parameter locks on the drums are removed. The drum kit and its sounds are not touched.
// Genres and patterns are this script's own.
window.SHRUB_DRUM_STYLES = ['house', 'techno', 'electro', 'breaks', 'dnb', 'hiphop', 'minimal'];
window.SHRUB_DRUM_NAMES = {
  house: 'House', techno: 'Techno', electro: 'Electro', breaks: 'Breaks', dnb: 'Drum & Bass', hiphop: 'Hip-hop', minimal: 'Minimal',
};
// each genre's default feel (0-1): extra hits, accents, hat variation, and fills at the end of the pattern
window.SHRUB_DRUM_FEELS = {
  house: { density: 0.5, accent: 0.3, hats: 0.5, fills: 0.3 },
  techno: { density: 0.55, accent: 0.3, hats: 0.6, fills: 0.25 },
  electro: { density: 0.5, accent: 0.35, hats: 0.4, fills: 0.3 },
  breaks: { density: 0.6, accent: 0.35, hats: 0.5, fills: 0.4 },
  dnb: { density: 0.55, accent: 0.3, hats: 0.6, fills: 0.35 },
  hiphop: { density: 0.45, accent: 0.25, hats: 0.35, fills: 0.2 },
  minimal: { density: 0.3, accent: 0.2, hats: 0.3, fills: 0.1 },
};

window.shrubRndDrums = async function ({
  patterns = [...Array(8).keys()],  // 0-based: 0 = D1 ... 7 = D8
  style = 'house',                  // a name from SHRUB_DRUM_STYLES, or 'random' (per pattern)
  length = 16,                      // 16, 32 or 64 steps, or a [low, high] range: each pattern gets 16, 32 or 64 within it
  density, accent, hats, fills,     // 0-1, or a [low, high] range picked from per pattern; leave out to use the genre's own feel
  port = /FM-1/,
  dryRun = false,                   // build the data without sending it
} = {}) {
  // voice bits in a step's mask; bit 12 accents the step
  const K1 = 0, K2 = 1, SN = 2, CLAP = 3, SN2 = 4, LT = 5, CH = 6, HT = 7, COW = 8, FMP = 9, OH = 10, RIDE = 11, ACC = 12;
  const rnd = Math.random, chance = (p) => rnd() < p, pick = (a) => a[Math.floor(rnd() * a.length)];
  const lenChoices = Array.isArray(length)
    ? [16, 32, 64].filter((n) => n >= Math.min(...length) && n <= Math.max(...length))
    : [16, 32, 64].filter((n) => n === length);
  if (!lenChoices.length) throw new Error('length must be 16, 32 or 64, or a range that includes one of them');

  // one 16-step bar for a genre: returns 16 masks
  const BAR = {
    house: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      [0, 4, 8, 12].forEach((s) => on(s, K1));
      [4, 12].forEach((s) => on(s, CLAP));
      [2, 6, 10, 14].forEach((s) => on(s, OH));
      for (let s = 0; s < 16; s++) if (s % 4 !== 2 && chance(f.hats * 0.8)) on(s, CH);
      if (chance(f.density)) on(pick([3, 7, 11, 15]), K1);
      for (const s of [3, 7, 9, 11, 15]) if (chance(f.density * 0.3)) on(s, pick([COW, FMP, SN2]));
      return m;
    },
    techno: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      [0, 4, 8, 12].forEach((s) => on(s, K1));
      if (chance(0.7)) [4, 12].forEach((s) => on(s, chance(0.5) ? CLAP : SN2));
      for (let s = 0; s < 16; s++) if (s % 2 || chance(f.hats * 0.5)) on(s, CH);
      if (chance(f.hats)) [2, 6, 10, 14].forEach((s) => on(s, chance(0.5) ? RIDE : OH));
      for (let s = 0; s < 16; s++) if (s % 4 && chance(f.density * 0.25)) on(s, pick([FMP, K2, LT]));
      return m;
    },
    electro: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      on(0, K1); on(pick([3, 6, 7]), K1); on(10, K1);
      if (chance(f.density)) on(pick([13, 14]), K1);
      [4, 12].forEach((s) => on(s, SN));
      for (let s = 0; s < 16; s += 2) on(s, CH);
      for (let s = 1; s < 16; s += 2) if (chance(f.hats * 0.5)) on(s, CH);
      for (let s = 0; s < 16; s++) if (s % 4 && chance(f.density * 0.2)) on(s, pick([COW, FMP]));
      return m;
    },
    breaks: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      on(0, K1); on(pick([2, 3]), K1); on(10, K1);
      if (chance(f.density * 0.6)) on(pick([7, 11, 13]), K1);
      [4, 12].forEach((s) => on(s, SN));
      for (const s of [7, 9, 14, 15]) if (chance(f.density * 0.5)) on(s, SN2);
      for (let s = 0; s < 16; s += 2) on(s, s === 14 && chance(f.hats) ? OH : CH);
      for (let s = 1; s < 16; s += 2) if (chance(f.hats * 0.3)) on(s, CH);
      return m;
    },
    dnb: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      on(0, K1); on(10, K1);
      if (chance(f.density * 0.7)) on(pick([6, 7, 13]), K1);
      [4, 12].forEach((s) => on(s, SN));
      for (const s of [3, 7, 9, 14, 15]) if (chance(f.density * 0.4)) on(s, SN2);
      for (let s = 0; s < 16; s += 2) on(s, CH);
      for (let s = 1; s < 16; s += 2) if (chance(f.hats * 0.6)) on(s, CH);
      if (chance(f.hats * 0.5)) on(pick([2, 6, 14]), RIDE);
      return m;
    },
    hiphop: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      on(0, K1); on(pick([7, 8]), K1); on(10, K1);
      if (chance(f.density * 0.6)) on(pick([3, 13, 15]), K1);
      [4, 12].forEach((s) => { on(s, SN); if (chance(0.5)) on(s, CLAP); });
      for (let s = 0; s < 16; s += 2) on(s, CH);
      for (let s = 1; s < 16; s += 2) if (chance(f.hats * 0.35)) on(s, CH);
      if (chance(f.hats * 0.5)) on(pick([6, 14]), OH);
      return m;
    },
    minimal: (f) => {
      const m = Array(16).fill(0), on = (s, v) => { m[s] |= 1 << v; };
      [0, 4, 8, 12].forEach((s) => on(s, K1));
      if (chance(0.6)) on(12, CLAP);
      for (const s of [2, 6, 10, 14]) if (chance(0.5 + f.hats * 0.5)) on(s, CH);
      for (let s = 0; s < 16; s++) if (s % 4 && chance(f.density * 0.25)) on(s, pick([FMP, COW, LT, HT]));
      return m;
    },
  };

  let lastFeel;
  const pattern = (name, length) => {
    const gen = BAR[name];
    if (!gen) throw new Error(`unknown drum style ${name}`);
    const f = { ...window.SHRUB_DRUM_FEELS[name] };
    for (const [k, v] of Object.entries({ density, accent, hats, fills })) {
      if (Array.isArray(v)) f[k] = Math.min(v[0], v[1]) + rnd() * Math.abs(v[1] - v[0]);   // a range: pick within it
      else if (v != null) f[k] = v;
    }
    lastFeel = f;
    const base = gen(f), masks = [];
    for (let bar = 0; bar < length / 16; bar++) {
      // repeat the bar, re-rolling a little of it on later bars so it doesn't loop dead-straight
      const b = bar && chance(0.5) ? gen(f).map((m, s) => (s < 8 ? base[s] : m)) : base.slice();
      masks.push(...b);
    }
    // accents: lean on the backbeat and the downbeat
    masks.forEach((m, s) => {
      if (!m) return;
      const p = s % 16 === 4 || s % 16 === 12 ? f.accent * 1.6 : s % 4 === 0 ? f.accent : f.accent * 0.4;
      if (chance(p)) masks[s] |= 1 << ACC;
    });
    // a tom or snare fill over the last 4 steps
    if (chance(f.fills)) {
      const fill = pick([[SN, SN, SN2, SN], [HT, HT, LT, LT], [SN2, HT, LT, K1], [SN, SN2, SN, SN2]]);
      for (let i = 0; i < 4; i++) {
        const s = length - 4 + i;
        masks[s] = (masks[s] & ((1 << K1) | (1 << CH))) | (1 << fill[i]) | (i === 3 ? 1 << ACC : 0);
      }
    }
    return masks.map((m) => (m & ~(1 << ACC) ? m : 0));   // an accent alone is no hit
  };

  // ---- format: 01 <current> 00 04 02 00, then 8 × (<length> <count> {<step> <mask lo> <mask hi>}), then <lock count> ----
  const chosen = new Set(patterns);
  if (!chosen.size || [...chosen].some((p) => p < 0 || p > 7)) throw new Error('choose patterns 1-8');
  const data = [0x01, 0x00, 0x00, 0x04, 0x02, 0x00];
  const report = [];
  for (let p = 0; p < 8; p++) {
    if (!chosen.has(p)) { data.push(16, 0); continue; }
    const name = style === 'random' ? pick(window.SHRUB_DRUM_STYLES) : style;
    const len = pick(lenChoices), masks = pattern(name, len);
    const hits = masks.map((m, s) => [s, m]).filter(([, m]) => m);
    data.push(len, hits.length);
    for (const [s, m] of hits) data.push(s, m & 0xff, m >> 8);
    report.push(`D${p + 1}: ${window.SHRUB_DRUM_NAMES[name]}, ${len} steps, ${hits.length} steps with hits, extra hits ${Math.round(lastFeel.density * 100)}%`);
  }
  data.push(0);   // no parameter locks
  // a preset's sequences and drums share about 1500 bytes on the FM-1
  if (data.length > 1200) throw new Error(`these drums need ${data.length} bytes, too many for the FM-1's preset memory: choose fewer patterns or a shorter length`);
  report.push(`${data.length} bytes; D${[...Array(8).keys()].filter((p) => !chosen.has(p)).map((p) => p + 1).join(', D') || '-'} cleared`.replace('; D- cleared', ''));
  if (dryRun) return { data, report: report.join('\n') };

  const to7 = (n, c) => Array.from({ length: c }, (_, i) => Math.floor(n / 2 ** (7 * i)) & 0x7f);
  const crc32 = (d) => { let c = ~0; for (const b of d) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (~c) >>> 0; };
  const pack7 = (d) => {
    const o = [];
    for (let i = 0; i < d.length; i += 7) {
      const g = d.slice(i, i + 7);
      o.push(g.reduce((m, b, j) => m | ((b & 0x80) ? 1 << j : 0), 0), ...g.map((b) => b & 0x7f));
    }
    return o;
  };
  const access = await navigator.requestMIDIAccess({ sysex: true });
  const out = [...access.outputs.values()].find((o) => port.test(o.name));
  const inp = [...access.inputs.values()].find((i) => port.test(i.name));
  if (!out || !inp) throw new Error('FM-1 MIDI ports not found');
  let counter = 0x60;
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
    pending.set(n, (s) => { clearTimeout(timer); s === 0 ? resolve() : reject(new Error(`FM-1 refused the drums (status ${s}); try fewer patterns or a shorter length`)); });
    out.send([0xf0, 0x22, 0x24, 0x35, 0x2f, n, ...body, 0xf7]);
  });
  try {
    await send(0x12, 0x00, ...to7(data.length, 2), ...to7(crc32(data), 5));
    for (let off = 0; off < data.length; off += 200) await send(0x12, 0x01, ...to7(off, 2), ...pack7(data.slice(off, off + 200)));
    await send(0x12, 0x02);
  } finally {
    inp.removeEventListener('midimessage', onMsg);
  }
  return report.join('\n');
};
